import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { install } from "../scripts/install.mjs";

function home(t, keys = { global: { "ctrl-tab": "tab.next" }, "layout:powertools": { "alt-p": "mod.open:go-to" } }) {
  const path = mkdtempSync(join(tmpdir(), "tui-compat-install-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  writeFileSync(join(path, "keys.json"), JSON.stringify(keys));
  return path;
}
const keysAt = home => JSON.parse(readFileSync(join(home, "keys.json"), "utf8"));

test("install preserves existing bindings, makes local backups, and is repeatable", t => {
  const h = home(t); const before = keysAt(h);
  const first = install({ home: h, check: false });
  assert.ok(existsSync(join(first.backup, "keys.json")));
  assert.ok(existsSync(join(h, "mods/tui-compat/main.js")));
  assert.equal(keysAt(h).global["ctrl-tab"], "tab.next");
  assert.deepEqual(keysAt(h)["layout:powertools"], before["layout:powertools"]);
  assert.equal(keysAt(h).terminal["ctrl-b"], "mod.open:tui-compat");
  install({ home: h, check: false });
  install({ home: h, uninstall: true });
  assert.deepEqual(keysAt(h), before);
  assert.equal(existsSync(join(h, "mods/tui-compat")), false);
});
test("conflict in a global, terminal or layout scope aborts without writes", t => {
  for (const section of ["global", "terminal", "layout:custom", "mod:tui-compat"]) {
    const h = home(t, { [section]: { "ctrl-b": "existing.action" } });
    const before = readFileSync(join(h, "keys.json"), "utf8");
    assert.throws(() => install({ home: h, check: false }), /Shortcut conflict/);
    assert.equal(readFileSync(join(h, "keys.json"), "utf8"), before);
    assert.equal(existsSync(join(h, "mods/tui-compat")), false);
  }
});
test("mod-local Ctrl+B remains untouched and reports where the prefix is shadowed", t => {
  const h = home(t, { global: {}, "mod:editor": { "ctrl-b": "editor.bold" } });
  const result = install({ home: h, check: false });
  assert.deepEqual(result.prefixShadowedIn, ["mod:editor"]);
  assert.equal(keysAt(h)["mod:editor"]["ctrl-b"], "editor.bold");
  install({ home: h, uninstall: true });
  assert.equal(keysAt(h)["mod:editor"]["ctrl-b"], "editor.bold");
});
test("unowned folders are never overwritten", t => {
  const h = home(t); mkdirSync(join(h, "mods/tui-compat"), { recursive: true });
  assert.throws(() => install({ home: h, check: false }), /Unowned/);
});
test("later unrelated keys and personal prefix rebindings survive uninstall", t => {
  const h = home(t); install({ home: h, check: false });
  const keys = keysAt(h); keys.global.f8 = "app.settings"; keys.global["ctrl-b"] = "my.new.action";
  writeFileSync(join(h, "keys.json"), JSON.stringify(keys));
  install({ home: h, uninstall: true });
  assert.equal(keysAt(h).global.f8, "app.settings");
  assert.equal(keysAt(h).global["ctrl-b"], "my.new.action");
});
test("pre-existing identical entries are retained on uninstall", t => {
  const h = home(t, { global: { "ctrl-b": "mod.open:tui-compat" } });
  install({ home: h, check: false }); install({ home: h, uninstall: true });
  assert.deepEqual(keysAt(h), { global: { "ctrl-b": "mod.open:tui-compat" } });
});
test("locally edited managed source blocks both update and deletion", t => {
  const h = home(t); install({ home: h, check: false });
  writeFileSync(join(h, "mods/tui-compat/main.js"), "// personal customization\n");
  const before = readFileSync(join(h, "keys.json"), "utf8");
  for (const uninstall of [false, true]) assert.throws(() => install({ home: h, uninstall, check: false }), /Locally edited/);
  assert.equal(readFileSync(join(h, "keys.json"), "utf8"), before);
});
test("unsafe receipts and symlink destinations are rejected", t => {
  const h = home(t); install({ home: h, check: false });
  const receiptPath = join(h, "tui-compat.install.json");
  const receipt = JSON.parse(readFileSync(receiptPath, "utf8")); receipt.files["../../outside"] = "bad";
  writeFileSync(receiptPath, JSON.stringify(receipt));
  assert.throws(() => install({ home: h, check: false }), /Invalid managed file/);
  const h2 = home(t); mkdirSync(join(h2, "mods")); symlinkSync(h, join(h2, "mods/tui-compat"));
  assert.throws(() => install({ home: h2, check: false }), /Refusing symlink/);
});
test("malformed keys are rejected before writes", t => {
  const h = home(t, { global: [] });
  assert.throws(() => install({ home: h, check: false }), /must be a JSON object/);
});
