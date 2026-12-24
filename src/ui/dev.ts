/**
 * In-game dev console. Toggle with F2 or Backquote (`).
 * Used both by developers and by the automated smoke tests to control ticks, freeze,
 * spawning, items and navigation.
 */
export class DevConsole {
  readonly root: HTMLDivElement;
  private logEl: HTMLDivElement;
  private inputEl: HTMLInputElement;
  open = false;
  private history: string[] = [];
  private histIdx = -1;
  private lines = 0;

  constructor(
    private execFn: (cmd: string) => string,
    private onToggle?: (open: boolean) => void,
  ) {
    const root = document.createElement("div");
    root.id = "dev-console";
    root.hidden = true;
    root.innerHTML = `
      <div class="dev-head">
        <span class="dev-title">HELLCUBE · DEV CONSOLE</span>
        <span class="dev-hint">F2 / \` closes · "help" lists commands · "tick 10" steps frames while frozen</span>
      </div>
      <div class="dev-log" aria-live="polite"></div>
      <div class="dev-input-row">
        <span class="dev-prompt">&gt;</span>
        <input class="dev-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Dev command" />
      </div>`;
    this.root = root;
    this.logEl = root.querySelector(".dev-log") as HTMLDivElement;
    this.inputEl = root.querySelector(".dev-input") as HTMLInputElement;
    const app = document.getElementById("app") ?? document.body;
    app.appendChild(root);

    // Capture-phase hotkeys so the browser/game never see them.
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.code === "F2" || e.code === "Backquote") {
          const t = e.target as HTMLElement | null;
          const inOtherField = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT") && t !== this.inputEl;
          if (inOtherField) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          this.toggle();
        } else if (e.code === "Escape" && this.open) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.toggle(false);
        }
      },
      true,
    );

    this.inputEl.addEventListener("keydown", (e) => {
      // The console owns every key while its input is focused.
      e.stopPropagation();
      if (e.code === "Enter" || e.code === "NumpadEnter") {
        e.preventDefault();
        const cmd = this.inputEl.value.trim();
        this.inputEl.value = "";
        if (!cmd) return;
        this.history.push(cmd);
        this.histIdx = this.history.length;
        this.exec(cmd);
      } else if (e.code === "ArrowUp") {
        e.preventDefault();
        if (this.history.length === 0) return;
        this.histIdx = Math.max(0, this.histIdx - 1);
        this.inputEl.value = this.history[this.histIdx] ?? "";
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        this.histIdx = Math.min(this.history.length, this.histIdx + 1);
        this.inputEl.value = this.history[this.histIdx] ?? "";
      }
    });
  }

  toggle(force?: boolean): void {
    const next = force ?? !this.open;
    if (next === this.open) return;
    this.open = next;
    this.root.hidden = !next;
    document.body.classList.toggle("dev-open", next);
    if (next) {
      this.inputEl.focus();
      this.scroll();
    } else {
      this.inputEl.blur();
    }
    this.onToggle?.(next);
  }

  log(text: string, cls = ""): void {
    const div = document.createElement("div");
    div.className = `dev-line ${cls}`;
    div.textContent = text;
    this.logEl.appendChild(div);
    this.lines++;
    while (this.lines > 220) {
      this.logEl.firstElementChild?.remove();
      this.lines--;
    }
    this.scroll();
  }

  private scroll(): void {
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  exec(cmd: string): void {
    this.log(`> ${cmd}`, "cmd");
    let out = "";
    try {
      out = this.execFn(cmd);
    } catch (err) {
      out = `ERROR: ${err instanceof Error ? err.message : String(err)}`;
    }
    if (out) this.log(out);
  }
}
