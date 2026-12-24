# HELLCUBE — UI/UX Guidelines, Flows & Mockup Prompts

This document captures how the HELLCUBE interface should behave and feel. It has three parts:
1. **Rules** we hold ourselves to when changing any screen.
2. **Flows** the player actually walks through.
3. **UI/UX mockup prompts** for an image AI — one prompt = one image — if you want visual inspiration for layout, hierarchy and mood. The real interface is DOM/CSS and does not load images.

---

## 1. Rules

### 1.1 Never flash the screen
- The screen shell (`#ui .screen`) is **one persistent element**. Data changes (picking a character, spending a point, toggling a trait, buying an item) only swap its inner HTML. No fade, no slide, no scroll reset.
- The entrance animation (`screen-enter`) plays **only when navigating to a different screen**.
- The pause/inventory overlay keeps **one persistent panel**. Switching tabs or toggling options updates the panel in place; the body's scroll position is preserved.
- Selection state changes through CSS transitions (border, glow, colour), never through re-mounting the whole page.

### 1.2 Stable geometry
- The overlay modal has a **fixed size** (`min(1080px, 100%)` × `min(88vh, 780px)`). Tabs never resize it; the body scrolls internally and the footer stays pinned.
- Action rows keep their buttons in place; unavailable actions are **disabled**, not removed (focus falls back gracefully if the focused button becomes disabled).
- The HUD never reflows: fixed corners, fixed widths, numbers update in place.

### 1.3 One place per action
- **Single modal invariant.** No menu ever opens over another menu. `openOverlay` refuses while any dialog is open; the screen behind a dialog is `inert` (no clicks, focus or keyboard reach); leaving for another non-combat/non-map screen clears stale overlays. In combat the overlay is a modal over the fight (`PAUSED`); from the map or a market it opens as a **RUN MENU** screen that replaces the previous screen (`BACK`), not a modal over a modal.
- No duplicated menus. The pause overlay is not "pause menu inside a pause menu": it opens **directly on a tab** (CHARACTER by default, INVENTORY when opened with I / Y), with tabs `CHARACTER · INVENTORY · HOW TO PLAY · OPTIONS`, a pinned footer with `RESUME` and `ABANDON RUN`, and a one-line hint.
- **Campaign level-up is a mandatory modal.** It replaces any open dialog, pauses combat, and only closes after every attribute point is spent and `CONTINUE` is pressed. Esc, P, B, Start, I/Y, E/Q and clicking the backdrop cannot dismiss it.
- Clicking the dim backdrop closes only the optional pause overlay, never a mandatory choice.
- Abandon / erase / overwrite-campaign actions are two-step confirmations on the same button, never a blocking browser dialog.
- Opening a dialog drops buffered combat edges (dash / confirm) so a held button cannot activate a choice in the new dialog.

### 1.4 Information hierarchy
- Screen order: **kicker (where am I) → title (what is this) → context line (run/character state) → content → actions**.
- Colour carries meaning: rarity colours on item borders, names and tags; gold = points, highlights and Ash; red = primary action and danger; green = healing/good; orange = warnings/modifiers.
- Numbers are formatted for reading: `DMG 10 · 5.0/s · 1 shot`, `Pierce 2 · Heavy`, `98 / 98`, `iLvl 5`, `Level 3 · Torment 1`.
- Item cards always show: icon, name (rarity colour), rarity + slot + item level, numeric stats, flavour line, then actions. No hidden tooltips required to decide.
- Player-facing copy never mentions implementation details, devices, browsers or debug tooling. No "keyboard + mouse / gamepad" footers, no dev-console hints.

