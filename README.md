# pach-minecraft

A lightweight, single-player voxel sandbox built with plain JavaScript modules and Three.js. The game runs entirely in the browser; it has no server requirement. Terrain and chunk meshes are generated in a Web Worker, and world edits are stored locally in IndexedDB.

## Run locally

1. Install Node.js 20 or newer.
2. Clone your repository and open its folder in a terminal.
3. Run `npm install`.
4. Run `npm run dev`, then open the local URL printed by Vite.

Use the production build locally with `npm run build` and `npm run preview`.

## Deploy to Cloudflare Pages

1. Push the repository to GitHub.
2. In the Cloudflare Dashboard, go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Choose the repository. Set the build command to `npm run build` and the output directory to `dist`.
4. Save and deploy. Vite builds relative asset paths, so the static output works without a server or Worker.

## Controls

- **W/A/S/D:** move; **mouse:** look
- **Space:** jump; **Shift:** sprint
- **Left click:** break; **right click:** place
- **1–9** or **mouse wheel:** select a hotbar block
- **Esc:** pause/open the menu
- **Touch devices:** use the left joystick to move, drag the right side to look, and tap the on-screen buttons to jump, sprint, break, place, or open the menu. Tap a hotbar slot to select a block.

The start menu accepts a world seed. Changes are automatically saved to browser storage; **Save world** also saves immediately. Saves are local to the browser and are not shared across devices.

## Performance and settings

Chunk faces hidden by neighboring blocks are omitted. Each chunk uses merged solid and water geometry, an original procedural pixel-art texture atlas, basic vertex ambient occlusion, and worker-based generation. Lightweight GLSL clouds, stars, sun/moon discs, and water ripple/reflection cues are toggleable. Choose a day/night cycle or lock the world to permanent day/night; render distance, resolution scale, and shadows are also configurable. For older integrated graphics, use a 2–3 chunk render distance, 50–70% resolution, and keep shadows off.

The world is procedurally generated on demand. Terrain uses a small custom seeded gradient-Perlin/fBm implementation, and edits are stored as block overrides rather than a copy of the full terrain. The supplied daytime sky, moon, and sun images are used by the sky shader; the night sky uses sharp procedural stars and moving clouds. Block textures remain original procedural art; official Minecraft textures are not included.

## Project layout

- `src/main.js`: renderer, input, HUD loop, day/night sky
- `src/world.js`: chunk lifecycle and IndexedDB edits
- `src/chunk.js`, `src/noise.js`: seeded terrain and block definitions
- `src/mesher.worker.js`: chunk generation and visible-face mesh buffers
- `src/player.js`: first-person movement and voxel collision
- `src/textures.js`, `src/shaders/`: procedural atlas and animated water
- `public/assets/`: supplied sky, moon, and sun images
- `public/_headers`: static response headers for Pages

No Worker is needed. A server-backed save or multiplayer service is intentionally not included: the game remains fully playable on static hosting.
