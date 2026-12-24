#!/usr/bin/env node
// Linux native integration test. All input is restricted to our private Xvfb display.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { install } from "./install.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const temp = mkdtempSync(join(tmpdir(), "herdr-tui-native-"));
const artifacts = join(root, "artifacts", `native-${Date.now()}`);
mkdirSync(artifacts, { recursive: true });
const which = name => execFileSync("which", [name], { encoding: "utf8" }).trim();
const appBin = process.env.HERDR_APP_BIN ?? which("herdr-app");
const coreBin = which("herdr-core");
const home = join(temp, "app");
for (const path of [home, join(temp, "user"), join(temp, "config"), join(temp, "state")]) mkdirSync(path);
const env = { ...process.env, HOME: join(temp, "user"), XDG_CONFIG_HOME: join(temp, "config"), XDG_STATE_HOME: join(temp, "state"), HERDR_APP_HOME: home, HC_SESSION: `tui-compat-${process.pid}`, HERDR_APP_NO_SOUND: "1", HERDR_APP_NO_UPDATE: "1", HERDR_TELEMETRY: "0", WAYLAND_DISPLAY: "", SHELL: "/bin/bash" };
writeFileSync(join(home, "settings.json"), JSON.stringify({ core: coreBin, updates: "off", telemetry: false, sounds: { enabled: false } }));
writeFileSync(join(home, "keys.json"), JSON.stringify({ global: { "ctrl-tab": "tab.next" } }));
writeFileSync(join(home, "shared.json"), JSON.stringify({ "frame.welcomed": "skipped" }));
// Optional compatibility fixture: copy runtime files, never real terminals/core state.
const sourceHome = process.env.HERDR_TUI_TEST_CONFIG;
if (sourceHome) {
  for (const name of ["mods", "layouts", "themes"]) if (existsSync(join(sourceHome, name))) {
    cpSync(join(sourceHome, name), join(home, name), {
      recursive: true,
      // A deployed copy has no ownership receipt in this fresh test home.
      // Install current source below instead of copying an unowned old version.
      filter: (source) => resolve(source) !== resolve(sourceHome, "mods", "tui-compat"),
    });
  }
  cpSync(join(sourceHome, "keys.json"), join(home, "keys.json"));
}
install({ home });
let server, app;
let logs = "";
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const command = (bin, args) => execFileSync(bin, args, { env, encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "pipe"] });
const api = (...args) => JSON.parse(command(appBin, args));
async function until(fn, label, timeout = 15000) {
  const end = Date.now() + timeout;
  let error;
  while (Date.now() < end) {
    try { const result = fn(); if (result) return result; } catch (e) { error = e; }
    await sleep(100);
  }
  throw new Error(`Timed out: ${label}${error ? `: ${error.message}` : ""}`);
}
const status = () => api("status");
const overlays = () => status().overlays;
const key = (...keys) => command("xdotool", ["key", "--clearmodifiers", ...keys]);
async function prefix() {
  key("ctrl+b");
  await until(() => overlays().some(o => JSON.stringify(o).includes("tui-compat")), "prefix visible");
  await sleep(100);
}
const shot = name => command(appBin, ["shot", join(artifacts, `${name}.png`)]);
const ls = () => api("ls");
const count = name => {
  const walk = data => Array.isArray(data) ? data.reduce((n, item) => n + walk(item), 0)
    : data && typeof data === "object" ? Object.entries(data).reduce((n, [k, value]) => n + (k === name && Array.isArray(value) ? value.length : walk(value)), 0) : 0;
  return walk(ls());
};

