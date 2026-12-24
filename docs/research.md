# Research: TUI compatibility in Herdr desktop

Research date: 2026-12-24. Target app: 0.1.21; reference TUI: 0.9.5.
Sources were inspected through GitHub APIs/raw source and compared with the
installed version's declarations. Research alone was not treated as a UI test.

## Candidates

| Project | Strength | Why not install it wholesale |
| --- | --- | --- |
| [herdr-tui-mode](https://github.com/kryptamine/herdr-tui-mode) | Bottom which-key hint, resize/copy modes, Russian layout support, tests; MIT | Also replaces sidebar, tabs and theme. Workspace navigation depends on its own sidebar. Repeated Ctrl+B cancels instead of forwarding. |
| [Official tmux-prefix](https://github.com/herdrdev/herdr-layout-examples/tree/main/tmux-prefix) | Small independent mod, repeatable navigation, literal prefix | tmux rather than Herdr keys; popup at the top; older capability assumptions |
| [herdr-tmux-prefix](https://github.com/Gwynbleid85/herdr-tmux-prefix) | Quiet footer, repeats, explicit help | Hides full hints until requested, tmux mapping |
| [herdr-tmux-binds](https://github.com/fjij/herdr-tmux-binds) | User JSON keymap; MIT | tmux mapping, not our bottom-hint design |
| [herdr-tui-prefix](https://github.com/cosmincartas/herdr-tui-prefix) | Herdr-like letters, small popup | Partial coverage; no license detected during research |
| [herdr-prefix](https://github.com/thejezzi/herdr-prefix) | Independent Herdr prefix overlay | Fixed centered bar, old API limits, prefix-to-terminal unsupported; no license detected |
| [herdr-mod-prefix](https://github.com/CarlosColnaghi/herdr-mod-prefix) | Compact hint, configurable prefix, layout handling | Top popup; no license detected |
| [herdr-tui-layout](https://github.com/VedangP57/herdr-tui-layout) | Broad TUI-like layout | Full layout replacement; macOS-focused and documented untested UI paths |
| [herdr-copy-toast](https://github.com/AbdulazizFF/herdr-copy-toast) | Independent observer invoking native notify(); MIT | Separate requirement. Clipboard-comparison heuristic misses same-text copies and some gestures; only Windows live-tested by author |

The source contains multiple shortcuts mapping to one action already. Retaining
native keys requires merging, not replacing keys.json.

## Chosen scope

A small standalone mod, using native app commands only. Reuse/adapt the licensed
key-normalization and inset logic, but do not import a whole layout or require
powertools as a dependency. Prefix-question must show subcommands, not merely
the native key list (the latter cannot infer a mod's internal prefix table).

The same binding table drives dispatch and help. Native bindings are read live
for the help dialog. Native command confirmations remain active.
Go To is reused when available, with the stock picker as fallback. Attention
navigation is deliberately independent of powertools: native agents() statuses,
since and seq select the most recently changed blocked/done agent other than
the current one. Known timestamps precede unknown ones; seq, then address,
break ties. No unread marks or mod command receivers are involved. The previous
optional unread-attention integration was removed after clarifying the TUI's
open_notification_target semantics: choosing an agent by status is an explicit
adaptation, not an exact notification-target action. The app 0.1.21 public API
can post notifications but does not expose their history or a last-target command.

Full copy mode, edit-scrollback helpers, and mouse-copy notifications are not in
this first version. Unsupported keys are explicitly documented, not repurposed.

## Resize compatibility

Resize key routing follows [TUI 0.9.5 route_resize_key](https://github.com/herdrdev/herdr/blob/v0.9.5/src/client/shell/input.rs#L1042-L1069):
r/Esc/Enter ends resize, q is ignored, uppercase H/J/K/L do not move a border,
and arrow modifiers do not accelerate it. Ctrl+B has no resize action and must
not reach the terminal, including through the desktop mod-local command.
The TUI dispatches PaneResize without an explicit amount; the mod likewise uses
pane.resize without px. Its native desktop default is 40 px in app 0.1.21.
This aligns keyboard behavior, not physical geometry across terminal and GUI.
The earlier Shift=120px and q-to-exit behavior was intentionally removed.

## Integration findings

The existing file editor uses Ctrl+B for bold. A global prefix must not override
that more-specific binding. The installer preserves and reports mod-local
shadows, but refuses conflicts in global, terminal or layout scopes.

The mod needs no layout edits. Its temporary popup aligns with the active
terminal block using fixed siblings; weighted/unknown geometry falls back to the
window width. Theme colors are inherited. No toast renderer is replaced.

No external commands, clipboard reads/writes, network requests or polling run in
the mod. Installation uses the local Herdr checker. UI tests use a private
Xvfb display, app home, core session and user/state directories.

## Validation

- Pure keymap/attention-selection tests, actual View code tested with stubbed
  host boundaries, install/update/uninstall and conflict/preservation tests.
- Native attention selection with the unread mod present, hidden or absent is
  covered at the View boundary; recency, current-agent exclusion and older-core
  timestamp fallback are covered by pure tests.
- Resize direction/modifier/exit behavior and modal Ctrl+B handling are covered
  at the pure-function and actual View boundaries.
- Native resize tests exercise all three exits, ignored q and Ctrl+B, and verify
  no input leakage with a private raw-byte reader; both stock and powertools
  layouts pass. The updated resize hint is captured and reviewed.
- Native `herdr-app check`.
- Actual keyboard integration on a private X display, both stock layout and a
  copy of the user's powertools runtime: bottom hint, searchable help, create
  tab, split, resize, cancellation, native Ctrl+Tab, literal Ctrl+B.
- Native `o` tested in both layouts with synthetic OSC 7501 reports: newest
  blocked agent wins, the current agent is excluded, and an empty candidate
  list leaves focus unchanged. No real coding agents are started.
- Powertools Go To opening tested in the copied layout.
- Screenshots reviewed; no input was synthesized on the user's display.
- Native Wayland input was not automated; the real session's config load/status
  is checked after installation. Headless native input tests use X11/Xvfb.
