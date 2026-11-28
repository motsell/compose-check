"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createCompareCommand, localJsonPath, readSnapshot } = require("../extension/extension.cjs");

const engine = import("../extension/lib/compare.mjs");
const uri = filename => ({ scheme: "file", authority: "", query: "", fragment: "", fsPath: filename });
const local = name => uri(path.resolve(__dirname, name + ".json"));
const code = expected => error => error.code === expected;
const stat = (size, fields = {}) => ({
  size, dev: 1, ino: 2, mtimeMs: 1, isFile: () => true, isSymbolicLink: () => false, ...fields
});

function host(selections, options = {}) {
  const messages = [], dialogs = [], displayed = [];
  const output = {
    text: "", clear() { this.text = ""; }, appendLine(line) { this.text += line + "\n"; },
    show(preserveFocus) { displayed.push(preserveFocus); }
  };
  const vscode = {
    UIKind: { Desktop: 1, Web: 2 },
    env: { language: "en", uiKind: 1, ...options },
    window: {
      showOpenDialog: async opts => { dialogs.push(opts); return selections.shift(); },
      showInformationMessage: async text => { messages.push(["info", text]); },
      showWarningMessage: async text => { messages.push(["warning", text]); },
      showErrorMessage: async text => { messages.push(["error", text]); }
    }
  };
  return { vscode, output, messages, dialogs, displayed };
}

test("only explicit local JSON file URIs are accepted before any filesystem access", async () => {
  const good = local("source");
  assert.equal(localJsonPath(good), good.fsPath);
  const rejected = [
    { ...good, scheme: "https" }, { ...good, scheme: "vscode-remote" },
    { ...good, authority: "remote" }, { ...good, query: "secret=value" }, { ...good, fragment: "data" },
    { ...good, fsPath: "relative.json" }, { ...good, fsPath: "//remote/share.json" },
    { ...good, fsPath: "\\\\remote\\share.json" }, { ...good, fsPath: path.resolve(__dirname, "compose.yml") }
  ];
  let opens = 0;
  const io = { lstat: async () => { opens++; }, open: async () => { opens++; } };
  for (const item of rejected) await assert.rejects(readSnapshot(item, 250_000, io), code("FILE_NOT_REGULAR"));
  assert.equal(opens, 0);
});

test("pre-read size and regular-file checks reject huge, empty, directory, symlink, and special inputs", async () => {
  let opened = 0;
  const io = info => ({
    lstat: async () => info,
    open: async () => { opened++; throw new Error("must not open"); }
  });
  const { MAX_COMPARE_BYTES: limit } = await engine;
  for (const [info, error] of [
    [stat(limit + 1), "INPUT_TOO_LARGE"], [stat(0), "INPUT_REQUIRED"],
    [stat(10, { isFile: () => false }), "FILE_NOT_REGULAR"],
    [stat(10, { isSymbolicLink: () => true }), "FILE_NOT_REGULAR"],
    [stat(10, { isFile: () => false, isFIFO: () => true }), "FILE_NOT_REGULAR"],
    [stat(NaN), "INPUT_READ_FAILED"]
  ]) await assert.rejects(readSnapshot(local("source"), limit, io(info)), code(error));
  assert.equal(opened, 0);
});

test("descriptor replacement is rejected and closed without reading", async () => {
  let closed = 0, reads = 0;
  const io = {
    lstat: async () => stat(8),
    open: async () => ({
      stat: async () => stat(8, { ino: 3 }),
      read: async () => { reads++; },
      close: async () => { closed++; }
    })
  };
  await assert.rejects(readSnapshot(local("source"), 250_000, io), code("FILE_NOT_REGULAR"));
  assert.equal(reads, 0);
  assert.equal(closed, 1);
});

test("growth after stat never reads more than limit plus one byte", async () => {
  const { MAX_COMPARE_BYTES: limit } = await engine;
  let total = 0, closed = 0;
  const io = {
    lstat: async () => stat(12),
    open: async () => ({
      stat: async () => stat(12),
      read: async (buffer, offset, length) => {
        assert.equal(buffer.byteLength, limit + 1);
        assert.equal(offset, 0);
        total += length;
        return { bytesRead: length };
      },
      close: async () => { closed++; }
    })
  };
  await assert.rejects(readSnapshot(local("source"), limit, io), code("INPUT_TOO_LARGE"));
  assert.equal(total, limit + 1);
  assert.equal(closed, 1);
});

test("a same-size modification during the bounded read is rejected", async () => {
  let statReads = 0;
  const io = {
    lstat: async () => stat(4),
    open: async () => ({
      stat: async () => stat(4, { mtimeMs: ++statReads }),
      read: async (_bytes, offset) => ({ bytesRead: offset === 0 ? 4 : 0 }),
      close: async () => {}
    })
  };
  await assert.rejects(readSnapshot(local("source"), 250_000, io), code("INPUT_READ_FAILED"));
});

test("cancel destination selection without reading source or showing a stale result", async () => {
  const m = host([[local("source")], undefined]);
  let read = 0;
  await createCompareCommand(m.vscode, m.output, async () => { read++; })();
  assert.equal(read, 0);
  assert.equal(m.dialogs.length, 2);
  assert.equal(m.output.text, "");
  for (const dialog of m.dialogs) {
    assert.equal(dialog.canSelectMany, false);
    assert.equal(dialog.canSelectFolders, false);
    assert.deepEqual(dialog.filters, { "Compose JSON": ["json"] });
  }
});

