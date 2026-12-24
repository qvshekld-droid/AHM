# فرار از مهدی — بازی سه‌بعدی

A browser-based third-person palace escape game, served by the Cloudflare Worker.

## Run
Open the deployed Worker URL. The Worker serves the HTML, CSS and Three.js game module directly, while caching the two large binary GLB models at the edge.

## Gameplay
- Explore the palace grounds and collect the key.
- Choose from three original procedural Iranian vehicles (Pride 131, Peugeot 405 GLX, Nissan Zamyad), plus the detailed Spectral GT RS GLB. Paykan Classic remains as a local fallback if the sports-car asset cannot load.
- Enter the car, drive through the north avenue and reach the exit gate.

## Desktop controls
- WASD: move on foot; accelerate and steer while driving.
- Mouse movement: rotate the camera (Pointer Lock starts after the initial click).
- Shift: sprint on foot.
- E or F: interact, enter or exit the car.
- Space: handbrake.
- H: horn.
- Escape: release Pointer Lock.

There is no keyboard guide overlay in the HUD.

## Audio
Engine RPM, throttle, intake, road noise, brakes, gear changes, tire skid, impacts, horn, footsteps, fountain water, wind and distant birds are synthesized locally with the Web Audio API. Audio starts after the first user interaction to comply with browser autoplay restrictions.

## High-detail assets and collision
- The first-choice character is the rigged Grab3D Cyborg GLB, with the animated Innerscene Sam model and the original character as fallbacks.
- The first-choice environment is the Tevy Castle Keep v2 LOD0 GLB (CC0), followed by the original Imperial Palace GLB fallback. The Innerscene castle URL was tested and returned HTTP 403, so it is not selected.
- The Spectral GT RS is loaded as a real GLB model, with the original procedural Iranian cars retained as fallbacks.
- On-foot movement resolves penetration against the palace triangle-mesh Octree rather than simply freezing when the spawn or player capsule overlaps a wall. Vehicle movement also attempts mesh depenetration before blocking.

## Loading and cache behavior
- Palace and character GLB requests are shared through a per-page promise cache to prevent duplicate downloads.
- The Worker requests immutable upstream assets using Cloudflare edge caching.
- Binary asset responses carry long-lived browser cache headers.
- Iranian vehicles are generated locally and do not require three extra car downloads.

## Sources and licenses
See [CREDITS.md](./CREDITS.md) for asset attribution and vehicle reference dimensions.
