// Key normalization and terminal-area insets adapted from herdr-tui-mode (MIT).
// See THIRD_PARTY_NOTICES.md. This table drives both dispatch and the help UI.

export const MOD = "tui-compat";
export const PREFIX = "ctrl-b";
const call = (group, key, label, command, args = {}) => ({ group, key, label, command, args });
const special = (group, key, label, action) => ({ group, key, label, special: action });

export const BINDINGS = [
  call("Tabs", "c", "New tab", "tab.new"),
  call("Tabs", "n", "Next tab", "tab.next"),
  call("Tabs", "p", "Previous tab", "tab.prev"),
  special("Tabs", "1–9", "Select tab by number", "tab-number"),
  call("Tabs", "T", "Rename tab", "tab.rename"),
  call("Tabs", "X", "Close tab", "tab.close"),
  call("Panes", "v", "Split right", "pane.split", { direction: "right" }),
  call("Panes", "-", "Split down", "pane.split", { direction: "down" }),
  ...Object.entries({ h: "left", j: "down", k: "up", l: "right" }).flatMap(([key, direction]) => [
    call("Panes", key, `Focus ${direction}`, "pane.go", { direction }),
    call("Arrange", key.toUpperCase(), `Swap ${direction}`, "pane.swap", { direction }),
  ]),
  special("Panes", "Tab", "Next pane", "cycle-next"),
  special("Panes", "Shift+Tab", "Previous pane", "cycle-prev"),
  call("Panes", "x", "Close pane", "pane.close"),
  call("Panes", "z", "Zoom / unzoom pane", "pane.zoom"),
  call("Panes", "P", "Rename pane", "pane.rename"),
  special("Arrange", "r", "Resize mode (r / Esc / Enter to finish)", "resize"),
  call("Spaces", "N", "New space", "space.new"),
  call("Spaces", "W", "Rename space", "space.rename"),
  call("Spaces", "D", "Close space", "space.close"),
  special("Spaces", "G", "New worktree", "worktree"),
  special("Spaces", "w", "Workspace picker", "picker"),
  special("Spaces", "g", "Go to space / tab / agent", "picker"),
  special("Agents", "o", "Most recent agent needing attention", "attention"),
  special("Agents", "Alt+1–9", "Select agent by number", "agent-number"),
  call("App", "b", "Toggle sidebar", "layout.toggle", { id: "sidebar" }),
  call("App", "s", "Settings", "app.settings"),
  call("App", "q", "Close window (terminals keep running)", "window.close"),
  special("App", "R", "Configuration reloads automatically", "reload"),
  special("App", "?", "All shortcuts", "help"),
  special("App", "Ctrl+B", "Send Ctrl+B to terminal", "send-prefix"),
  special("App", "Esc", "Cancel", "cancel"),
];

export const UNAVAILABLE = [
  { group: "Not in this version", key: "[", label: "Full TUI copy mode", note: "Use native selection, Ctrl+Shift+C and terminal search for now." },
  { group: "Not in this version", key: "e", label: "Edit scrollback in an external editor", note: "Not included: it needs external commands and temporary files." },
];

export const HINTS = [
  ["c", "new tab"], ["n/p", "tabs"], ["v/-", "split"], ["hjkl", "focus"],
  ["x", "close"], ["z", "zoom"], ["r", "resize"], ["w", "spaces"], ["?", "all keys"],
];

const RU = "йцукенгшщзхъфывапролджэячсмитьбюё";
const QWERTY = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const RU_KEYS = Object.fromEntries([...RU].map((c, i) => [c, QWERTY[i]]));
const SHIFTED = { "[": "{", "]": "}", ";": ":", "'": '"', ",": "<", ".": ">", "`": "~", "/": "?", "-": "_", "=": "+" };
const latin = (char) => {
  const lower = char.toLowerCase();
  const base = RU_KEYS[lower];
  return base ? (char === lower ? base : SHIFTED[base] ?? base.toUpperCase()) : char;
};

export function keyName(e) {
  const m = e.modifiers ?? {};
  const key = latin(e.key ?? "");
  if (m.control || m.alt || m.platform || m.function) {
    return [m.control && "ctrl", m.alt && "alt", m.platform && "super", m.function && "fn", m.shift && "shift", key.toLowerCase()].filter(Boolean).join("-");
  }
  if (key.length > 1) return m.shift ? `shift-${key}` : key;
  if (e.key_char) return latin(e.key_char);
  return m.shift ? SHIFTED[key] ?? key.toUpperCase() : key;
}

