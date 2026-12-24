# Herdr TUI compatibility mod

This is a standalone Herdr desktop mod, not an app or powertools fork.
Keep source in this repository; deploy copies to HERDR_APP_HOME/mods/tui-compat.
Never modify shipped mods, layouts, themes, or unrelated shortcuts.

Read README.md before changes. Runtime is native GPUI JavaScript, not a browser or Node.
Use the installed herdr.d.ts/gpui-kit.d.ts as the version-specific API authority.
No network, shell subprocesses, clipboard access, or polling in the runtime mod.

Checks: `npm test`, `npm run check` (needs herdr-app), and isolated native UI testing.
Never synthesize input on the user's display. Test windows need a private display,
HERDR_APP_HOME, HC_SESSION, and XDG_STATE_HOME. Never stop the user's app or core.
Do not commit installed user configuration, machine names, terminal contents or backups.
The installer must preserve unrelated JSON entries and refuse conflicting keys or
locally edited managed files. Keep install/uninstall reversible.
