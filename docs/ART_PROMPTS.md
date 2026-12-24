# HELLCUBE — AI Art Prompt Pack (one prompt = one image)

Reference-only art pack for HELLCUBE. The game renders every asset from cubes at runtime and loads **zero image files**; images generated from these prompts are inspiration for palette, silhouette, mood and composition (or later for key art / store pages).

**Rules for this pack**
- **One prompt = one image.** Every block below is self-contained: copy the whole block into your image AI, generate one image, done. No sheets, no grids (except the two dedicated spritesheet prompts at the end).
- Each prompt starts with the same compact **style preamble** so separate generations stay coherent. Do not remove it.
- Generate at the stated **aspect ratio**. Suggested: key art 16:9 · arenas 16:9 · characters/enemies/bosses 1:1 (or 4:5 for bosses) · items/icons 1:1 · spritesheets 1:1.
- Append the **universal negative prompt** if your tool has a negative field.
- Keep the palette lock: Act I ember orange/rust/crimson on charcoal-mauve stone; Act II acid green/bronze on deep teal; Act III magenta/violet on obsidian with gold.
- **Content scope:** 18+ for gore, blood and dark humour only. No explicit sexual content (generators refuse it anyway, and the game does not include it).
- Approved outputs go in `docs/reference/` with the prompt ID in the filename.

**Universal negative prompt**
```text
text, letters, numbers, watermark, signature, logo, UI overlay, HUD, photorealistic, real human anatomy, smooth organic curves, round spheres, soft clay, pixel art, blurry, noise, jpeg artifacts, cropped subject, extra limbs, deformed, explicit sexual content, nudity, fetish content, pastel colours, bright daylight, cute, childish
```

---

## 1. Key art

### KEY-01 · Title key art — the arena diorama · 16:9
```text
Dark 18+ voxel-cube bullet-hell roguelike key art, everything built from chunky axis-aligned cubes and rectangular blocks with crisp hard edges, top-down 3/4 diorama view (camera about 50 degrees down), dark infernal atmosphere, deep blacks, saturated ember and neon emissive accents with soft bloom, bold arcade silhouette, clean digital 3D render look, 4-6 colour palette plus black and bone white, no text, no watermark. A floating rectangular stone arena built from cubes hovers over a glowing lava abyss. At its centre stands a lone stocky cube-built antihero: crimson armoured torso, dark charcoal limbs, pale bone-coloured cube head, two short golden horns, glowing amber cube eyes, holding a chunky blocky nailgun with a glowing muzzle. Behind him at the top of the arena rises a tall blocky gate with two gold-lit pillars, a glowing orange rune in the lintel, hanging crimson banners and four torches with tall orange cube flames. The floor is a checker of mauve-charcoal stone tiles with a central gold inlay and a diamond ring of bronze tiles. Bright glowing orange and yellow cube bullets arc across the scene; a huge horned cube demon with a bone jaw and a glowing orange chest core looms at the far end. Embers drift through the air. Dramatic orange rim light, purple-black shadows, volumetric haze. The left third of the frame is darker and emptier for a title logo. 16:9, poster quality.
```

### KEY-02 · Hero vs bullet storm · 16:9
```text
Dark 18+ voxel-cube bullet-hell roguelike key art, everything built from chunky cubes with crisp hard edges, top-down 3/4 view, deep blacks, saturated neon and ember glow with soft bloom, clean digital 3D render, no text, no watermark. A small cocky cube-built warrior in crimson armour stands in the middle of a cracked stone tile floor marked with a huge bronze-and-gold square ritual pattern. He is seen from above and slightly in front, casting a long shadow toward the viewer. Dozens of glowing cube projectiles in red, orange and magenta, frozen mid-flight, spiral around him in rings. In the background, half hidden in darkness, a colossal throne of stacked black cubes topped with a crown of gold cubes and two glowing magenta eyes. Heavy ember glow from the bottom edge, cold violet fog at the top, epic and threatening but playful. 16:9.
```

### KEY-03 · Logo concept · 16:9
```text
Dark voxel-cube game logo concept on a pure black background: the single word "HELLCUBE" in heavy chunky geometric letters built from stacked cubes, the first half in bone-cream with dark red extruded sides, the second half in glowing blood-red with orange emissive edges, a small horned cube glyph replacing the corner of one letter. Thick 3D block extrusion, isometric depth, subtle ember particles, crisp vector-like edges, nothing else in the frame. 16:9.
```

