import { App } from "./app";
import { assets } from "./engine/assets";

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

async function boot(): Promise<void> {
  // Load the build-time generated asset pack (baked arena shells + icon voxel models).
  // If it is missing, the game still starts with runtime fallbacks.
  try {
    await assets.load("./assets/");
  } catch (err) {
    console.warn("[HELLCUBE] asset pack unavailable, using runtime fallbacks:", err);
  }
  new App();
}

boot().catch(showBootError);
