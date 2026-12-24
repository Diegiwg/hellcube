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

/**
 * Phones and tablets are not supported: the game needs a keyboard+mouse or gamepad and a
 * desktop-class GPU. Conservative detection so touchscreen laptops still work.
 */
function isMobileDevice(): boolean {
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod|Windows Phone|webOS|BlackBerry|IEMobile|Opera Mini|Mobile|Silk/i.test(ua)) return true;
  // iPadOS 13+ reports a Macintosh UA with touch points.
  if (/Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1) return true;
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const small = Math.min(window.screen.width || 9999, window.screen.height || 9999) <= 820;
  return coarse && small && (navigator.maxTouchPoints ?? 0) > 0;
}

function showMobileBlock(): void {
  const el = document.getElementById("mobile-block");
  if (el) el.hidden = false;
  document.body.classList.add("mobile-blocked");
  document.getElementById("boot")?.classList.add("gone");
}

async function boot(): Promise<void> {
  if (isMobileDevice()) {
    showMobileBlock();
    return;
  }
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