---

## 2. Arena backdrops (empty, no characters)

### ARENA-01 · Act I — The Bone Yard · 16:9
```text
Dark 18+ voxel-cube roguelike environment art, everything built from chunky cubes, top-down 3/4 diorama view (camera about 50 degrees down), ember glow with soft bloom, deep purple-black shadows, clean digital 3D render, no text, no watermark. A rectangular hell-pit arena inside a cube-built dungeon. The floor is a checker of charcoal-mauve and dusty plum stone square tiles, each with a slightly inset inner square, thin dark seams, scattered cracks, tiny bone fragments and pebbles. At the centre a 3x3 square of bronze-gold tiles and a diamond-shaped ring of darker bronze tiles, with four small glowing rune diamonds at the cardinal points. The far wall is three stacked layers of big dark stone cubes with crenellations, a tall central gate with two chunky pillars, gold trim, a glowing orange rune in the lintel, two crimson hanging banners with glowing emblems, and four wall torches with bright orange cube flames. Corner towers with braziers. The near wall is low so the floor is never hidden. Warm torchlight pools on the floor, drifting ember cubes, empty arena, no characters. 16:9.
```

### ARENA-02 · Act II — The Gilded Maw · 16:9
```text
Dark 18+ voxel-cube roguelike environment art, everything built from chunky cubes, top-down 3/4 diorama view, acid-green glow with soft bloom, deep black-green shadows, clean digital 3D render, no text, no watermark. A rectangular hell-pit arena inside a cube-built organic-stone dungeon. The floor is a checker of deep teal and sea-green stone square tiles with inset inner squares, cracks and scattered pale bone bits. At the centre a 3x3 block of tarnished gold tiles and a diamond ring of olive-gold tiles, four glowing acid-green rune diamonds at the cardinal points. The far wall is stacked mossy dark-teal cubes with crenellations, a central gate with bronze pillars, a glowing acid-green rune in the lintel, hanging toxic-green banners, and four torches burning bright lime-green cube flames. Braziers with green fire, corner towers. Damp, sickly, opulent decay, floating pale-green spores, empty arena, no characters. 16:9.
```

### ARENA-03 · Act III — The Throne of Cubes · 16:9
```text
Dark 18+ voxel-cube roguelike environment art, everything built from chunky cubes, top-down 3/4 diorama view, hot magenta glow with soft bloom, deep obsidian shadows, clean digital 3D render, no text, no watermark. A rectangular hell-pit arena inside an obsidian cube cathedral. The floor is a checker of dark violet and indigo stone tiles with inset squares, a central 3x3 block of antique gold tiles, a diamond ring of gold-brown tiles, four glowing magenta rune diamonds at the cardinal points. The far wall is stacked obsidian-violet cubes with crenellations, a monumental gate with gold-trimmed pillars, a blazing magenta rune in the lintel, magenta banners, and four torches with hot pink cube flames. Behind the gate, a blocky black throne of stacked cubes topped with a crown of gold cubes. Floating violet crystal shards and magenta sparks drift upward. Regal, ominous, final. Empty arena, no characters. 16:9.
```

### ARENA-04 · Boss arena — The Throne · 16:9
```text
Dark 18+ voxel-cube roguelike environment art, everything built from chunky cubes, top-down 3/4 diorama view, ember glow with soft bloom, deep shadows, clean digital 3D render, no text, no watermark. A rectangular hell-pit boss arena, empty in the middle. Two massive pillars stand far back at the upper corners, each carved from stacked dark cubes with bronze bands and a glowing orange rune cube on top. At the top centre rises the great gate and a raised blocky dais of black cubes, where a huge demon would stand. Mauve checker stone floor with a central gold inlay, dark red blood stains on the tiles, red-orange embers floating, dramatic pools of torchlight. No characters. 16:9.
```

