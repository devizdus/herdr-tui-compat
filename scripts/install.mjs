#!/usr/bin/env node
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MOD = "tui-compat";
const RECEIPT = "tui-compat.install.json";
const PATCH = JSON.parse(readFileSync(join(ROOT, "keys.json"), "utf8"));
const digest = (data) => createHash("sha256").update(data).digest("hex");
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const own = (obj, key) => Object.hasOwn(obj, key);
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function object(value, label) {
  if (!value || Array.isArray(value) || typeof value !== "object") throw new Error(`${label} must be a JSON object`);
  return value;
}
function noSymlink(path) {
  if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw new Error(`Refusing symlink: ${path}`);
}
function atomic(path, content) {
  const temporary = `${path}.tui-compat-${process.pid}.tmp`;
  try { writeFileSync(temporary, content); renameSync(temporary, path); }
  finally { rmSync(temporary, { force: true }); }
}
function verifyMod(destination, receipt) {
  noSymlink(destination);
  if (!existsSync(destination)) throw new Error("Managed mod is missing; restore it or remove the stale receipt manually");
  object(receipt.files, "Receipt files");
  const expected = Object.keys(receipt.files);
  if (expected.some((file) => !/^[a-zA-Z0-9_-]+\.(js|json)$/.test(file))) throw new Error("Invalid managed file in receipt");
  for (const file of expected) {
    const path = join(destination, file);
    noSymlink(path);
    if (!existsSync(path) || digest(readFileSync(path)) !== receipt.files[file]) throw new Error(`Locally edited or missing managed file: ${path}`);
  }
  // Herdr may generate editor support files; they are not user runtime code.
  const extra = readdirSync(destination).filter((file) => !expected.includes(file) && file !== "jsconfig.json" && !file.endsWith(".d.ts"));
  if (extra.length) throw new Error(`Unmanaged files in mod folder: ${extra.join(", ")}`);
}

export function install({ home, uninstall = false, check = true } = {}) {
  home = resolve(home ?? process.env.HERDR_APP_HOME ?? join(homedir(), ".config/herdr-app"));
  const keysPath = join(home, "keys.json");
  const receiptPath = join(home, RECEIPT);
  const destination = join(home, "mods", MOD);
  for (const path of [keysPath, receiptPath, join(home, "mods"), destination]) noSymlink(path);
  if (!existsSync(keysPath)) throw new Error(`No keys.json in ${home}; start Herdr there first`);
  const original = readFileSync(keysPath, "utf8");
  const keys = object(JSON.parse(original), "keys.json");
  for (const [section, bindings] of Object.entries(keys)) object(bindings, section);
  const old = existsSync(receiptPath) ? json(receiptPath) : null;
  if (old && (old.mod !== MOD || old.schema !== 1)) throw new Error("Unrecognized install receipt");
  if (old) verifyMod(destination, old);
  else if (existsSync(destination)) throw new Error(`Unowned mod already exists: ${destination}`);
  if (uninstall && !old) throw new Error("No managed installation to uninstall");

  const previous = old?.previous ?? {};
  const originalSections = old?.originalSections ?? Object.keys(keys);
  const shadowed = [];
  if (!uninstall) {
    for (const [section, bindings] of Object.entries(keys)) {
      if (!own(bindings, "ctrl-b") || equal(bindings["ctrl-b"], PATCH[section]?.["ctrl-b"])) continue;
      if (section.startsWith("mod:") && section !== `mod:${MOD}`) { shadowed.push(section); continue; }
      throw new Error(`Shortcut conflict: ${section}.ctrl-b; nothing changed`);
    }
    for (const [section, bindings] of Object.entries(PATCH)) {
      for (const [key, action] of Object.entries(bindings)) {
        const id = `${section}/${key}`;
        if (!own(previous, id)) previous[id] = own(keys[section] ?? {}, key) ? { present: true, value: keys[section][key] } : { present: false };
        keys[section] ??= {};
        keys[section][key] = action;
      }
    }
    // Native check runs before any installation writes; this mod has no init side effects.
    if (check) execFileSync(process.env.HERDR_APP_BIN ?? "herdr-app", ["check", join(ROOT, "mods", MOD)], { env: { ...process.env, HERDR_APP_HOME: home }, stdio: "pipe" });
  } else {
    for (const [section, bindings] of Object.entries(PATCH)) {
      for (const [key, action] of Object.entries(bindings)) {
        if (!equal(keys[section]?.[key], action)) continue; // Preserve later personal rebinding.
        const before = previous[`${section}/${key}`];
        if (before?.present) keys[section][key] = before.value;
        else delete keys[section][key];
      }
      if (keys[section] && !Object.keys(keys[section]).length && !originalSections.includes(section)) delete keys[section];
    }
  }

  const backupRoot = join(home, "backups", "herdr-tui-compat");
  mkdirSync(backupRoot, { recursive: true });
  const backup = mkdtempSync(join(backupRoot, `${Date.now()}-`));
  copyFileSync(keysPath, join(backup, "keys.json"));
  if (old) {
    copyFileSync(receiptPath, join(backup, RECEIPT));
    mkdirSync(join(backup, MOD));
    for (const file of readdirSync(destination)) copyFileSync(join(destination, file), join(backup, MOD, file));
  }
  try {
    if (uninstall) {
      atomic(keysPath, JSON.stringify(keys, null, 2) + "\n");
      rmSync(destination, { recursive: true });
      rmSync(receiptPath);
    } else {
      const source = join(ROOT, "mods", MOD);
      const files = readdirSync(source).filter((file) => /^[a-zA-Z0-9_-]+\.(js|json)$/.test(file) && file !== "jsconfig.json");
      mkdirSync(destination, { recursive: true });
      const hashes = {};
      for (const file of files) {
        const data = readFileSync(join(source, file));
        atomic(join(destination, file), data);
        hashes[file] = digest(data);
      }
      for (const file of Object.keys(old?.files ?? {})) if (!files.includes(file)) rmSync(join(destination, file));
      atomic(keysPath, JSON.stringify(keys, null, 2) + "\n");
      atomic(receiptPath, JSON.stringify({ schema: 1, mod: MOD, version: "0.1.0", files: hashes, previous, originalSections }, null, 2) + "\n");
    }
  } catch (error) {
    // Roll back our own writes, without replacing unrelated layout or app files.
    atomic(keysPath, original);
    rmSync(destination, { recursive: true, force: true });
    if (old) {
      mkdirSync(destination, { recursive: true });
      for (const file of readdirSync(join(backup, MOD))) copyFileSync(join(backup, MOD, file), join(destination, file));
      copyFileSync(join(backup, RECEIPT), receiptPath);
    } else rmSync(receiptPath, { force: true });
    throw error;
  }
  return { home, backup, action: uninstall ? "uninstalled" : "installed", ...(shadowed.length ? { prefixShadowedIn: shadowed } : {}) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    let home, uninstall = false;
    for (let i = 2; i < process.argv.length; i++) {
      const arg = process.argv[i];
      if (arg === "--uninstall") uninstall = true;
      else if (arg === "--home" && process.argv[i + 1]) home = process.argv[++i];
      else throw new Error(`Unknown option: ${arg}`);
    }
    console.log(JSON.stringify(install({ home, uninstall }), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