test("remote or web editor windows cannot open dialogs or read files", async () => {
  for (const setting of [{ uiKind: 2 }, { remoteName: "ssh-remote" }]) {
    const m = host([], setting);
    await createCompareCommand(m.vscode, m.output, async () => { throw new Error("must not read"); })();
    assert.equal(m.dialogs.length, 0);
    assert.equal(m.messages[0][0], "warning");
  }
});

test("invalid destination is rejected before either side is read", async () => {
  const m = host([[local("source")], [{ ...local("destination"), scheme: "https" }]]);
  let read = 0;
  await createCompareCommand(m.vscode, m.output, async () => { read++; })();
  assert.equal(read, 0);
  assert.match(m.output.text, /Destination: Use an explicit local regular file/);
});

test("same path or multiple selections do not trigger a read", async () => {
  for (const choices of [
    [[local("source")], [local("source")]],
    [[local("source"), local("other")]]
  ]) {
    const m = host(choices);
    let read = 0;
    await createCompareCommand(m.vscode, m.output, async () => { read++; })();
    assert.equal(read, 0);
    assert.equal(m.messages.length, 1);
  }
});

test("a second command cannot start while the explicit picker is open", async () => {
  const m = host([]);
  let release;
  m.vscode.window.showOpenDialog = () => new Promise(resolve => { release = resolve; });
  const run = createCompareCommand(m.vscode, m.output);
  const first = run();
  await run();
  assert.match(m.messages[0][1], /already in progress/);
  release(undefined);
  await first;
});

test("real local files yield useful redacted findings and command arguments cannot inject inputs", async t => {
  const root = await fs.mkdtemp(path.join(__dirname, ".fixture-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const [a, b] = (await engine).comparisonExample();
  a.services.db.environment = { PRIVATE_KEY_SENTINEL: "source-secret-value-123" };
  b.services.db.environment = { NEW_KEY_SENTINEL: "destination-secret-value-456" };
  const source = path.join(root, "private-source-file.json"), dest = path.join(root, "private-target-file.json");
  await fs.writeFile(source, JSON.stringify(a), { mode: 0o600 });
  await fs.writeFile(dest, JSON.stringify(b), { mode: 0o600 });
  const m = host([[uri(source)], [uri(dest)]]);
  await createCompareCommand(m.vscode, m.output)(local("ignored-argument"));
  assert.match(m.output.text, /VOLUME_PHYSICAL_NAME_CHANGED/);
  assert.match(m.output.text, /ENVIRONMENT_INPUTS_CHANGED/);
  assert.match(m.output.text, /not proof that volumes, data, credentials/);
  assert.match(m.messages[0][1], /review items/);
  for (const privateText of [
    source, dest, "private-source-file", "private-target-file", "PRIVATE_KEY_SENTINEL",
    "NEW_KEY_SENTINEL", "source-secret-value-123", "destination-secret-value-456",
    "original-workspace", "new-workspace", "pgdata", "postgres:17-alpine", "/synthetic/"
  ]) assert.equal((m.output.text + JSON.stringify(m.messages)).includes(privateText), false);
  assert.equal(m.dialogs.length, 2);
  assert.deepEqual(m.displayed, [true]);
  const link = path.join(root, "link.json");
  await fs.symlink(source, link);
  await assert.rejects(readSnapshot(uri(link), (await engine).MAX_COMPARE_BYTES), code("FILE_NOT_REGULAR"));
});

test("malformed, hostile and oversized-shape inputs never echo file contents or parse errors", async () => {
  const valid = Buffer.from(JSON.stringify({ name: "sample", services: { worker: { image: "alpine:3" } } }));
  const bad = [
    Buffer.from('{"secret":"MUST_NOT_LEAK"'),
    Buffer.from([0xff, 0xfe, 0x00]),
    Buffer.from(JSON.stringify({ services: {} })),
    Buffer.from('{"services":{"worker":{"unknown":' + "[".repeat(60) + '"MUST_NOT_LEAK"' + "]".repeat(60) + "}}}"),
    Buffer.from(JSON.stringify({ services: { worker: { unknown: Array(41_000).fill(0) } } }))
  ];
  for (const input of bad) {
    const m = host([[local("source")], [local("target")]]);
    await createCompareCommand(m.vscode, m.output, async selected => selected.fsPath === local("source").fsPath ? input : valid)();
    assert.equal(m.messages[0][0], "error");
    assert.match(m.output.text, /^Source:/);
    assert.equal(m.output.text.includes("MUST_NOT_LEAK"), false);
  }
  const m = host([[local("source")], [local("target")]]);
  await createCompareCommand(m.vscode, m.output, async () => { throw new Error("EACCES /private/MUST_NOT_LEAK"); })();
  assert.equal(m.output.text.trim(), "Source: Unable to read the local file.");
  assert.equal(JSON.stringify(m.messages).includes("MUST_NOT_LEAK"), false);
});

test("no findings still display restore caveat in Russian", async () => {
  const [fixture] = (await engine).comparisonExample();
  const data = Buffer.from(JSON.stringify(fixture));
  const m = host([[local("source")], [local("target")]], { language: "ru" });
  await createCompareCommand(m.vscode, m.output, async () => data)();
  assert.match(m.output.text, /Это сравнение конфигураций, а не доказательство восстановления/);
  assert.match(m.output.text, /Пунктов проверки — 0/);
  assert.match(m.messages[0][1], /пунктов проверки — 0/);
});