### ARENA-05 · Layout — Colonnade · 16:9
```text
Dark 18+ voxel-cube roguelike environment art, everything built from chunky cubes, top-down 3/4 diorama view, ember glow with soft bloom, clean digital 3D render, no text, no watermark. The Act I hell-pit arena (mauve checker stone floor, bronze diamond inlay, torch-lit far wall with a glowing gate) but with four tall chunky stone pillars arranged in a wide rectangle across the middle. Each pillar is stacked dark stone cubes on a bronze base, with a glowing orange rune cube on top and glowing vertical slits on each side. Long soft shadows stretch across the floor. Ember particles, no characters. 16:9.
```

### ARENA-06 · Layout — The Gate & Pyre Ring · 16:9
```text
Dark 18+ voxel-cube roguelike environment art, everything built from chunky cubes, top-down 3/4 diorama view, ember glow with soft bloom, clean digital 3D render, no text, no watermark. The Act I hell-pit arena (mauve checker stone floor, bronze diamond inlay, torch-lit far wall with a glowing gate). In the middle stand four squat stone fire braziers arranged in a wide rectangle: each a bronze-and-stone cube pedestal with a wide bowl and a tall bright orange cube flame, sparks and embers rising. No characters. 16:9.
```

---

## 3. Playable characters — the Heels (all 1:1, dark neutral background, even lighting)

> Each Heel wields a **unique signature weapon**: The Heel → *Hell Nail*, The Butcher → *Meat Grinder*, The Knife → *Barber's Whisk*, The Preacher → *Sermon*, The Sack → *Dead Weight*, The Gravedigger → *Bone Picker*. The CHAR-01…06 prompts below already show those weapons in their classic forms (gold-barrelled nailgun, twin-barrel scattergun, teal repeater, floating purple orb, oversized hand cannon, bone-and-brass picker with shovel).

### CHAR-01 · The Heel
```text
Dark 18+ voxel-cube game character reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even studio lighting with a soft warm rim light from the left, dark neutral charcoal background, no text, no watermark. A stocky cube-built humanoid antihero standing in a confident relaxed pose, three-quarter front view, full body. Crimson red armoured cuboid torso with a small glowing gold chest emblem, dark charcoal cube limbs, pale bone-coloured cube head, two short golden horns on the top corners, two glowing amber cube eyes, a short crimson cape on the back. In his right hand a chunky blocky nailgun: steel-grey cube body, gold magazine and top rail, glowing yellow muzzle cube. Heroic but sleazy. 1:1.
```

### CHAR-02 · The Butcher
```text
Dark 18+ voxel-cube game character reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even studio lighting with a warm orange rim light, dark neutral charcoal background, no text, no watermark. A huge, wide, hunched cube-built butcher, three-quarter front view, full body. Blood-red leather apron over a dark brown cuboid torso, pale bone jaw plate with blocky teeth, small deep-set glowing orange cube eyes, short thick horns, massive blocky forearms and fists, short legs. He holds a heavy blocky scattergun of dark brown and steel cubes with two short barrels and a glowing orange muzzle. Dark red blood-cube stains on the apron. Aggressive forward-leaning stance. 1:1.
```

### CHAR-03 · The Knife
```text
Dark 18+ voxel-cube game character reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even studio lighting with a cool cyan rim light, dark neutral charcoal background, no text, no watermark. A lean, small, twitchy cube-built rogue in a low crouched ready stance, three-quarter front view, full body. Teal-blue cropped jacket over a dark charcoal body, a white blocky scarf trailing behind, pale cube head with two glowing cyan cube eyes, tiny white horns, light agile legs. He holds a compact teal-and-steel repeater gun with a small gold drum magazine and a glowing cyan muzzle cube. Sharp, quick silhouette, as if about to dash. 1:1.
```

### CHAR-04 · The Preacher
```text
Dark 18+ voxel-cube game character reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even studio lighting with a violet rim light and a touch of warm gold, dark neutral charcoal background, no text, no watermark. A cube-built cultist preacher in a tall violet cube hood and robe with tarnished gold trim, pale cube face half hidden in shadow, two glowing violet cube eyes, small gold horns, three-quarter front view, full body. One hand is raised, the other hovers beside a floating purple hex-cube orb with a brilliant white-hot core and three tiny orbiting cubes, casting violet light on the robe. Calm, smug, dangerous. 1:1.
```

