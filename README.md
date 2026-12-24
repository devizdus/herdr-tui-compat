# herdr-tui-compat

Herdr TUI muscle memory in the Herdr desktop app, without replacing your layout.

**Ctrl+B** opens a compact hint at the bottom of the terminal area.
**Ctrl+B, ?** opens a searchable shortcuts dialog.
Existing app and powertools shortcuts remain intact. No copy toast is included.

![Bottom prefix hint](preview.png)

Requires **herdr-app 0.1.21+**. The runtime has no dependencies, network requests,
external processes, clipboard access, or polling. Node 22+ is only for installation/tests.

## Install

Read your Herdr home's AGENTS.md first. From this checkout:

```sh
npm test
npm run check
node scripts/install.mjs
```

The installer copies only `mods/tui-compat/` and merges three key bindings.
It does not replace layouts, settings, themes, shipped mods, or powertools.
It refuses shortcut conflicts and unowned existing mod folders.
Backups and the install receipt stay in your Herdr home, never in this repository.

`HERDR_APP_HOME` or `--home /absolute/path` selects another app home.
Re-run the installer to update; locally edited managed files cause a refusal.

```sh
node scripts/install.mjs --uninstall
```

Uninstall removes only unchanged managed shortcuts and files. Later unrelated
shortcut edits survive. Locally edited managed files are not deleted.

## Keys

All of these follow Ctrl+B; use Shift for capital letters.

| Key | Action |
| --- | --- |
| c; n / p; 1–9 | New tab; next/previous tab; select tab |
| T / X | Rename/close tab |
| v / - | Split right/down |
| h j k l or arrows | Focus pane |
| H J K L | Swap pane |
| Tab / Shift+Tab | Cycle panes in the current tab |
| x / z / P | Close/zoom/rename pane |
| r | Resize mode: hjkl/arrows; r/Esc/Enter ends, no Shift acceleration |
| N / W / D | New/rename/close space |
| G | New worktree dialog |
| w / g | Space/tab/agent picker (powertools Go To if available, stock picker otherwise) |
| o | Most recently changed blocked/done agent, excluding the current agent (native API only) |
| b / s | Toggle sidebar / settings |
| q | Close this window; core terminals continue running |
| R | Explain automatic configuration reload |
| ? | Searchable TUI and current app shortcuts |
| Ctrl+B | Send a literal Ctrl+B to the original terminal |
| Esc / unbound key | Cancel without typing into the terminal |

A normal prefix action runs once, with no repeat timer. The first key can take
as long as needed. Resize mode persists until explicitly dismissed.

Resize follows standard TUI 0.9.5 controls: `r`, Esc or Enter ends it; `q` and
unrelated keys are ignored. Uppercase H/J/K/L do not resize; Shift+arrows take
one normal step, not a larger one. Ctrl+B is ignored inside resize and never
sent to the terminal there. Sizing uses the desktop app's native default
(40 px in app 0.1.21), not an emulation of the TUI's terminal geometry.

Closing panes/tabs/spaces ends their terminals, just as native app commands do;
native confirmations are not bypassed.

## Deliberate differences from the TUI

- `w` uses a picker, not the TUI sidebar navigation mode.
- `o` selects another agent with native `blocked` or `done` status, newest `since`
  timestamp first; known timestamps precede unknown ones. `seq` breaks ties or
  orders agents without timestamps, then address breaks remaining ties. It does
  not read powertools unread marks or cycle through its attention queue.
  This is not the TUI's exact notification-target action: the app's public mod
  API does not expose notification history. With no other eligible agent it
  shows an informational toast and leaves focus unchanged.
- `[` (full TUI copy mode) and `e` (open scrollback in an editor) are explicitly
  marked unavailable in this first version, rather than silently mapped to different actions.
- `q` closes the desktop window, not a TUI client; the core stays alive.
- `R` is informational: files already hot-reload.
- Russian ЙЦУКЕН letters after the prefix map to their QWERTY equivalents.
- Ctrl+B is taken from readline/tmux. Press it twice to pass it through.
- More-specific user bindings may override the prefix. The installer refuses
  conflicting global/terminal/layout Ctrl+B entries; it does not overwrite them.
  Mod-local bindings (for example Ctrl+B = bold in the file editor) are preserved
  and reported as scopes where the prefix is shadowed.

## Development

`npm test` runs pure keymap, real-view-with-host-stubs, and installer tests.
`npm run check` loads the actual native mod. Native checks do not replace
interactive tests: use an isolated app/core/display, never fake user input on
the real desktop. See `docs/research.md` and `RECIPE.md`.

On Linux, with Xvfb and xdotool available:

```sh
node scripts/native-smoke.mjs
# Optional: test a copy of your powertools runtime files, with no real core state:
HERDR_TUI_TEST_CONFIG="$HOME/.config/herdr-app" node scripts/native-smoke.mjs
```

`XVFB_BIN` selects an unpacked/private Xvfb binary. Screenshots and diagnostics
stay under ignored `artifacts/`. Every run uses a private X display, app home,
core session, user home and state directory; sounds and telemetry are off.
The script stops only its own app/core/display. It leaves the scratch home in
`/tmp` for diagnostics (the path is printed on success).

Runtime source is plain ES modules in `mods/tui-compat/`; no build step.
See `THIRD_PARTY_NOTICES.md` for the upstream ideas and adapted algorithms.