try {
  server = spawn(process.env.XVFB_BIN ?? "Xvfb", ["-displayfd", "1", "-screen", "0", "1400x900x24", "-nolisten", "tcp", "-ac"], { env, stdio: ["ignore", "pipe", "pipe"] });
  const display = await new Promise((resolve, reject) => {
    let out = "";
    server.stdout.on("data", chunk => { out += chunk; if (/^\d+\n/.test(out)) resolve(`:${out.trim()}`); });
    server.once("error", reject); server.once("exit", code => reject(new Error(`Xvfb exited ${code}`)));
  });
  env.DISPLAY = display;
  // Refuse the desktop even if a future refactor supplies the wrong environment.
  assert.notEqual(env.DISPLAY, process.env.DISPLAY);
  assert.ok(env.HC_SESSION.startsWith("tui-compat-"));
  app = spawn(appBin, [], { env, stdio: ["ignore", "pipe", "pipe"] });
  app.stdout.on("data", chunk => { logs += chunk; }); app.stderr.on("data", chunk => { logs += chunk; });
  await until(() => status(), "private app ready", 30000);
  if (sourceHome) api("do", "layout.switch", JSON.stringify({ name: "herdr-powertools" }));
  api("do", "space.new", JSON.stringify({ name: "TUI compatibility smoke test", argv: ["/bin/bash", "--noprofile", "--norc"] }));
  const window = await until(() => command("xdotool", ["search", "--onlyvisible", "--pid", String(app.pid)]).trim().split("\n")[0], "private native window");
  command("xdotool", ["windowfocus", "--sync", window]);
  await sleep(500);
  const baseline = status();
  writeFileSync(join(artifacts, "baseline.json"), JSON.stringify(baseline, null, 2));
  assert.equal(baseline.overlays.length, 0, "first-run welcome must be skipped in the private home");
  assert.equal(baseline.errors.length, 0);
  const tabsBefore = count("tabs");
  await prefix(); shot("prefix");
  key("question");
  await sleep(250);
  writeFileSync(join(artifacts, "help-state.json"), JSON.stringify(status(), null, 2));
  await until(() => overlays().some(o => JSON.stringify(o).includes("tui-compat")), "help dialog visible");
  await sleep(150); shot("help");
  command("xdotool", ["type", "--clearmodifiers", "split"]); await sleep(150); shot("help-filtered");
  key("Escape"); await until(() => overlays().length === 0, "help dismissed");
  await prefix(); key("c"); await until(() => count("tabs") === tabsBefore + 1, "new tab from prefix");
  const panesBefore = count("terminals");
  await prefix(); key("v"); await sleep(250);
  writeFileSync(join(artifacts, "split-state.json"), JSON.stringify(ls(), null, 2));
  await until(() => count("terminals") === panesBefore + 1, "split from prefix");
  await prefix(); key("r"); key("l"); key("shift+Left");
  shot("resize"); key("q"); await sleep(100);
  assert.ok(overlays().includes("tui-compat"), "q must not dismiss resize");
  key("r"); await until(() => overlays().length === 0, "resize dismissed by repeated r");
  for (const exit of ["Return", "Escape"]) {
    await prefix(); key("r"); key(exit);
    await until(() => overlays().length === 0, `resize dismissed by ${exit}`);
  }
  await prefix(); key("a"); await until(() => overlays().length === 0, "unknown key cancels");
  // Native aliases still work alongside the prefix bindings.
  const beforeNative = status().tab; key("ctrl+Tab"); await until(() => status().tab !== beforeNative, "existing Ctrl+Tab preserved");
  const fixture = "import os,tty\ntty.setraw(0)\nprint('READY',flush=True)\nwhile True:\n b=os.read(0,1)\n print('KEY:'+b.hex(),flush=True)\n";
  const reader = api("do", "tab.new", JSON.stringify({ name: "Literal prefix fixture", argv: ["python3", "-u", "-c", fixture] }));
  assert.ok(reader.terminal, JSON.stringify(reader));
  await until(() => command(coreBin, ["read", reader.terminal, "--lines", "20"]).includes("READY"), "raw input fixture ready");
  await sleep(600); // Core READY precedes the new terminal view's first attachment.
  shot("literal-prefix-fixture");
  await prefix(); key("r"); key("q"); key("shift+h"); key("ctrl+b"); await sleep(150);
  assert.ok(overlays().includes("tui-compat"), "ignored resize keys must stay modal");
  key("r"); await until(() => overlays().length === 0, "raw fixture resize dismissed by r");
  const resizeOutput = command(coreBin, ["read", reader.terminal, "--lines", "20"]);
  writeFileSync(join(artifacts, "resize-output.txt"), resizeOutput);
  assert.ok(!resizeOutput.includes("KEY:"), "resize keys, including Ctrl+B, must never reach the terminal");
  await prefix(); key("ctrl+b"); await until(() => {
    const output = command(coreBin, ["read", reader.terminal, "--lines", "20"]);
    writeFileSync(join(artifacts, "literal-output.txt"), output);
    return output.includes("KEY:02");
  }, "literal Ctrl+B passed through");
  // No registered agents: attention must dismiss without moving focus.
  const beforeAttention = status().tab;
  await prefix(); key("o");
  await until(() => overlays().length === 0, "empty attention dismissed");
  assert.equal(status().tab, beforeAttention);
  // Synthetic OSC reports, not real coding agents. Both remain blocked on focus.
  const attentionFixture = "import time\nprint('\\x1b]7501;state=blocked:app=codex\\x1b\\\\',end='',flush=True)\ntime.sleep(3600)\n";
  const agentStatus = terminal => ls().spaces.flatMap(s => s.tabs).flatMap(t => t.terminals).find(t => t.terminal === terminal)?.status;
  const older = api("do", "tab.new", JSON.stringify({ name: "Older attention fixture", argv: ["python3", "-u", "-c", attentionFixture] }));
  await until(() => agentStatus(older.terminal) === "blocked", "older native agent registered");
  await sleep(250);
  const newer = api("do", "tab.new", JSON.stringify({ name: "Newer attention fixture", argv: ["python3", "-u", "-c", attentionFixture] }));
  await until(() => agentStatus(newer.terminal) === "blocked", "newer native agent registered");
  api("do", "tab.select", JSON.stringify({ id: reader.tab }));
  await until(() => status().tab === reader.tab, "plain terminal selected");
  await prefix(); key("o");
  await until(() => status().tab === newer.tab && overlays().length === 0, "newest attention agent selected");
  await prefix(); key("o");
  await until(() => status().tab === older.tab && overlays().length === 0, "current attention agent excluded");
  shot("native-attention");
  if (sourceHome) {
    await prefix(); key("w");
    await until(() => overlays().includes("go-to"), "powertools Go To picker");
    shot("powertools-picker");
    key("Escape"); await until(() => overlays().length === 0, "powertools picker dismissed");
  }
  const result = status(); assert.equal(result.errors.length, 0);
  writeFileSync(join(artifacts, "status.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ result: "passed", artifacts, privateHome: home, display, checks: ["bottom hint", "searchable help", "new tab", "split", "TUI resize exits", "modal resize without input leakage", "cancel", "existing hotkeys", "literal prefix", "empty attention", "native attention recency", "current agent excluded"] }, null, 2));
} finally {
  try { writeFileSync(join(artifacts, "final-state.json"), JSON.stringify(status(), null, 2)); writeFileSync(join(artifacts, "final-ls.json"), JSON.stringify(ls(), null, 2)); } catch {}
  writeFileSync(join(artifacts, "app.log"), logs);
  // Only processes created here and our uniquely named core session are stopped.
  if (app && app.exitCode === null) { app.kill("SIGTERM"); await sleep(600); }
  try { command(coreBin, ["server", "stop"]); } catch {}
  if (server && server.exitCode === null) server.kill("SIGTERM");
}
