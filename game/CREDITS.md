# Asset credits and licenses

## Palace and royal garden
- **Imperial China Palace and Garden — Starter Scene**, asset ID `36222`.
- Complete GLB scene, not a screenshot or sprite.
- Runtime URL: `/assets/imperial-palace.glb`.
- Source host: https://cdn.3dassets.dev/assets/36222/v1/model.glb
- Project metadata identifies this source asset as CC0 1.0.

## Character
- **Gorgehold Scout** GLB, asset ID `32901`.
- Runtime URL: `/assets/character-scout.glb`.
- Source host: https://cdn.3dassets.dev/assets/32901/v1/model.glb
- Project metadata identifies this source asset as CC0 1.0.

## Iranian vehicles — original procedural meshes
The four vehicles are built directly in the game's Three.js source. They are not downloaded generic sedan meshes:
- Saipa Pride 131 — 3.90 m compact body, 1.68 m wide.
- Peugeot 405 GLX — 4.40 m sedan body, 1.78 m wide.
- Paykan Classic — 4.15 m classic sedan body, 1.72 m wide.
- Nissan Zamyad Blue — 4.65 m pickup body, 1.92 m wide.
- The visible vehicle geometry, cabin, glass, doors, bumpers, plates, wheels and lighting are original project code.
- Vehicle names and nominal dimensions were cross-checked against the public preset reference in [Silent-Galaxy/SilentWorld](https://github.com/Silent-Galaxy/SilentWorld/blob/main/src/model/entities/vehicle/IranianCarPresets.ts). No source code or model geometry from that repository is copied.

## Audio
- Engine layers, intake, road noise, tire skid, brake, gear shift, collision, horn, wind, water and bird ambience are generated locally through the Web Audio API.
- No remote audio files are downloaded during gameplay.

The palace scene, vehicle implementation, garden dressing, lighting, controls, driving model, mission logic and synthesized audio are maintained as part of this project.
