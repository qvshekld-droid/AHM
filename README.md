# AHM — Browser game project

The active game is **راز کوچه‌های تهران** (Secrets of Tehran's Alleys), served by the Cloudflare Worker `farar-az-mehdi`.

- Live Worker: https://farar-az-mehdi.x052422.workers.dev/
- Game source: [game/](./game/)
- Asset attributions and licenses: [game/CREDITS.md](./game/CREDITS.md)
- Game controls and architecture: [game/README.md](./game/README.md)

The game is modular: the Worker routes the HTML, CSS, ES modules, Three.js imports, and full GLB / PBR asset responses. Large binary files are streamed from their original licensed sources rather than base64-embedded into the Worker JavaScript.
