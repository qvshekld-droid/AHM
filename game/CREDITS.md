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


## Added higher-detail game assets (5.2.0)
- **Cyborg — rigged GLB, walk/run variant**, Grab3D. First-choice character source at `/assets/character-cyborg.glb`; page lists a separate 14 MB rigged GLB, CC0 1.0. https://grab3d.com/models/characters/cyborg/
- **Run - Sam 3D Person, Animated**, Innerscene. Fallback character source at `/assets/character-sam.glb`; 20 MB GLB, one looping run animation, CC0. https://www.innerscene.com/tools/library/3d-parts/run-sam-3d-person-animated-fa008c06
- **Castle with keep**, Innerscene. First-choice environment source at `/assets/castle-with-keep.glb`; 17.1 MB GLB with textured material geometry, CC0. https://www.innerscene.com/tools/library/3d-parts/castle-with-keep-1a75a9e1
- **Spectral GT RS**, JaronKBragg7337. Detailed sports-car GLB at `/assets/spectral-gt-rs.glb`; source repository declares CC0 1.0. The GLB header/length were checked (4,688,844 bytes); its embedded glTF JSON declares 258 meshes and four animation clips. https://github.com/JaronKBragg7337/spectral-gt-rs
- The original Iranian procedural cars remain as local fallbacks if remote assets are unavailable.


## Confirmed runtime castle source (5.2.1)
- **Castle Keep v2 LOD0**, Tevy. Runtime URL: `/assets/tevy-castle-keep.glb`; public source: `https://tevy.dev/models/castle-keep/v2/lod0.glb`.
- Published GLB size 3.6 MB, 31,902 triangles, three LODs, CC0 1.0; the Worker serves the LOD0 GLB with immutable caching. https://tevy.dev/models/castle-keep
- The Innerscene castle and character URLs returned HTTP 403 in live Worker tests, so they are no longer selected as primary candidates.
