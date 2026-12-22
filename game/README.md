# فرار از مهدی — بازی سه‌بعدی

A browser-based third-person palace escape game, served by the Cloudflare Worker.

## Run
Open the deployed Worker URL. The Worker serves the HTML, CSS and Three.js game module directly, while caching the two large binary GLB models at the edge.

## Gameplay
- Explore the palace grounds and collect the key.
- Choose one of four original procedural Iranian vehicles: Pride 131, Peugeot 405 GLX, Paykan Classic, or Nissan Zamyad pickup.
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

## Loading and cache behavior
- Palace and character GLB requests are shared through a per-page promise cache to prevent duplicate downloads.
- The Worker requests immutable upstream assets using Cloudflare edge caching.
- Binary asset responses carry long-lived browser cache headers.
- Iranian vehicles are generated locally and do not require three extra car downloads.

## Sources and licenses
See [CREDITS.md](./CREDITS.md) for asset attribution and vehicle reference dimensions.
