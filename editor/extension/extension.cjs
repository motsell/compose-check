"use strict";

const fs = require("node:fs/promises");
const { constants } = require("node:fs");
const path = require("node:path");

const COMMAND = "motsell.composeCheck.compare";

class SnapshotError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// A file dialog is the only source of input. Reject remote file authorities,
// special paths and other URI schemes before accessing the filesystem.
function localJsonPath(uri) {
  if (!uri || uri.scheme !== "file" || uri.authority || uri.query || uri.fragment ||
      typeof uri.fsPath !== "string" || !path.isAbsolute(uri.fsPath) ||
      /^(?:\\\\|\/\/)/.test(uri.fsPath) || uri.fsPath.includes("\0") ||
      path.extname(uri.fsPath).toLowerCase() !== ".json") {
    throw new SnapshotError("FILE_NOT_REGULAR");
  }
  return uri.fsPath;
}

function checkSize(info, limit) {
  if (!info.isFile() || info.isSymbolicLink()) throw new SnapshotError("FILE_NOT_REGULAR");
  if (!Number.isSafeInteger(info.size) || info.size < 0) throw new SnapshotError("INPUT_READ_FAILED");
  if (info.size > limit) throw new SnapshotError("INPUT_TOO_LARGE");
  if (info.size === 0) throw new SnapshotError("INPUT_REQUIRED");
}

async function readSnapshot(uri, limit, fileIO = fs) {
  const filename = localJsonPath(uri);
  const before = await fileIO.lstat(filename);
  checkSize(before, limit);
  // Match the approved CLI's no-follow/nonblocking descriptor contract.
  const file = await fileIO.open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) |
    (constants.O_NONBLOCK ?? 0));
  try {
    const opened = await file.stat();
    checkSize(opened, limit);
    if (opened.dev !== before.dev || opened.ino !== before.ino) throw new SnapshotError("FILE_NOT_REGULAR");
    // The extra byte detects growth after stat without ever reading the entire
    // unexpectedly large file or parsing a partial/truncated snapshot.
    const bytes = Buffer.alloc(limit + 1);
    let size = 0;
    while (size < bytes.length) {
      const remaining = bytes.length - size;
      const { bytesRead } = await file.read(bytes, size, remaining, size);
      if (!Number.isSafeInteger(bytesRead) || bytesRead < 0 || bytesRead > remaining) {
        throw new SnapshotError("INPUT_READ_FAILED");
      }
      if (bytesRead === 0) break;
      size += bytesRead;
    }
    if (size > limit) throw new SnapshotError("INPUT_TOO_LARGE");
    if (!size) throw new SnapshotError("INPUT_REQUIRED");
    const after = await file.stat();
    checkSize(after, limit);
    if (after.dev !== opened.dev || after.ino !== opened.ino ||
        after.mtimeMs !== opened.mtimeMs || after.size !== opened.size || after.size !== size) {
      throw new SnapshotError("INPUT_READ_FAILED");
    }
    return bytes.subarray(0, size);
  } finally {
    await file.close();
  }
}

const copy = {
  en: {
    source: "Select source JSON", destination: "Select destination JSON",
    same: "Choose two different JSON files.", running: "Compose comparison already in progress.",
    local: "Compose Check requires a local desktop window. Copy the two JSON exports locally first.",
    failed: "Compose comparison could not be completed. Check the selected files.",
    summary: (n, important) => `Compose Check: ${n} review items (${important} important). See MOTSELL Compose Check in Output.`
  },
  ru: {
    source: "Выбрать исходный JSON", destination: "Выбрать новый JSON",
    same: "Выберите два разных JSON-файла.", running: "Сравнение Compose уже выполняется.",
    local: "Нужно локальное окно редактора. Сначала сохраните оба JSON-файла на компьютере.",
    failed: "Не удалось сравнить Compose. Проверьте выбранные файлы.",
    summary: (n, important) => `Compose Check: пунктов проверки — ${n}, важных — ${important}. Результат в Output, MOTSELL Compose Check.`
  }
};

function createCompareCommand(vscode, output, reader = readSnapshot) {
  let running = false;
  return async () => {
    const locale = /^ru(?:-|$)/i.test(vscode.env.language) ? "ru" : "en";
    const ui = copy[locale];
    if (running) {
      void vscode.window.showInformationMessage(ui.running);
      return;
    }
    running = true;
    let engine;
    try {
      if (vscode.env.uiKind !== vscode.UIKind.Desktop || vscode.env.remoteName) {
        void vscode.window.showWarningMessage(ui.local);
        return;
      }
      const choose = label => vscode.window.showOpenDialog({
        title: label, openLabel: label, canSelectFiles: true, canSelectFolders: false,
        canSelectMany: false, filters: { "Compose JSON": ["json"] }
      });
      const source = await choose(ui.source);
      if (!source) return;
      if (source.length !== 1) throw new SnapshotError("FILE_NOT_REGULAR");
      const destination = await choose(ui.destination);
      if (!destination) return;
      if (destination.length !== 1) throw new SnapshotError("FILE_NOT_REGULAR");
      engine = await import("./lib/compare.mjs");
      const readSide = async (uri, side) => {
        try {
          return await reader(uri, engine.MAX_COMPARE_BYTES);
        } catch (error) {
          const code = error instanceof SnapshotError ? error.code : "INPUT_READ_FAILED";
          throw new engine.CompareError(`${side}_${code}`);
        }
      };
      // Validate both choices before either file is read.
      for (const [uri, side] of [[source[0], "SOURCE"], [destination[0], "DESTINATION"]]) {
        try { localJsonPath(uri); }
        catch { throw new engine.CompareError(`${side}_FILE_NOT_REGULAR`); }
      }
      if (source[0].fsPath === destination[0].fsPath) {
        void vscode.window.showWarningMessage(ui.same);
        return;
      }
      const original = await readSide(source[0], "SOURCE");
      const target = await readSide(destination[0], "DESTINATION");
      const result = engine.compareComposeBytes(original, target);
      // The vendored renderer contains only counts, ordinal positions, fixed
      // finding codes and fixed guidance. No filenames, JSON or values.
      output.clear();
      output.appendLine(engine.comparisonText(result, locale));
      output.show(true);
      const important = result.findings.filter(finding => finding.priority === "important").length;
      void vscode.window.showInformationMessage(ui.summary(result.findings.length, important));
    } catch (error) {
      // Never expose system errors, their stack or user-controlled paths.
      const message = engine && error instanceof engine.CompareError
        ? engine.comparisonErrorMessage(error.code, locale) : ui.failed;
      output.clear();
      output.appendLine(message);
      output.show(true);
      void vscode.window.showErrorMessage(message);
    } finally {
      running = false;
    }
  };
}

function activate(context) {
  const vscode = require("vscode");
  const output = vscode.window.createOutputChannel("MOTSELL Compose Check");
  context.subscriptions.push(output, vscode.commands.registerCommand(COMMAND, createCompareCommand(vscode, output)));
}

module.exports = { activate, createCompareCommand, readSnapshot, localJsonPath, SnapshotError, COMMAND };