### CHAR-05 · The Sack
```text
Dark 18+ voxel-cube game character reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even studio lighting with a warm amber rim light, dark neutral charcoal background, no text, no watermark. An enormous, wide, blocky cube-built tank of a character shaped like a walking brick wall, three-quarter front view, full body. Huge olive-brown and khaki armoured torso made of stacked cubes with iron rivets, tiny short legs, a small cube head sunk between massive shoulders, dull green glowing cube eyes, small brass horns. He holds a giant blocky hand cannon: oversized dark brown body, huge steel barrel, gold muzzle ring, glowing orange-red muzzle cube. Slow, immovable, slightly ridiculous. 1:1.
```

### CHAR-06 · The Gravedigger
```text
Dark 18+ voxel-cube game character reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even studio lighting with a faint green-gold rim light, dark neutral charcoal background, no text, no watermark. A wiry cube-built scavenger in a dark grey long coat with dull brass buttons, a small blocky backpack and a rolled sack, pale grey cube face with glowing acid-green cube eyes, short brass horns, three-quarter front view, full body. One hand holds a chunky nailgun, the other a small blocky shovel. A few tiny glowing gold cubes float around his belt like coins. Greedy, scruffy, quick. 1:1.
```

---

## 4. Enemies (all 1:1, dark neutral background, even lighting)

### ENE-01 · Pit Grunt
```text
Dark 18+ voxel-cube game creature reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even studio lighting with an ember rim light, dark neutral charcoal background, no text, no watermark. A squat, aggressive cube-built meat goblin, three-quarter front view, full body. Big raw-red cuboid body like a walking chunk of meat, darker maroon underside, a smaller lighter-red cube head set forward with two glowing yellow cube eyes and two small ivory blocky teeth sticking up from the lower jaw, two short cube arms with blocky fists, two stubby feet mid-run. Simple, nasty, slightly comical, readable at small size. 1:1.
```

### ENE-02 · Elite Pit Grunt (variants of one creature)
```text
Dark 18+ voxel-cube game creature reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even studio lighting, dark neutral charcoal background, no text, no watermark. One larger, meaner version of a squat cube-built red meat goblin, three-quarter front view, full body. It wears a small crown of three glowing golden cubes between its tiny horns and has a glowing golden square emblem on its chest; glowing orange cracks run along its arms; it leans forward menacingly. 1:1.
```

### ENE-03 · Bile Spitter
```text
Dark 18+ voxel-cube game creature reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even studio lighting with an acid-green glow lighting the ground below, dark neutral charcoal background, no text, no watermark. A floating cube-built acid blob monster, three-quarter front view. Round-ish body made from stacked lime-green cubes with a lighter yellow-green top, a wide glowing acid-yellow square maw on the front with a small dark opening in the middle, two pulsing green cube sacs on the sides, two small glowing yellow cube eyes above the maw, two dangling dark-green cube tendrils underneath. Hovers slightly above the ground, dripping glowing green cubes. 1:1.
```

### ENE-04 · Meat Brute
```text
Dark 18+ voxel-cube game creature reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even studio lighting with a strong orange glow from its chest core, dark neutral charcoal background, no text, no watermark. A towering cube-built brute golem of brown-red meat slabs and dark rusted iron cubes, three-quarter front view, full body. Massive shoulders, long thick arms ending in huge blocky fists, short legs, a small sunken head with two pale bone horns and two glowing orange cube eyes, a bright glowing orange cube core embedded in the chest, dark spine spikes on the back. Hunched forward, ready to charge, faint dust and embers around its feet. 1:1.
```

### ENE-05 · Hex Wisp
```text
Dark 18+ voxel-cube game creature reference, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, even lighting, dark neutral charcoal background, no text, no watermark. A floating cube-built spectral orb, three-quarter view. A violet glowing cube core with a brilliant white-hot inner cube visible through its centre, surrounded by four small orbiting glowing violet cubes at different heights, and two fading tail cubes below. Soft violet light spills underneath, small particles drift upward, no limbs. 1:1.
```

---

## 5. Bosses (4:5, dark arena hint in background, dramatic low angle)

