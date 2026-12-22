# راز کوچه‌های تهران

A browser-based, third-person 3D adventure prototype built on Three.js and served through Cloudflare Workers.

## Run
Open the deployed Worker URL. The Worker serves the game shell, local module files, Three.js modules, licensed 3D assets and PBR textures from same-origin routes.

## Controls
- Desktop: WASD / arrow keys to move, mouse drag to rotate the camera, E or F to interact, Shift to sprint.
- Mobile: left joystick to move, drag on the right side to look, E button to interact, Sprint button to run.
- Near the Pride: E to enter. While parked at low speed, E exits. W accelerates, S brakes/reverses, A/D steer.

## Chapter 1
Find the key on the Persian carpet, reach the silver sedan, enter it and drive through the old bazaar gate.

## Assets & licenses
See [CREDITS.md](./CREDITS.md). The CC0 character and CC BY 4.0 Persian carpet are proxied as full binary GLB models. PBR textures come from Poly Haven's CC0 collection as identified in the source project's README. The sedan mesh and Iranian environment layout are original project code.

## Architecture
- `index.html`: boot screen, menu, HUD and mobile controls.
- `styles.css`: responsive visual interface.
- `src/main.js`: Three.js scene, world layout, character, sedan, collision, driving, controls and audio.
- `../worker.js`: same-origin asset proxy and Cloudflare Worker router.

The Worker does not embed large binary data inside JavaScript; it streams complete model and texture responses from their licensed public source URLs.
