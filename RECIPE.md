# Herdr TUI compatibility

Ctrl+B, release, then a Herdr TUI key. A compact bottom hint confirms prefix mode;
Ctrl+B followed by ? opens a searchable window of TUI and current app shortcuts.
Your existing layout, theme and native shortcuts stay unchanged.

![Bottom hint](preview.png)

## What you see

- A temporary strip along the bottom of the terminal area, above its status row,
  clear of fixed sidebars/panels. Window-wide fallback for unknown geometry.
- Theme popover background, 1px accent top edge, 12px text, 12px horizontal and
  10px vertical padding. Accent keys, muted labels, wrapping on narrow windows.
- Ctrl+B badge, frequent actions, ? all keys, Esc cancel. Resize mode shows
  hjkl/arrows and r/Esc/Enter to leave, with no Shift acceleration.
- Help is a centered 85%-wide, 80%-high dialog. A 17px title, explanatory line,
  34px filter, scrollable groups, and a footer explaining Shift and scope.
  Search matches keys, labels, groups and unavailable-feature explanations.
  Existing app keys show their actual section, including editor/powertools keys.

## How it behaves

Use the single BINDINGS table in keymap.js for the full map (also in README).
Prefix waits without a timeout. One recognized action closes it and dispatches
the native command. Esc or an unknown key closes it without sending text.
Resize follows standard TUI 0.9.5: r/Esc/Enter exits; q and unrelated keys are
ignored. H/J/K/L do not resize; modified arrows take one normal step. Dispatch
uses the native app resize amount (40 px in 0.1.21), with no Shift acceleration.
Ctrl+B, through either raw input or the mod-local command, stays modal and does
not send a key to the terminal or dismiss resize.

Ctrl+B twice sends the literal prefix to the originally focused terminal,
including remote terminals, using terminal.send_key, then closes the hint.
No subprocess is necessary. A delayed focus callback never runs after closing.

? closes the strip and opens a separate searchable help dialog. Typing there
filters, never performs destructive TUI commands. Escape dismisses it.
Native shortcuts outside prefix mode are unchanged. Mod-local Ctrl+B bindings
such as editor bold remain more specific and deliberately shadow the prefix.

w/g use powertools Go To if installed, stock picker otherwise. o uses only native
agents(): select another blocked/done agent by newest known since, then seq,
then address for deterministic ties. Unknown timestamps sort after known ones.
The original terminal and focused agents are excluded. There is no powertools
unread-state integration; this is not the TUI's exact notification-target action.
No eligible agent means an informational toast without moving focus. G opens the
stock worktree dialog in the current space/folder. q closes only the window.
R explains that configuration reloads automatically. [ and e show honest
not-included messages. No copy toast or full copy mode is included.

## Built from

One mod, `mods/tui-compat/`: keymap.js, main.js, mod.json. Manifest place none,
focusable, frameless top-origin popup of viewport width/height; padding places
the visible strip at the terminal area's bottom. Help reuses the mod with
props.mode=help in a native dialog.

APIs: focused, keys, layout, panes, spaces, agents, settings, theme, checking,
run, nextCommand, openOverlay, closeOverlay, notify. GPUI View/div/flex and
InputState/Input. No shell, network, files or clipboard access in runtime code.

The installer merges global/terminal Ctrl+B openers and a mod-local literal-prefix
command. It checks natively before deployment, refuses unowned/edited files,
makes local backups and records ownership for reversible uninstall.

## Watch out

- User Ctrl+B is taken from readline/tmux in terminal scope; double prefix passes it.
- Capital TUI keys use Shift; Russian letters map to QWERTY after the prefix.
- Active layout geometry uses saved clicks, but option-set changes may not be
  reflected by layout(); unknown weighted siblings use the safe width fallback.
- Closing pane/tab/space ends its terminals. Never bypass native confirmations.
- Existing app shortcuts can win over raw mod key handling.
- Herdr creates editor-support files during check; do not commit generated types.
- Never synthesize input on the real display or stop the user's core.
- No automatic updates: deploy from the checkout when intentionally upgrading.

## Done when

- npm test and npm run check pass.
- A private native UI test shows bottom hints and filtered help, runs c/v/r,
  cancels unknown keys, preserves Ctrl+Tab, and forwards a literal Ctrl+B.
- Resize exits on r/Esc/Enter, ignores q/uppercase letters, and prevents Ctrl+B
  or any resize input from leaking into the private raw terminal fixture.
- Native o chooses the newest waiting agent, excludes the current one and
  leaves focus unchanged with no candidates, with and without powertools.
- Installed app status has no configuration/mod errors.
- Existing keys differ only by the three managed additions.
- Install/uninstall preserves unrelated keys, layouts, themes and local edits.
