# Third-party notices

## herdr-tui-mode

https://github.com/kryptamine/herdr-tui-mode
Reviewed revision: `49bcaf4407b81f1cb8ccfbd6bcd9aff63dd7ef3f`.

The Russian/QWERTY key-normalization and terminal-area inset algorithms in
`mods/tui-compat/keymap.js` are adapted from this project's `src/tui/logic.ts`.
The bottom hint and mode architecture were also informed by that project.
This repository does not include its sidebar, theme, tab bar, external-command
helpers, or full copy mode.

The MIT License (MIT)

Copyright (c) 2026 Alexander Satretdinov

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.


## References, not bundled code

- Herdr TUI 0.9.5 key defaults:
  https://github.com/herdrdev/herdr/blob/v0.9.5/src/config/model.rs
- Official tmux-prefix mod:
  https://github.com/herdrdev/herdr-layout-examples/tree/main/tmux-prefix
- Herdr copy-toast (researched, not bundled):
  https://github.com/AbdulazizFF/herdr-copy-toast

Herdr, Ghostty and GPUI are separate projects, not dependencies vendored here.
