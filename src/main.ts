import { App } from "./app";

function showBootError(err: unknown): void {
  const boot = document.getElementById("boot");
  const msg = err instanceof Error ? err.message : String(err);
  console.error("[HELLCUBE] failed to start:", err);
  if (!boot) return;
  boot.classList.remove("gone");
  boot.innerHTML = `
    <div class="boot-error">
      <div class="boot-error-cube"></div>
      <h1>HELLCUBE COULD NOT START</h1>
      <p>${msg.replace(/[<>&]/g, "")}</p>
      <p class="boot-error-hint">HELLCUBE needs a browser with WebGL2 enabled (recent Chrome, Edge, Firefox or Safari) and JavaScript turned on. If you are in a restricted iframe, try opening the page directly.</p>
    </div>`;
}

try {
  new App();
} catch (err) {
  showBootError(err);
}
