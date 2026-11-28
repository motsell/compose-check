"use strict";

// Run via the official extension development host, using an isolated profile.
// The picker is substituted with two synthetic test URIs; the extension host,
// registration, vendored engine, local read path and OutputChannel are real.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

exports.run = async function () {
  const vscode = require("vscode");
  const installed = vscode.extensions.getExtension("motsell.compose-check");
  assert(installed);
  assert.equal(installed.packageJSON.version, "0.1.0");
  await installed.activate();
  assert(installed.isActive);
  assert((await vscode.commands.getCommands(true)).includes("motsell.composeCheck.compare"));
  const impl = require(path.join(installed.extensionPath, "extension.cjs"));
  const engine = await import(pathToFileURL(path.join(installed.extensionPath, "lib", "compare.mjs")).href);
  const directory = await fs.mkdtemp(path.join(__dirname, ".host-fixture-"));
  const output = vscode.window.createOutputChannel("MOTSELL Compose Check (fixture)");
  try {
    const [source, destination] = engine.comparisonExample();
    const a = path.join(directory, "source.json"), b = path.join(directory, "destination.json");
    source.services.db.environment = { QA_PRIVATE_SENTINEL: "fixture-only-sensitive-value" };
    await fs.writeFile(a, JSON.stringify(source), { mode: 0o600 });
    await fs.writeFile(b, JSON.stringify(destination), { mode: 0o600 });
    const selected = [[vscode.Uri.file(a)], [vscode.Uri.file(b)]];
    let captured = "", displayed = false, info = "";
    const channel = {
      clear() { captured = ""; output.clear(); },
      appendLine(line) { captured += line; output.appendLine(line); },
      show(preserveFocus) { displayed = true; output.show(preserveFocus); }
    };
    const fixtureHost = {
      env: { language: "en", uiKind: vscode.env.uiKind, remoteName: vscode.env.remoteName },
      UIKind: vscode.UIKind,
      window: {
        showOpenDialog: async () => selected.shift(),
        showInformationMessage: async text => { info = text; },
        showErrorMessage: async () => { throw new Error("comparison error"); },
        showWarningMessage: async () => { throw new Error("comparison warning"); }
      }
    };
    await impl.createCompareCommand(fixtureHost, channel)();
    assert(displayed && selected.length === 0);
    assert(captured.includes("VOLUME_PHYSICAL_NAME_CHANGED"));
    assert(captured.includes("ENVIRONMENT_INPUTS_CHANGED"));
    assert(info.includes("review items"));
    assert(!captured.includes(a) && !captured.includes(b));
    assert(!captured.includes("QA_PRIVATE_SENTINEL") && !captured.includes("fixture-only-sensitive-value"));
    // Only aggregate test results enter the host log.
    console.log(JSON.stringify({
      status: "PASS",
      vscode: vscode.version,
      installedId: installed.id,
      extensionVersion: installed.packageJSON.version,
      commandRegistered: true,
      actualOutputChannel: true,
      syntheticPicker: true,
      findingsAndRedaction: true
    }));
  } finally {
    output.dispose();
    await fs.rm(directory, { recursive: true, force: true });
  }
};