### 1.5 Focus & input parity (keyboard, mouse, gamepad)
- Every interactive element is a real `<button>` or `<input>`, so mouse, keyboard and gamepad share one focus model.
- Spatial navigation moves to the **aligned** neighbour first (same row/column), so side-by-side buttons are always reachable with left/right and stacked buttons with up/down.
- Focus ring (gold outline) is only shown when the player is navigating with keyboard or gamepad; moving the mouse or clicking hides it.
- Gamepad: D-pad / left stick = navigate · **A** = confirm · **B** = back/close · **Start** = pause/resume · **Y** = inventory · **RB / RT** = next tab · **LB / LT** = previous tab · right stick = aim only · RT = fire · A in combat = dash · X = interact · B in combat = Blood Flask · LB in combat = Hellfire Flask.
- Keyboard: arrows / WASD = navigate (arrow keys in combat aim only, they never fire) · Enter / Space = confirm · Esc = back / pause · I = inventory/character (also opens/toggles the sheet on the map and in markets) · P = pause / opens and closes the map run menu · E / Q = next / previous tab in overlays · Space = dash · Q = Blood Flask · F = Hellfire Flask.
- Gamepad parity on menus: Start opens/closes the run menu (map included), Y opens/toggles inventory/character on the map and in markets, B backs out/leaves markets. The market `LEAVE` button shows its `Esc / B` hint; the overlay footer shows `Q / E · LB / RB or LT / RT switch tabs · Esc / P / B resume`.
- Button hints follow the active device (`body.using-gamepad` hides keyboard caps and shows gamepad caps). A gamepad that is connected when the game boots (or plugged in later) becomes active immediately, so prompts show gamepad glyphs right away; any key press or mouse movement switches them back to keyboard glyphs.
- Roguelike roster: moving focus **or hovering with the mouse** over a Heel previews it in the detail box without committing the selection; leaving the roster (START / BACK) snaps the box back to the committed Heel. Confirming a Heel commits it and moves focus to START. On the roster grid, Right on the last column always goes to START (never BACK), and BACK is reached from START with Up (Down returns to START). The preview header already shows name + title, so the detail box below omits the duplicate heading.
- Opening an overlay places focus on something useful immediately: the active tab (or the first attribute `+` when points are waiting; or the first bag `EQUIP` in the inventory tab).

### 1.6 Feedback
- Every action answers within one frame: click sound, focus ring movement, toast for results that are not visible in place ("Sold for 40 Ash.", "Bag is full."), floating damage numbers, HP bar lag, screen shake and rumble (configurable).
- Destructive or unavailable actions explain themselves ("Not enough Ash.", "Bag is full.", "Hellfire can only be used in combat.").

### 1.7 Copy tone
- Short, punchy, in-world, a little mean. Headings are 1–3 words. Flavour text is one sentence. Mechanics are explained in plain language ("Auto Shoot: fires automatically toward your aim; on gamepad with the right stick idle it targets the nearest enemy. OFF: the right stick only aims — fire with RT.").

---

## 2. Flows

```text
TITLE
 ├─ CONTINUE ──────────────────────────────► HUB
 ├─ START CAMPAIGN → CHARACTER CREATION → HUB
 ├─ ROGUELIKE RUN → ROSTER → MAP (roguelike)
 ├─ HOW TO PLAY → back
 └─ OPTIONS → back
HUB (tabs: EXPEDITION · CHARACTER · INVENTORY · MARKET)
 └─ DESCEND → MAP (campaign)
MAP
 ├─ click available node → BATTLE / ELITE / BOSS → COMBAT
 │     └─ portal → REWARD (pick 1 of 3, or skip for Ash) → MAP
 ├─ SHOP → buy / sell / heal → MAP
 ├─ REST → heal or temper weapon → MAP
 ├─ TREASURE → REWARD → MAP
 ├─ INVENTORY / I / Y → RUN MENU screen on INVENTORY tab (replaces map)
 └─ MENU / Esc / P / Start → RUN MENU screen on CHARACTER tab (replaces map)
COMBAT
 ├─ Esc / P / Start → pause overlay on CHARACTER tab
 ├─ I / Y → pause overlay on INVENTORY tab (I/Y toggles it closed)
 ├─ campaign level-up → mandatory LEVEL UP modal (spend all points → CONTINUE)
 ├─ boss portal → next act MAP (heal 25%) → … → final boss → VICTORY
 └─ HP 0 → DEATH → (campaign) HUB  /  (roguelike) TRY AGAIN → MAP
OVERLAY / RUN MENU (fixed size, tabs: CHARACTER · INVENTORY · HOW TO PLAY · OPTIONS)
 (PAUSED modal over combat; RUN MENU screen replacing map/market; one active dialog only)
 ├─ RT / RB or E → next tab; LT / LB or Q → previous tab
 ├─ RESUME (footer, Esc, B, Start)
 └─ ABANDON RUN (two-step) → HUB (campaign) / TITLE (roguelike)
```