const aliases = { tab: "Tab", "shift-tab": "Shift+Tab", "ctrl-b": "Ctrl+B", escape: "Esc", left: "h", down: "j", up: "k", right: "l" };
export function resolveKey(key) {
  if (/^[1-9]$/.test(key)) return call("Tabs", key, `Tab ${key}`, "tab.select", { index: Number(key) });
  if (/^alt-[1-9]$/.test(key)) return call("Agents", key, "Select agent", "agent.select", { index: Number(key.at(-1)) });
  return BINDINGS.find((b) => b.key === (aliases[key] ?? key)) ?? UNAVAILABLE.find((b) => b.key === key) ?? null;
}

export function nextPane(panes, focus, by) {
  // Layout terminal blocks and peek must not accidentally act on a source pane.
  if (!focus?.pane) return null;
  const list = panes.filter((p) => p.tab === focus.tab);
  const index = list.findIndex((p) => p.pane === focus.pane);
  return index < 0 || !list.length ? null : list[(index + by + list.length) % list.length].pane;
}

export function resizeAction(key) {
  // Match TUI 0.9.5 key-code routing: modifiers do not accelerate arrows,
  // uppercase letters are not hjkl, and only the unmodified resize binding exits.
  const code = key.replace(/^(?:(?:ctrl|alt|super|fn|shift)-)+/, "");
  if (code === "escape" || code === "enter" || key === "r") return { close: true };
  const character = code.length === 1 && key.includes("shift-") ? code.toUpperCase() : code;
  const direction = { h: "left", j: "down", k: "up", l: "right", left: "left", down: "down", up: "up", right: "right" }[character];
  // Use the app's standard resize amount, just as the TUI uses its native default.
  return direction ? { direction } : null;
}

export function attentionTarget(agents, focus) {
  const current = focus?.terminal ?? focus?.agent;
  const rank = (value) => Number.isFinite(value) ? value : -1;
  return agents
    .filter((a) => ["blocked", "done"].includes(a.status) && a.address !== current && !a.focused)
    .sort((a, b) => {
      // Known state timestamps first; seq handles ties and older cores without since.
      // Stable address ordering makes equal/unknown recency independent of layout order.
      return rank(b.since) - rank(a.since) || rank(b.seq) - rank(a.seq)
        || (a.address < b.address ? -1 : a.address > b.address ? 1 : 0);
    })[0] ?? null;
}

export function tabInsets(node) {
  if (!node || node.hidden) return null;
  if (node.content?.tab) return { left: 0, right: 0, bottom: 0 };
  const children = (node.children ?? []).filter((c) => !c.hidden && (node.type !== "stack" || !node.active || c.id === node.active));
  for (let i = 0; i < children.length; i++) {
    const inner = tabInsets(children[i]);
    if (!inner) continue;
    if (node.type === "stack") return inner;
    const before = children.slice(0, i);
    const after = children.slice(i + 1);
    const siblings = node.type === "column" ? after : [...before, ...after];
    if (siblings.some((c) => typeof c.size?.px !== "number")) return null;
    const gap = (node.gap ?? 0) + (node.divider?.width ?? 0);
    const extent = (items) => items.reduce((sum, c) => sum + c.size.px + gap, 0);
    const padding = Array.isArray(node.padding) ? node.padding : [node.padding ?? 0, node.padding ?? 0];
    if (node.type === "row") return { left: inner.left + extent(before) + padding[1], right: inner.right + extent(after) + padding[1], bottom: inner.bottom + padding[0] };
    return { ...inner, left: inner.left + padding[1], right: inner.right + padding[1], bottom: inner.bottom + extent(after) + padding[0] };
  }
  return null;
}

export function helpRows(query, nativeKeys = []) {
  const q = query.trim().toLowerCase();
  const native = nativeKeys.filter((k) => k.action !== "terminal" && !k.section.startsWith(`mod:${MOD}`) && !String(k.action).includes(`mod.open:${MOD}`))
    .map((k) => ({ group: `App · ${k.section}`, key: k.keys, label: actionLabel(k.action) }));
  return [...BINDINGS, ...UNAVAILABLE, ...native].filter((b) => !q || `${b.group} ${b.key} ${b.label} ${b.note ?? ""}`.toLowerCase().includes(q));
}

function actionLabel(action) {
  if (typeof action === "object") return action.command ?? "Command";
  if (action.startsWith("send:")) return "Send terminal key";
  if (action.startsWith("{")) {
    try { return JSON.parse(action).command ?? "Command"; } catch { return action; }
  }
  return action.replace(/[._]/g, " ").replace(/:/g, " · ");
}
