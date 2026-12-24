// In-page gamepad bot used by tests/fullgame.py to play real combat rooms through the
// normal Input layer (fake standard gamepad, auto-aim + auto-shoot from the game's own settings).
(() => {
  const PAD_BUTTONS = 17;
  const bot = {
    timer: null,
    holdUntil: new Array(PAD_BUTTONS).fill(0),
    tickCount: 0,
    deaths: 0,
  };

  function releaseAll() {
    const pad = window.__pad;
    if (!pad) return;
    pad.axes[0] = 0;
    pad.axes[1] = 0;
    pad.axes[2] = 0;
    pad.axes[3] = 0;
    for (let i = 0; i < pad.buttons.length; i++) {
      if (pad.buttons[i].pressed || pad.buttons[i].value) {
        pad.buttons[i].pressed = false;
        pad.buttons[i].value = 0;
      }
    }
    bot.holdUntil.fill(0);
  }

  function press(i, ms = 110) {
    const now = performance.now();
    const pad = window.__pad;
    if (!pad) return;
    if ((bot.holdUntil[i] || 0) > now) return;
    bot.holdUntil[i] = now + ms;
    pad.buttons[i].pressed = true;
    pad.buttons[i].value = 1;
  }

  function tick() {
    bot.tickCount++;
    const pad = window.__pad;
    if (!pad) return;
    const now = performance.now();
    for (let i = 0; i < pad.buttons.length; i++) {
      if (bot.holdUntil[i] && now >= bot.holdUntil[i]) {
        bot.holdUntil[i] = 0;
        pad.buttons[i].pressed = false;
        pad.buttons[i].value = 0;
      }
    }
    const hc = window.__HC__;
    if (!hc || hc.screen !== "combat" || !hc.arena || hc.overlay || hc.dev.open) {
      releaseAll();
      return;
    }
    const a = hc.arena;
    const p = a.player;
    if (!p || !p.alive || a.phase === "dead" || a.phase === "done") {
      releaseAll();
      return;
    }
    // Right stick stays idle: on gamepad, auto-shoot then locks onto the nearest enemy.
    pad.axes[2] = 0;
    pad.axes[3] = 0;
    const px = p.x;
    const pz = p.z;

    // Cleared: walk through the portal.
    if (a.phase === "cleared") {
      const dx = a.portal.x - px;
      const dz = a.portal.z - pz;
      const d = Math.hypot(dx, dz) || 1;
      if (d > 0.25) {
        pad.axes[0] = dx / d;
        pad.axes[1] = dz / d;
      } else {
        pad.axes[0] = 0;
        pad.axes[1] = 0;
      }
      return;
    }
    if (a.phase === "intro") {
      // Drift gently so the bot is never rooted while the intro plays.
      const ang = a.time * 0.9;
      pad.axes[0] = Math.cos(ang) * 0.6;
      pad.axes[1] = Math.sin(ang) * 0.6;
      return;
    }

    let fx = 0;
    let fz = 0;

    // Slow counter-clockwise orbit keeps the Heel moving instead of cornering itself.
    const r = Math.hypot(px, pz) || 1;
    const targetR = 4.2;
    fx += (px / r) * (targetR - r) * 0.12 + (-pz / r) * 0.32;
    fz += (pz / r) * (targetR - r) * 0.12 + (px / r) * 0.32;

    // Enemy bullets: repel from predicted positions; sidestep bullets heading at us.
    let nearestBullet = Infinity;
    for (const b of a.bullets) {
      if (b.dead) continue;
      const dx = px - b.x;
      const dz = pz - b.z;
      const d = Math.hypot(dx, dz);
      if (d < 3.4) {
        const speed = Math.hypot(b.vx, b.vz) || 1;
        const t = Math.min(0.32, d / speed);
        const bx = b.x + b.vx * t;
        const bz = b.z + b.vz * t;
        const rx = px - bx;
        const rz = pz - bz;
        const rd = Math.hypot(rx, rz) || 1;
        const w = (3.4 - d) / 3.4;
        fx += (rx / rd) * w * 4.2;
        fz += (rz / rd) * w * 4.2;
        const approaching = b.vx * dx + b.vz * dz < 0;
        if (approaching) {
          const nx = -b.vz / speed;
          const nz = b.vx / speed;
          const side = nx * dx + nz * dz >= 0 ? 1 : -1;
          fx += nx * side * w * 2.8;
          fz += nz * side * w * 2.8;
        }
        if (d < nearestBullet) nearestBullet = d;
      }
    }

    // Enemies: kite away, strafe, and keep extra room from bosses/elites.
    let nearestEnemy = Infinity;
    let nearEnemies3 = 0;
    for (const e of a.enemies) {
      if (e.dead || e.state === "dying") continue;
      const dx = px - e.x;
      const dz = pz - e.z;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d < 3.6) nearEnemies3++;
      const radius = e.isBoss ? 6.2 : e.elite ? 3.5 : e.kind === "brute" ? 3.2 : 2.5;
      if (d < radius) {
        const w = (radius - d) / radius;
        const power = e.isBoss ? 4.6 : e.kind === "brute" ? 3.6 : 2.8;
        fx += (dx / d) * w * power;
        fz += (dz / d) * w * power;
        const side = e.id % 2 === 0 ? 1 : -1;
        fx += (-dz / d) * w * 1.5 * side;
        fz += (dx / d) * w * 1.5 * side;
      }
      if (d < nearestEnemy) nearestEnemy = d;
    }

    // Ember Rain / floor hazards: leave the red square.
    for (const h of a.hazards) {
      if (h.gone) continue;
      const dx = px - h.x;
      const dz = pz - h.z;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d < 2.0) {
        const w = (2.0 - d) / 2.0;
        const power = h.exploded ? 1.0 : 4.5;
        fx += (dx / d) * w * power;
        fz += (dz / d) * w * power;
      }
    }

    // Obstacles: repel from the nearest point of each AABB.
    for (const o of a.obstacles) {
      const nx = Math.max(o.x - o.hx, Math.min(px, o.x + o.hx));
      const nz = Math.max(o.z - o.hz, Math.min(pz, o.z + o.hz));
      let dx = px - nx;
      let dz = pz - nz;
      let d = Math.hypot(dx, dz);
      if (d < 0.95) {
        if (d < 0.001) {
          dx = px - o.x;
          dz = pz - o.z;
          d = Math.hypot(dx, dz) || 1;
        }
        const w = (0.95 - d) / 0.95;
        fx += (dx / d) * w * 5.5;
        fz += (dz / d) * w * 5.5;
      }
    }

    // Arena edges.
    if (px > 10.6) fx -= (px - 10.6) * 3.5;
    if (px < -10.6) fx += (-10.6 - px) * 3.5;
    if (pz > 5.7) fz -= (pz - 5.7) * 3.5;
    if (pz < -5.7) fz += (-5.7 - pz) * 3.5;

    // Pickups when it is safe: hearts when hurt, ash when passing nearby.
    if (nearestEnemy > 2.7 && nearestBullet > 1.2) {
      let best = null;
      let bestD = Infinity;
      for (const pk of a.pickups) {
        if (pk.dead) continue;
        if (pk.kind === "heart" && p.hp > p.maxHp * 0.8) continue;
        const d = Math.hypot(px - pk.x, pz - pk.z);
        if (d < 7 && d < bestD) {
          bestD = d;
          best = pk;
        }
      }
      if (best) {
        fx += (best.x - px) * 0.55;
        fz += (best.z - pz) * 0.55;
      }
    }

    let mag = Math.hypot(fx, fz);
    if (mag > 1) {
      fx /= mag;
      fz /= mag;
    } else if (mag > 0.01 && mag < 0.45) {
      fx = (fx / mag) * 0.7;
      fz = (fz / mag) * 0.7;
    }
    pad.axes[0] = fx;
    pad.axes[1] = fz;

    // Buttons: A dash, B blood flask, LB hellfire.
    const dangerClose = nearestEnemy < 1.45 || nearestBullet < 1.0;
    if (dangerClose && p.dashCd <= 0.02 && p.dashT <= 0) press(0, 90);
    const flask = a.run.inventory.consumables.blood_flask || 0;
    if (flask > 0 && p.hp < p.maxHp * 0.5) press(1, 110);
    const hellfire = a.run.inventory.consumables.hellfire_flask || 0;
    if (hellfire > 0 && ((p.hp < p.maxHp * 0.55 && nearestEnemy < 4) || nearEnemies3 >= 10)) press(4, 110);
  }

  bot.start = () => {
    if (bot.timer) return;
    // Make the game switch back to gamepad after any mouse-driven menu clicks.
    window.dispatchEvent(new Event("gamepadconnected"));
    bot.timer = setInterval(tick, 16);
  };
  bot.stop = () => {
    if (bot.timer) clearInterval(bot.timer);
    bot.timer = null;
    releaseAll();
  };
  bot.tick = tick;
  window.__hcBot = bot;
})();