### BOSS-01 · The Butcher — Warden of the Bone Yard
```text
Dark 18+ voxel-cube game boss concept art, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, ember glow with soft bloom, deep shadows, no text, no watermark. A colossal cube-built demon butcher, three times the height of a normal warrior, seen from a low heroic angle in a dark stone arena. Massive dark crimson cuboid torso, black iron armour plates on shoulders and belly, a bone-white apron of hanging cube slabs, giant shoulders with bone spikes, thick arms, one huge blocky fist and one gigantic cube cleaver with a dark handle and a wide ivory-gold blade with glowing orange edges. Cube head with a heavy pale bone jaw, four blocky teeth, two large glowing orange cube eyes, two tall curved bone horns made of stacked cubes, a pulsing orange cube core in the chest. A ring of glowing orange cube bullets radiates around him. Embers in the air, torchlit gate far behind. 4:5.
```

### BOSS-02 · The Glutton — The Maw That Ate Itself
```text
Dark 18+ voxel-cube game boss concept art, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, acid-green glow with soft bloom, sickly green fog, no text, no watermark. A gigantic bloated cube-built demon of gluttony in an acid-green stone arena, seen from a low heroic angle. Huge dark-green cuboid body with an enormous swollen pale-green belly sac covered in glowing yellow-green pustules, dark bronze armour plates, massive sagging arms, one holding a huge cleaver, a small sunken head with a wide bone jaw and glowing acid-green cube eyes, two short bronze horns. Spiral streams of glowing lime-green cube bullets coil around it, spores float upward. 4:5.
```

### BOSS-03 · The Crowned — The Last Block
```text
Dark 18+ voxel-cube game final boss concept art, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, magenta glow with soft bloom, obsidian violet shadows, no text, no watermark. The king of the cubes, a towering regal cube-built demon in an obsidian-violet cathedral arena, seen from a low heroic angle. Dark violet cuboid body, black obsidian armour plates, a ribcage of antique gold bars, a tall crown of five golden cubes with a glowing magenta gem, a heavy gold jaw plate with blocky teeth, two long curved bone horns, blazing magenta cube eyes, a magenta glowing chest core, a huge gold-and-obsidian cube cleaver with magenta glowing edges. A halo of magenta and violet cube bullets spirals around him, floating violet crystal shards drift upward. Regal, terrifying, final. 4:5.
```

---

## 6. Weapons (1:1, single item, flat near-black background `#0d090c`, isometric 3/4, soft top-left light, no frame)

### WPN-01 · Nailgun
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A compact blocky NAILGUN: steel-grey cube body, gold top rail and gold box magazine, short dark barrel, glowing yellow-orange muzzle cube. Subtle bloom only on the glowing muzzle. 1:1.
```

### WPN-02 · Scattergun
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A chunky blocky SCATTERGUN: dark brown wooden cube stock, steel-grey receiver, two short dark twin barrels side by side, small gold sight cube, glowing orange muzzle. Subtle bloom only on the glowing muzzle. 1:1.
```

### WPN-03 · Repeater
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A long chunky blocky REPEATER rifle: teal-blue cube body, dark steel barrel, round gold cube drum magazine on the side, small cyan glowing top sight, glowing cyan muzzle cube. Subtle bloom only on the glowing parts. 1:1.
```

### WPN-04 · Hand Cannon
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. An oversized chunky blocky HAND CANNON: heavy dark-brown cube body, thick steel barrel, big gold muzzle ring, glowing red-orange muzzle core, stubby grip. Subtle bloom only on the glowing muzzle. 1:1.
```

### WPN-05 · Hex Orb
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A HEX ORB: a floating purple glowing cube with a brilliant white-hot vertical core, surrounded by three tiny orbiting violet cubes at different heights, a faint violet glow beneath it. 1:1.
```

### Signature weapons — one unique weapon per Heel (1:1, single item, flat near-black background `#0d090c`)

### WPN-06 · Hell Nail (The Heel)
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. HELL NAIL: a compact, heavy pistol-nailgun built from crimson-red and gold cubes, steel-grey blocky barrel, gold top rail, a row of golden nail cubes loaded on the side, a glowing white-gold muzzle cube with a subtle halo. Looks like a showman's weapon. 1:1.
```

### WPN-07 · Meat Grinder (The Butcher)
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. MEAT GRINDER: a brutal wide scattergun built from blood-red, dark iron and bone-white cubes, six short barrels arranged in a blocky row, small saw-tooth cubes along the underside, a bone-white grip, glowing orange muzzle cubes. 1:1.
```