**Run economy loop:** fight rooms → Ash cubes + item choice → equip or keep for selling → spend Ash at markets → return to The Block with everything → spend attribute points → raise Torment → descend again. Death in campaign costs only 20% of carried Ash.

---

## 3. UI/UX mockup prompts (one prompt = one image)

These are **inspiration only** for layout, hierarchy and mood. Every prompt is self-contained. Style preamble: dark charcoal UI panels with thin crimson top accents, chunky cream/red blocky display lettering (no real words needed), gold highlight borders, red primary buttons, rarity colour coding (grey, green, blue, purple, cursed red), small isometric cube icons, dark stone ambience behind the UI. No real readable text unless stated — placeholder bars are fine.

### UI-01 · Title screen · 16:9
```text
Dark 18+ voxel-cube roguelike title screen mockup, 16:9, front view of a flat UI over a live top-down 3/4 cube diorama of a torch-lit hell arena with glowing cube bullets and a crimson-armoured cube hero. Left side: huge chunky blocky logo placeholder in bone-cream and blood-red with dark extruded sides, a short tagline placeholder bar, and a vertical stack of four chunky menu buttons: one bright red primary button, two dark charcoal buttons with gold hover border, and a row of two smaller dark buttons. Right side: the arena scene stays clearly visible, only lightly darkened. Bottom right: a small tagline badge with a red accent bar. Colours: charcoal, crimson, ember orange, gold, cream. Crisp, game UI design, high contrast, no readable text, no watermark.
```

### UI-02 · Character creation · 16:9
```text
Dark 18+ voxel-cube roguelike character creation screen mockup, 16:9, flat UI. Three-column layout on a dark charcoal background with a dim cube arena behind. Left column panel: a 2x3 grid of six small character cards, each with a chunky isometric cube hero icon, a name placeholder bar and a tiny difficulty skull row; one card is selected with a glowing gold border. Below it, a description box with a red left accent bar and three small stat rows. Middle column panel: a text input row, four attribute rows each with a label, description line, minus button, big number and plus button, and below a 3x4 grid of small trait cards, two of them selected with glowing gold borders and one disabled dimmed. Right column panel: a compact character summary with an icon, eight stat cells in a 2x4 grid, two gold trait chips, and a big red primary button at the bottom. Colours: charcoal panels, crimson accents, gold highlights, cream text placeholders. Clean, readable, generous spacing, no readable text, no watermark.
```

### UI-03 · Hub — Expedition tab · 16:9
```text
Dark 18+ voxel-cube roguelike hub screen mockup, 16:9, flat UI over a dim cube arena backdrop. Top bar: square cube-hero portrait, big title placeholder, a line of small stats, and a gold Ash counter pill on the right. Below: a row of four chunky tab buttons, the first one active with a red border. Main area two columns: left has a heading and three large act cards side by side (first selected with gold border and dark red gradient, the other two dimmed and locked), a narrow info strip, and a wide bright red primary button; right has a sidebar panel with three equipment rows, a compact 2x4 stat grid and a 2x3 record grid. Dark charcoal panels with thin crimson top accents, gold highlights, cream placeholders. No readable text, no watermark.
```

### UI-04 · Hub — Inventory & Market · 16:9
```text
Dark 18+ voxel-cube roguelike inventory and market screen mockup, 16:9, flat UI. Two-column layout. Left panel: three stacked equipment slots (weapon, armor, trinket) with cube item icons and coloured rarity borders, and below two consumable rows with flask icons and small buttons. Right panel: a grid of item cards in green, blue and purple rarity borders, each with a cube icon, name bar, three stat lines and small EQUIP and SELL buttons. Second variation thumbnail in the corner shows a market with four item cards and gold price chips. Charcoal panels, crimson accents, gold price chips, cream text placeholders. Clean hierarchy, no readable text, no watermark.
```

