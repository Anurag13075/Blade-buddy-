# BLADE BUDDY — CrazyGames Submission Package Guide

## 1. Files Ready in `submission/`
- **`blade-buddy-crazygames.zip`** — Upload this `.zip` directly on the **CrazyGames Developer Portal** (`index.html` and `assets/` sit directly at the root of the archive).
- **`cover-landscape-16x9.jpg`** — 16:9 Landscape Cover Thumbnail (`1920x1080`).
- **`cover-portrait-3x4.jpg`** — 3:4 Portrait Cover Image (`900x1200`).
- **`icon-square-512.jpg`** — 1:1 Square Icon (`512x512`).
- **`screenshot-keyart-16x9.jpg`** — Extra promotional keyart (`1280x720`).

---

## 2. Suggested Storefront Details (Copy-Paste)
- **Game Title**: `BLADE BUDDY`
- **Primary Genre / Category**: Action / Adventure / Arcade / Roguelite
- **Short Description (1 sentence)**:
  > Hurl spinning blades, smash TNT barrels, eat royal feasts, storm an open 3D castle, and defeat fiery dragons in this bright toy-brick action roguelite!
- **Full Description**:
  > Step into Boomtown Plaza and battle across vibrant 3D toy-brick realms! Collect coins and gems from goofy slime monsters, armored Castle Knights, and elusive Loot Pinatas. Pick 1-of-3 randomized perks on every level-up, craft stronger blades and elemental enchantments in the Forge, unlock 6 playable heroes and 4 sidekick pets in the Wardrobe, grab food buffs from the Royal Bakery, and spin the Lucky Wheel for jackpot prizes.
  >
  > Walk right through the open Castle Gate anytime to explore the Royal Banquet Hall, smash Treasure Vault chests, dodge lava-spike traps, and face multi-phase 3D Dragon Bosses across **Meadow Mayhem**, **Sugar Canyon**, and **Lava Lagoon**!
- **Controls (Desktop)**:
  - `W A S D` / Arrow Keys / Hold Left-Click: Move hero
  - `Right-Click Drag`: Rotate camera (optional)
  - `Space`: Blade Dash (slices foes & triggers TNT)
  - `Q`: Blade Cyclone Spin (360° slash & clears fireballs)
  - `E`: Super Nova Throw
  - `H`: Eat Food from Lunchbox
  - `P` / `B` / `F` / `L`: Perks / Wardrobe / Forge / Lucky Wheel
  - `Tab`: Pause / Settings
- **Controls (Mobile / Touch)**:
  - Drag left side / Virtual Joystick: Move hero
  - Tap circular right-side skill buttons: Cyclone, Super, Dash & Food
  - Tap floating pop-up prompt near Plaza stalls to open shops

---

## 3. SDK & Launch Notes
- **SDK Version**: CrazyGames HTML5 SDK v3 (`loadingStart`, `loadingStop`, `gameplayStart`, `gameplayStop`, `happytime`, `settings.muteAudio`, `data.getItem/setItem`, `user.systemInfo.device.type`).
- **Basic Launch Ready**: Ads are intentionally disabled (`requestAdHook` helper pre-built in `src/sdk/crazyGames.ts` for Full Launch monetization).