### WPN-08 · Barber's Whisk (The Knife)
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. BARBER'S WHISK: a slim, fast-looking teal and white cube machine-pistol, two parallel thin barrels like whisk blades, a white blocky scarf-like ribbon tied around the grip, glowing cyan muzzle cubes, tiny cyan speed spark cubes behind it. 1:1.
```

### WPN-09 · Sermon (The Preacher)
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. SERMON: a floating violet hex-cube with a brilliant white-hot core, surrounded by a golden cube halo ring and three tiny orbiting purple cubes, a faint golden rune cube floating above it, soft violet and gold glow. 1:1.
```

### WPN-10 · Dead Weight (The Sack)
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. DEAD WEIGHT: an absurdly oversized blocky hand cannon built from khaki, olive-brown and heavy iron cubes, a thick square barrel with a gold muzzle ring, short iron chain-link cubes hanging from the grip, a glowing red-orange muzzle core. 1:1.
```

### WPN-11 · Bone Picker (The Gravedigger)
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. BONE PICKER: a scavenger's nailgun built from dark grey and brass cubes with bone-white accents, a small blocky shovel blade mounted under the barrel like a bayonet, tiny glowing gold Ash cubes stuck to its side, a glowing acid-green muzzle cube. 1:1.
```

---

## 7. Armor (1:1, single item, flat near-black background `#0d090c`, isometric 3/4, soft top-left light)

### ARM-01 · Iron Plate
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A suit of IRON PLATE armour built from cubes: steel-grey blocky chest cuirass, layered shoulder cubes, a gold belt, a small glowing gold chest emblem, rivets and dents. 1:1.
```

### ARM-02 · Flayed Leather
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A FLAYED LEATHER vest built from cubes: tan-brown blocky torso armour, darker shoulder pads, stitched seams, small gold buckles, a slightly ragged hem. 1:1.
```

### ARM-03 · Hook Harness
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A HOOK HARNESS built from cubes: dark slate-grey blocky chest harness, two large steel meat-hook cubes rising from the shoulders, a glowing orange core cube in the middle of the chest, dark leather straps. 1:1.
```

### ARM-04 · Blood Rags
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. BLOOD RAGS: a ragged dark crimson robe-cube torso built from uneven cube layers, torn hanging strips, a pale bone-white emblem cube on the chest, dark red stains. 1:1.
```

---

## 8. Trinkets (1:1, single item, flat near-black background `#0d090c`, isometric 3/4, soft top-left light)

### TRK-01 · Brass Sigil
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A BRASS SIGIL: a square brass cube pedestal with a stepped gold rune block rising from its centre, dark recessed carvings on the front, small glow on the rune. 1:1.
```

### TRK-02 · Wolf Fang
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A WOLF FANG charm: a curved ivory fang built from stepped cubes pointing upward, a dark brown cube base with a small glowing red gem cube. 1:1.
```

### TRK-03 · Dead Man's Coin
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A DEAD MAN'S COIN: a chunky stack of three golden cubes with bevelled corners, a dark square slot carved in the top face, a faint gold glow around it. 1:1.
```

### TRK-04 · Pickled Heart
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A PICKLED HEART: a chunky red cube heart with two blocky lobes and a small white highlight, floating inside a murky green cube glass jar with a gold lid and a slightly wider base. 1:1.
```

### TRK-05 · Ash Feather
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. An ASH FEATHER: a diagonal stepped feather built from pale grey-blue cubes, lighter toward the tip, darker central shaft cubes, two small side barbs. 1:1.
```

### TRK-06 · Loaded Die
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A LOADED DIE: an ivory bone-coloured cube with dark recessed pips on three visible faces, slightly rounded edges, a tiny glowing red gem cube on top. 1:1.
```

---

## 9. Consumables (1:1, single item, flat near-black background `#0d090c`, isometric 3/4, soft top-left light)

