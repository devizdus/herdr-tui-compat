import { View, div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { agents, checking, closeOverlay, focused, keys, layout, nextCommand, notify, openOverlay, panes, props, run, settings, spaces, theme } from "herdr";
import { HINTS, MOD, PREFIX, hasVisibleMod, helpRows, keyName, nextPane, resizeAction, resolveKey, tabInsets } from "./keymap.js";

export default class TuiCompat extends View {
  init(p, cx) {
    this.options = p ?? props() ?? {};
    this.mode = this.options.mode === "help" ? "help" : "prefix";
    this.origin = focused();
    this.closed = false;
    this.filter = "";
    this.handle = cx.focus_handle();
    if (this.mode === "help") {
      this.input = InputState.new({ placeholder: "Filter TUI and app shortcuts…" });
      this.input.on("change", (_event, cx) => { this.filter = this.input.value(); cx.notify(); });
    }
    if (checking()) return;
    this.takeFocus();
    // Overlay focus is assigned after init; reclaim once it has been mounted.
    cx.timer.after(30, () => { if (!this.closed) this.takeFocus(); });
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        cx.notify();
        if (command === "send-prefix") this.sendPrefix();
        if (command === "help") this.showHelp();
      }
    });
  }

  takeFocus() {
    if (this.input) this.input.focus();
    else this.handle.focus();
  }

  dismiss() {
    if (this.closed) return;
    this.closed = true;
    if (this.options.overlay) closeOverlay(this.options.overlay);
  }

  close() {
    this.closed = true;
    this.input?.release();
  }

  sendPrefix() {
    const terminal = this.origin?.terminal;
    // Explicit targeting also handles remote terminals and peek, without hc subprocesses.
    if (terminal) run("terminal.send_key", { terminal, keys: PREFIX });
    this.dismiss();
  }

  showHelp() {
    this.dismiss();
    openOverlay({ mod: MOD, props: { mode: "help" }, kind: "dialog", width: 0.85, height: 0.8 });
  }

  press(e, cx) {
    const key = keyName(e);
    if (this.mode === "help") {
      if (key === "escape") { cx.stop_propagation(); this.dismiss(); }
      return;
    }
    cx.stop_propagation();
    if (key === PREFIX) return this.sendPrefix();
    if (this.mode === "resize") {
      const action = resizeAction(key);
      if (action?.close) return this.dismiss();
      if (action) run("pane.resize", action);
      return;
    }
    const binding = resolveKey(key);
    if (!binding || binding.special === "cancel") return this.dismiss();
    if (binding.special === "help") return this.showHelp();
    if (binding.special === "send-prefix") return this.sendPrefix();
    if (binding.special === "resize") { this.mode = "resize"; cx.notify(); return; }
    this.dismiss();
    if (binding.note) {
      notify({ title: `${binding.label}: not included yet`, body: binding.note, level: "info", timeout: 3500 });
    } else if (binding.command) {
      run(binding.command, binding.args);
    } else {
      this.special(binding.special);
    }
  }

  special(action) {
    const available = keys();
    if (action === "picker") {
      const hasGoTo = available.some((k) => k.action === "mod.open:go-to");
      run("mod.open", { name: hasGoTo ? "go-to" : "picker" });
    } else if (action === "cycle-next" || action === "cycle-prev") {
      const pane = nextPane(panes(), this.origin, action === "cycle-next" ? 1 : -1);
      if (pane) run("pane.focus", { pane });
    } else if (action === "worktree") {
      const space = spaces().find((s) => s.id === this.origin?.space);
      if (space) openOverlay({ mod: "worktree", kind: "dialog", width: 560, height: 480, props: { space: space.id, folder: this.origin?.cwd ?? space.folder, action: "new" } });
    } else if (action === "attention") {
      if (hasVisibleMod(layout(), "mark-agents-unread") && available.some((k) => k.action === "mark-agents-unread.next-attention")) {
        run("mark-agents-unread.next-attention");
      } else {
        const list = agents().filter((a) => ["blocked", "done"].includes(a.status));
        const next = list.find((a) => a.address !== this.origin?.terminal) ?? list[0];
        if (next) run("agent.focus", { terminal: next.address });
        else notify({ title: "No agents waiting for attention", timeout: 1800 });
      }
    } else if (action === "reload") {
      notify({ title: "Configuration reloads automatically", body: "Save keys, mods or your personal layout to apply changes.", timeout: 2500 });
    }
  }

  render() {
    return this.mode === "help" ? this.help() : this.hint();
  }

  hint() {
    const t = theme();
    const insets = tabInsets(layout()) ?? { left: 0, right: 0, bottom: 0 };
    const viewport = globalThis.window?.viewport_size?.() ?? { width: 1200, height: 800 };
    const zoom = Number(settings().zoom) || 1;
    const height = Math.max(70, viewport.height / zoom - 9 - insets.bottom);
    const hints = this.mode === "resize"
      ? [["hjkl / arrows", "resize 40px"], ["Shift", "120px"], ["Esc / Enter / q", "done"]]
      : HINTS;
    return v_flex()
      .id("tui-compat-prefix")
      .track_focus(this.handle)
      .on_key_down((e, cx) => this.press(e, cx))
      .on_mouse_down("left", () => this.dismiss())
      .w_full().h(height).justify_end()
      .pl(Math.max(0, insets.left - 9)).pr(insets.right + 9)
      .child(h_flex()
        .id("tui-compat-hint")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .w_full().flex_none().flex_wrap().items_center().px(12).py(10).gap_x(16).gap_y(8)
        .border_t_1().border_color(t.accent).bg(t.popover).text_size(12).text_color(t.foreground)
        .child(div().font_semibold().text_color(t.accent).child(this.mode === "resize" ? "Resize" : "Ctrl+B"))
        .children(hints.map(([key, label]) => h_flex().gap(5).items_center()
          .child(div().font_semibold().text_color(t.accent).child(key))
          .child(div().text_color(t.muted).child(label))))
        .when(this.mode === "prefix", (el) => el.child(div().text_color(t.dim).child("Esc cancel"))));
  }

  help() {
    const t = theme();
    const rows = helpRows(this.filter, keys());
    const groups = [...new Set(rows.map((row) => row.group))];
    return v_flex()
      .id("tui-compat-help")
      .track_focus(this.handle)
      .on_key_down((e, cx) => this.press(e, cx))
      .size_full().min_h(0).p(20).gap(12).bg(t.popover).text_size(12).text_color(t.foreground)
      .child(h_flex().items_center().justify_between().flex_none()
        .child(div().font_semibold().text_size(17).child("Herdr TUI shortcuts"))
        .child(div().id("tui-help-close").text_color(t.muted).cursor_pointer().on_click(() => this.dismiss()).child("Esc close")))
      .child(div().text_color(t.muted).flex_none().child("Press Ctrl+B, release, then a key. Existing app shortcuts still work."))
      .child(Input.new(this.input).h(34).flex_none().px(10).rounded(6).border_1().border_color(t.border).bg(t.background))
      .child(v_flex().id("tui-help-scroll").flex_1().min_h(0).overflow_y_scrollbar().gap(16)
        .when(!rows.length, (el) => el.child(div().text_color(t.muted).child("No matching shortcuts")))
        .children(groups.map((group) => v_flex().gap(3)
          .child(div().font_semibold().text_color(t.muted).py(4).child(group))
          .children(rows.filter((row) => row.group === group).map((row) => h_flex().gap(16).px(6).py(5).items_center()
            .child(div().w(180).flex_none().font_semibold().text_color(row.note ? t.dim : t.accent)
              .child(group.startsWith("App ·") ? row.key : `Ctrl+B  ${row.key}`))
            .child(v_flex().flex_1().min_w(0)
              .child(div().text_color(row.note ? t.muted : t.foreground).child(row.label))
              .when(Boolean(row.note), (el) => el.child(div().text_size(11).text_color(t.dim).child(row.note)))))))))
      .child(div().flex_none().text_size(11).text_color(t.dim).child("Capital letters mean Shift. Full copy mode and copy notifications are separate features."));
  }
}