### UI-05 · Act map · 16:9
```text
Dark 18+ voxel-cube roguelike branching map screen mockup, 16:9, flat UI. Left two thirds: a large dark board with faint grid lines and a subtle crimson radial glow, containing a vertical branching graph of rounded square node tiles in three columns connected by thin lines; the bottom row has three bright glowing available nodes with gold outlines, the middle nodes are dim, the top node is a red horned skull boss tile; node tiles contain small symbolic glyphs (crossed swords, crown, coin, flame, chest, skull). Right third: a sidebar with a character card, red HP bar, gold XP bar, a row of resource chips and a legend panel listing six node types with coloured glyphs. Charcoal panels, crimson accents, gold glow on available nodes, cream placeholders. No readable text, no watermark.
```

### UI-06 · Combat HUD · 16:9
```text
Dark 18+ voxel-cube bullet-hell roguelike combat HUD mockup over a top-down 3/4 cube arena, 16:9. Top-left: a compact player panel with a cube hero portrait, name bar, a wide red health bar with cream lag edge and a thin gold XP bar. Top-centre: a slim room label pill, and below it a long boss health bar with a name and a small phase tag. Top-right: a gold Ash counter pill and two small flask chips with red and orange dots. Bottom-left: a weapon card with a cube gun icon, weapon name and a stats line. Bottom-right: a small dash cooldown bar with a key cap. Centre of the arena: a small crimson cube hero firing glowing yellow cube bolts at red cube enemies, orange cube bullets spiralling, floating gold damage numbers, red cube blood splats on the stone floor. HUD is minimal, translucent dark strips, never blocking the action. No readable text, no watermark.
```

### UI-07 · Reward screen · 16:9
```text
Dark 18+ voxel-cube roguelike reward screen mockup, 16:9, flat UI over a heavily dimmed cube arena. Centred top: small kicker bar, big cream title placeholder, italic subtitle line, and a row of small reward chips. Centre: three large vertical item cards side by side, each with a thick rarity border (grey, green, blue or purple), a chunky isometric cube item icon at the top, a coloured name bar, three to four stat lines, an italic flavour line, and a hover lift effect on the middle card. Bottom: a ghost button to skip for extra Ash. Charcoal cards on dark background, gold and rarity accents, cream placeholders, generous spacing. No readable text, no watermark.
```

### UI-08 · Market (in-run shop) · 16:9
```text
Dark 18+ voxel-cube roguelike in-run market screen mockup, 16:9, flat UI. Header with a big title placeholder, italic quote line, gold Ash pill and a dark leave button. Left panel: a 4-card row of wares with rarity borders, cube item icons, stat lines and red BUY buttons with gold price chips, one card marked SOLD and dimmed; below two flask rows with buy buttons. Right panel: a blood bath service box with a red HP bar and a wide red button, then a scrollable sell list of compact rows with rarity left borders and small SELL buttons. Charcoal panels, crimson accents, gold price chips, cream placeholders. No readable text, no watermark.
```

### UI-09 · Bonfire / rest · 16:9
```text
Dark 18+ voxel-cube roguelike bonfire screen mockup, 16:9, flat UI over a dim arena with a warm orange glow at the bottom. Centred header with kicker, big title placeholder and italic line. Below: a slim panel with a red HP bar and a weapon line. Centre: two large side-by-side choice cards, each with a big cube icon (a red flask and a golden sigil), a gold title bar and two lines of description; the left card is selected with a gold border and warm gradient. Below: a small DONE tag and a red primary button. Charcoal panels, ember orange glow, gold accents, cream placeholders. No readable text, no watermark.
```