### CON-01 · Blood Flask
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A BLOOD FLASK: a cube glass bottle with a dark steel-grey frame, filled with glowing crimson-red liquid, narrow neck, brown cork stopper, a tiny white shine cube on the glass, soft red bloom. 1:1.
```

### CON-02 · Hellfire Flask
```text
Voxel game item icon, one single object, chunky axis-aligned cubes only, crisp hard edges, clean digital 3D render, three-quarter isometric view, soft top-left lighting, flat near-black background (#0d090c), no ground shadow, no text, no frame, no watermark. A HELLFIRE FLASK: a cube glass bottle with a dark iron frame, filled with glowing orange-yellow liquid, a bright ember cube floating inside, small flame cubes flickering at the top, warm orange bloom. 1:1.
```

---

## 10. VFX & telegraphs

### VFX-01 · Enemy bullet set · 16:9
```text
Voxel game VFX reference on a pure black background, chunky cubes only, clean digital 3D render, strong bloom, no text, no watermark. A single horizontal row of seven separate glowing enemy bullets: each is a bright cube with a hot white centre, colours from left to right orange, ember yellow, acid green, cyan, violet, magenta and pale pink; sizes vary slightly, each hovers and tilts at a different angle, soft coloured glow spills underneath. Even spacing, nothing else in frame. 16:9.
```

### VFX-02 · Player shots · 16:9
```text
Voxel game VFX reference on a pure black background, chunky cubes only, clean digital 3D render, strong bloom, no text, no watermark. A horizontal row of five separate player projectiles flying to the right: each is an elongated glowing cube bolt with a short fading cube trail, colours from left to right golden yellow, orange, cyan, red-orange and violet; the last one is a bright white-gold critical bolt with tiny spark cubes. Even spacing. 16:9.
```

### VFX-03 · Blood, gore & splats · 16:9
```text
Voxel game VFX reference: a chunk of mauve stone cube floor viewed from high top-down 3/4 angle, covered with gore. Dozens of small dark-red and bright-red cubes and chunky gibs scatter and bounce across the tiles, flat square and rectangular blood splats in several dark reds stain the stone, a fresh burst of red cubes explodes outward in the centre, a few tiny embers drift by. Crisp cubes, clean digital 3D render, no text, no watermark. 16:9.
```

### VFX-04 · Spawn & charge telegraphs · 16:9
```text
Voxel game VFX reference on a dark mauve stone cube floor viewed from high top-down 3/4 angle, clean digital 3D render, no text, no watermark. Left: a pulsing red square outline made of thin glowing cubes marking an enemy spawn, with tiny embers rising from its centre. Right: a straight line of glowing orange diamond-shaped chevrons on the floor pointing to the right, growing brighter toward the end, marking a charging brute's path. Subtle bloom, nothing else in frame. 16:9.
```

### VFX-05 · Exit portal · 1:1
```text
Voxel game VFX reference on a dark stone cube floor viewed from high top-down 3/4 angle, chunky cubes only, clean digital 3D render, strong cyan bloom, no text, no watermark. An exit portal: a ring of ten glowing cyan-green cubes on the floor, four small dark cube pylons at the corners with glowing cube tips, and a central pillar of five stacked glowing cyan cubes of decreasing size slowly spinning upward, small cube sparks orbiting around it. 1:1.
```

### VFX-06 · Ember rain hazard · 16:9
```text
Voxel game VFX reference on a dark mauve stone cube floor viewed from high top-down 3/4 angle, clean digital 3D render, no text, no watermark. A pulsing orange square outline made of thin glowing cubes on the floor with a darker orange square inside, and a bright glowing ember cube falling from above toward its centre with a short fiery trail of small cubes. Embers scatter around the impact zone. 16:9.
```

---

## 11. Story vignettes (loading screens / store page)

### STORY-01 · The descent · 21:9
```text
Dark 18+ voxel-cube roguelike cinematic illustration, chunky cubes only, clean digital 3D render, ember glow with bloom, heavy atmospheric perspective, no text, no watermark. A cube-built warrior in crimson armour walks away from the viewer down a long corridor of stacked dark stone cubes toward a distant glowing orange gate. Torches on both walls, ember cubes floating, dark red blood-cube splats trailing behind him, his tiny heroic silhouette framed against the huge glowing doorway. 21:9.
```

### STORY-02 · Aftermath · 21:9
```text
Dark 18+ voxel-cube roguelike cinematic illustration, chunky cubes only, clean digital 3D render, ember glow with bloom, no text, no watermark. The aftermath of a battle in a cube-built hell arena, high top-down 3/4 view. Hundreds of flat dark-red blood squares and small red gib cubes cover the mauve stone floor; a lone crimson-armoured cube hero stands in the centre holding a glowing nailgun; three glowing gold Ash cubes and a red-pink medkit cube float nearby; a cyan portal ring glows at the far end. Torches flicker, embers drift. 21:9.
```

### STORY-03 · The hooded merchant · 16:9
```text
Dark 18+ voxel-cube roguelike cinematic illustration, chunky cubes only, clean digital 3D render, green-gold lighting, no text, no watermark. A hooded cube merchant behind a market stall made of dark wood cubes inside a hell cavern, glowing green lantern cubes hanging above, rows of cube weapons and trinkets displayed on shelves, piles of glowing gold Ash cubes on the counter, the merchant's face hidden in shadow with two small green cube eyes. Cosy but sinister, 16:9.
```

---

## 12. Spritesheets (only if you decide to replace procedural cubes with raster sprites)

One prompt = one spritesheet = one character/enemy. Transparent background, fixed grid, flat even lighting, no ground shadow.

### SHEET-01 · The Heel spritesheet · 1:1
```text
Game spritesheet on a fully transparent background, one single character in a 4x4 grid of equal square cells, no grid lines, no text, no watermark. Top-down 3/4 view at about 50 degrees, orthographic projection, flat even lighting with a soft key light from the top-left, no rim light, no ground shadow, dark 18+ voxel-cube style, chunky axis-aligned cubes only, clean digital 3D render. Character: a stocky cube-built antihero with crimson armoured torso, charcoal limbs, pale bone cube head, two short golden horns, glowing amber cube eyes, holding a chunky steel-and-gold nailgun with a glowing yellow muzzle. Poses row by row: (1) idle, (2) walk 1, (3) walk 2, (4) walk 3; (5) aim up, (6) aim right, (7) aim down, (8) aim left; (9) dash, (10) hit reaction, (11) fire recoil, (12) death 1; (13) death 2, (14) corpse, (15) empty cell, (16) empty cell. Same proportions, colours and cube construction in every cell, subject centred with a small margin. 1:1.
```

### SHEET-02 · Pit Grunt spritesheet · 1:1
```text
Game spritesheet on a fully transparent background, one single creature in a 4x4 grid of equal square cells, no grid lines, no text, no watermark. Top-down 3/4 view at about 50 degrees, orthographic projection, flat even lighting with a soft key light from the top-left, no rim light, no ground shadow, dark 18+ voxel-cube style, chunky axis-aligned cubes only, clean digital 3D render. Creature: a squat red cube-built meat goblin with glowing yellow cube eyes, two small ivory teeth, short blocky arms and stubby feet. Poses row by row: (1) idle, (2) walk 1, (3) walk 2, (4) walk 3; (5) lunge windup, (6) lunge, (7) bite, (8) hit reaction; (9) death 1, (10) death 2, (11) gore burst, (12) empty cell; (13-16) empty cells. Same proportions, colours and cube construction in every cell, subject centred with a small margin. 1:1.
```

---

## 13. Consistency workflow

1. Generate **KEY-01** first. If it looks right, keep it as the style reference for everything else (style reference / image prompt / img2img with low strength).
2. Generate in this order: arenas → characters → enemies → bosses → items → VFX. Approve one image per category before mass-producing.
3. Keep the **same seed** when your tool allows it, and never edit the style preamble.
4. For item icons, ask for "flat near-black background (#0d090c)" and crop to a square afterwards; do not ask for sheets.
5. Save approved images in `docs/reference/` named after the prompt ID (e.g., `WPN-01_nailgun.png`) and note the tool/seed in `docs/reference/README.md`.
6. Feed what you learn back into the game: dominant colours, emissive placement, silhouette accents. The cube models live in `src/game/models.ts`; palettes in `src/game/data/acts.ts`, `characters.ts` and `items.ts`; 2D icons in `src/ui/icons.ts`.
