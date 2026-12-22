const REPO = "https://raw.githubusercontent.com/qvshekld-droid/AHM/main/game";
const CHARACTER = "https://raw.githubusercontent.com/Silent-Galaxy/SilentWorld/main/public/models/explorer.glb";
const CARPET = "https://raw.githubusercontent.com/OtroMigala/the-living-book/main/assets-src/persian_malayer_carpet.glb";
const TABLE = "https://raw.githubusercontent.com/OtroMigala/the-living-book/main/assets-src/marquetry_table.glb";
const CANDLE = "https://raw.githubusercontent.com/OtroMigala/the-living-book/main/assets-src/candle_holder.glb";
const TEXTURE_BASE = "https://raw.githubusercontent.com/Silent-Galaxy/SilentWorld/main/public/textures/";
const TEXTURES = new Set([
  "red_brick_03_diff_1k.jpg",
  "red_brick_03_nor_gl_1k.jpg",
  "asphalt_02_diff_1k.jpg",
  "asphalt_02_nor_gl_1k.jpg",
  "concrete_pavement_diff_1k.jpg",
  "concrete_pavement_nor_gl_1k.jpg"
]);
function mime(path) {
  if (path.endsWith(".html")) return "text/html; charset=utf-8";
  if (path.endsWith(".css")) return "text/css; charset=utf-8";
  if (path.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (path.endsWith(".glb")) return "model/gltf-binary";
  if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
  if (path.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}
async function proxy(request, upstreamUrl, cacheTtl=86400) {
  const upstream = await fetch(upstreamUrl, {
    method: request.method === "HEAD" ? "HEAD" : "GET",
    headers: request.headers.has("range") ? { range: request.headers.get("range") } : {},
    cf: { cacheTtl, cacheEverything: true }
  });
  const headers = new Headers(upstream.headers);
  const p = new URL(upstreamUrl).pathname;
  headers.set("content-type", mime(p));
  headers.set("cache-control", "public, max-age=" + cacheTtl + ", immutable");
  headers.set("x-content-type-options", "nosniff");
  headers.set("access-control-allow-origin", "*");
  headers.delete("content-encoding");
  headers.delete("content-length");
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
}
export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }
    if (url.pathname === "/health") {
      return Response.json({ ok: true, game: "tehran-alleys", version: "3.2.2", assets: ["cc0-character", "cc-by-persian-carpet", "cc-by-marquetry-table", "cc-by-candle-holder", "pbr-textures"] }, {
        headers: { "cache-control": "no-store" }
      });
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return proxy(request, REPO + "/index.html?build=3.2.2", 30);
    }
    if (url.pathname === "/styles.css") return proxy(request, REPO + "/styles.css?build=3.2.2", 3600);
    if (url.pathname === "/src/main.js") return proxy(request, REPO + "/src/main.js?build=3.2.2", 60);
    if (url.pathname === "/CREDITS.md") return proxy(request, REPO + "/CREDITS.md");
    if (url.pathname === "/assets/explorer.glb") return proxy(request, CHARACTER, 604800);
    if (url.pathname === "/assets/persian-malayer-carpet.glb") return proxy(request, CARPET, 604800);
    if (url.pathname === "/assets/marquetry-table.glb") return proxy(request, TABLE, 604800);
    if (url.pathname === "/assets/candle-holder.glb") return proxy(request, CANDLE, 604800);
    if (url.pathname.startsWith("/assets/textures/")) {
      const file = decodeURIComponent(url.pathname.slice("/assets/textures/".length));
      if (!TEXTURES.has(file) || file.includes("/") || file.includes("..")) {
        return new Response("Asset not found", { status: 404 });
      }
      return proxy(request, TEXTURE_BASE + encodeURIComponent(file), 604800);
    }
    if (url.pathname.startsWith("/vendor/")) {
      const path = url.pathname.slice("/vendor/".length);
      if (!path || path.includes("..") || path.includes("\\") || path.startsWith("/")) {
        return new Response("Invalid vendor path", { status: 400 });
      }
      return proxy(request, "https://cdn.jsdelivr.net/npm/three@0.160.0/" + path, 604800);
    }
    return new Response("Not Found", { status: 404 });
  }
};