### UI-10 · Pause overlay (single fixed-size modal) · 16:9
```text
Dark 18+ voxel-cube roguelike pause overlay mockup, 16:9. A dimmed game scene behind, and one large fixed-size modal panel centred on screen, about 1080 by 780 proportion, charcoal with a thin crimson top line. Modal header: small bold title placeholder on the left with a muted context line, and a gold pill badge on the right. Below: a tab row of four chunky tab buttons, the first active with a red border. Body: two-column character sheet with a cube hero portrait, passive line, two gold trait chips, four attribute rows with plus buttons, a 2x4 derived stat grid, an XP bar and an equipment list. Footer pinned at the bottom: a red RESUME button and a dark red ABANDON button on the left, a muted hint line on the right. Body has its own scrollbar; the modal never changes size. No readable text, no watermark.
```

### UI-11 · Death screen · 16:9
```text
Dark 18+ voxel-cube roguelike death screen mockup, 16:9. Deep red-black radial glow over a dim cube arena. Centred: small kicker line, a gigantic chunky blocky title placeholder in blood red with dark extruded shadow, an italic flavour line, a 4x2 grid of dark stat cells with labels and values, a muted note line, and two buttons (one red primary, one dark ghost). Sombre, dramatic, readable, generous spacing. No readable text, no watermark.
```

### UI-12 · Victory screen · 16:9
```text
Dark 18+ voxel-cube roguelike victory screen mockup, 16:9. Warm gold radial glow over a dim cube arena. Centred: small kicker, a gigantic chunky blocky title placeholder in glowing gold with dark extruded shadow, an italic flavour line, a 4x2 grid of dark stat cells, a muted note line, and three buttons (one red primary, one dark, one ghost). Triumphant, warm, readable. No readable text, no watermark.
```

### UI-13 · Player flow infographic · 16:9
```text
Dark 18+ voxel-cube roguelike player journey infographic on a charcoal background: a clean horizontal flow diagram made of chunky rounded boxes connected by arrows. Top row: Title → Character Creation → Hub → Map → Combat → Reward → Map loop → Boss → next Act → Victory. Side branch from Combat: Pause Overlay with four tabs (Character, Inventory, How to Play, Options) and Resume / Abandon buttons. Bottom row: Death → Hub (campaign keeps gear) and Death → Retry (roguelike). Boxes in charcoal with crimson and gold accents, small cube icons for each step, cream placeholder labels. Flat vector-like infographic style, clean, readable structure, no real readable text, no watermark.
```

### UI-14 · Cube UI icon set · 1:1
```text
Dark 18+ voxel-cube roguelike UI icon set on a flat near-black background, one image: a 4x4 grid of chunky isometric cube icons, each on its own small rounded dark tile with a subtle border. Icons: red crossed cube swords, golden crown cube, green coin cube, orange flame cube, gold treasure chest cube, red horned skull cube, red blood flask cube, orange hellfire flask cube, gold ash cube, red medkit cube with a white cross, blue shield cube, purple hex orb cube, cyan portal cube, grey gear cube, yellow lightning cube, cream book cube. Bold, readable at small sizes, soft top-left lighting, subtle glow on emissive icons, no readable text, no watermark.
```

---

## 4. Quick checklist before shipping any UI change

- [ ] Does any action cause a full-screen fade, flash or scroll jump? (Should be no.)
- [ ] Can two menus/modals ever be visible or interactable at the same time? (Should be no.)
- [ ] Does the overlay keep the same width and height when switching tabs? (Yes.)
- [ ] Can every button be reached with arrows/WASD and D-pad/stick, and activated with Enter/Space/A? (Yes.)
- [ ] Can tabs be switched with RB/RT, LB/LT (and E/Q on keyboard) while paused? (Yes.)
- [ ] Does every displayed shortcut (Esc, P, I, Y, E/Q, Start, B) actually do what it says on that screen? (Yes.)
- [ ] Is the campaign level-up modal still mandatory after Esc/P/B/Start/backdrop/I/E attempts? (Yes.)
- [ ] Is focus placed somewhere useful when a screen or overlay opens? (Yes.)
- [ ] Does any player-facing copy leak technical/device noise? (Should be no.)
- [ ] Are numbers formatted, rarity colours applied, and disabled actions explained? (Yes.)
