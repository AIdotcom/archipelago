/* archipelago · procedural island generator. Plain script: browser (window.Archipelago) and Node (module.exports). */
(function (root) {
  "use strict";

  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // 2D gradient noise on a hashed lattice (Perlin-style, quintic fade), range ≈ [-1, 1].
  function makeNoise(seed) {
    const r = rng(seed), perm = new Uint8Array(512), p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const gx = new Float32Array(256), gy = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
    return function (x, y) {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
      const g = (ix, iy, dx, dy) => { const h = perm[perm[(X + ix) & 255] + ((Y + iy) & 255)]; return gx[h] * dx + gy[h] * dy; };
      const u = fade(xf), v = fade(yf);
      const a = g(0, 0, xf, yf) + u * (g(1, 0, xf - 1, yf) - g(0, 0, xf, yf));
      const b = g(0, 1, xf, yf - 1) + u * (g(1, 1, xf - 1, yf - 1) - g(0, 1, xf, yf - 1));
      return (a + v * (b - a)) * 1.414;
    };
  }

  function fbm(noise, x, y, octaves, rough) {
    let s = 0, amp = 1, freq = 1, norm = 0;
    for (let o = 0; o < octaves; o++) { s += amp * noise(x * freq, y * freq); norm += amp; amp *= rough; freq *= 2; }
    return s / norm;
  }

  const BIOMES = {
    deep: "#0b3a5b", ocean: "#11537c", shallow: "#1f7a99", beach: "#e7d7a8", grass: "#7fb36a", forest: "#3f7d4e",
    jungle: "#2f6b3f", savanna: "#b8b06a", desert: "#d9c38a", scrub: "#9b9a72", rock: "#8d8a86", snow: "#f3f5f7", marsh: "#5f8f72", lake: "#3a86b8",
  };

  function biome(e, m, sea) {
    if (e < sea - 0.18) return "deep";
    if (e < sea - 0.06) return "ocean";
    if (e < sea) return "shallow";
    const h = (e - sea) / (1 - sea);
    if (h < 0.04) return m > 0.62 ? "marsh" : "beach";
    if (h > 0.72) return "snow";
    if (h > 0.55) return m > 0.45 ? "rock" : "scrub";
    if (m < 0.28) return h < 0.25 ? "desert" : "scrub";
    if (m < 0.45) return "savanna";
    if (m < 0.62) return "grass";
    return h < 0.3 && m > 0.72 ? "jungle" : "forest";
  }

  const SYL = { start: ["Ka", "Lo", "Ve", "Mar", "Tal", "Ori", "Sel", "Bra", "Nui", "Ha", "Ilo", "Te", "Rua", "Sa", "Mo", "Que", "Del", "Fen", "Ash", "Cor"],
    mid: ["ra", "li", "no", "ve", "ta", "ri", "lo", "ma", "en", "sa", "ki", "u", "ae", "on"],
    end: ["a", "is", "or", "en", "ua", "ia", "ar", "os", "el", "ane", "ith", "o", "um", "ea"] };
  function name(r, syl = 1 + ((r() * 2) | 0)) {
    let s = SYL.start[(r() * SYL.start.length) | 0];
    for (let i = 1; i < syl; i++) s += SYL.mid[(r() * SYL.mid.length) | 0];
    return s + SYL.end[(r() * SYL.end.length) | 0];
  }

  // Priority-flood (Barnes et al. 2014): raise every closed basin to its spill height (+ε) so water can always
  // drain to the sea. Cells below sea level, and the map border, are the outlets.
  function priorityFlood(elev, w, h, sea, eps = 1e-5) {
    const N = w * h, filled = Float32Array.from(elev), done = new Uint8Array(N);
    const heap = [], push = (p, i) => { heap.push([p, i]); let c = heap.length - 1; while (c > 0) { const q = (c - 1) >> 1; if (heap[q][0] <= heap[c][0]) break; [heap[q], heap[c]] = [heap[c], heap[q]]; c = q; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    for (let i = 0; i < N; i++) { const x = i % w, y = (i / w) | 0; if (elev[i] < sea || x === 0 || y === 0 || x === w - 1 || y === h - 1) { done[i] = 1; push(elev[i], i); } }
    while (heap.length) {
      const [, c] = pop(), x = c % w, y = (c / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const n = yy * w + xx; if (done[n]) continue;
        done[n] = 1; filled[n] = Math.max(elev[n], filled[c] + eps); push(filled[n], n);
      }
    }
    return filled;
  }

  function generate({ seed = 1, w = 360, h = 225, sea = 0.48, rough = 0.5, islands = 1 } = {}) {
    const r = rng(seed), nE = makeNoise(seed), nM = makeNoise(seed ^ 0x9e3779b9), N = w * h;
    const elev = new Float32Array(N), moist = new Float32Array(N);
    // Island centres: one main mass plus optional satellites.
    const main = 1 / (1 + 0.22 * (islands - 1));
    const centres = [{ x: 0.5 + (r() - 0.5) * 0.1, y: 0.5 + (r() - 0.5) * 0.1, s: main }];
    for (let i = 1, tries = 0; i < islands && tries < 500; tries++) {
      const c = { x: 0.12 + r() * 0.76, y: 0.14 + r() * 0.72, s: 0.25 + r() * 0.2 };
      if (centres.every(o => Math.hypot((c.x - o.x) * (w / h), c.y - o.y) > 0.55 * (o.s + c.s))) { centres.push(c); i++; }
    }
    const asp = w / h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const nx = x / w, ny = y / h, i = y * w + x;
      let mask = 0;
      for (const c of centres) {
        const dx = (nx - c.x) * asp, dy = ny - c.y, d = Math.sqrt(dx * dx + dy * dy) / (0.62 * c.s);
        mask = Math.max(mask, 1 - d * d);
      }
      const n = fbm(nE, nx * 4 * asp, ny * 4, 6, rough) * 0.5 + 0.5;
      elev[i] = Math.max(0, Math.min(1, n * 0.55 + mask * 0.65 - 0.12));
      moist[i] = Math.max(0, Math.min(1, fbm(nM, nx * 2.5 * asp, ny * 2.5, 4, 0.5) * 0.6 + 0.5));
    }
    const land = i => elev[i] >= sea;
    const filled = priorityFlood(elev, w, h, sea);
    // Rivers: start at random highland springs, follow steepest descent until the sea (or a pit, where the river ends in a lake).
    const rivers = [], flow = new Uint16Array(N);
    const springs = [];
    for (let t = 0; t < 4000 && springs.length < 18; t++) {
      const i = (r() * N) | 0; if (elev[i] > sea + (1 - sea) * 0.35 && moist[i] > 0.4) springs.push(i);
    }
    for (const s of springs) {
      const path = [s]; let i = s;
      for (let k = 0; k < 2000; k++) {
        const x = i % w, y = (i / w) | 0; let best = i;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = yy * w + xx; if (filled[j] < filled[best]) best = j;
        }
        if (best === i) break;
        i = best; path.push(i); flow[i]++;
        if (!land(i)) break;
      }
      if (path.length > 12) { rivers.push(path); for (const p of path) moist[p] = Math.min(1, moist[p] + 0.05); }
    }
    // Towns: habitable lowland, preferring coast and river mouths, spaced apart.
    const cands = [];
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x; if (!land(i)) continue;
      const hgt = (elev[i] - sea) / (1 - sea); if (hgt > 0.45) continue;
      let coast = 0; for (const d of [-1, 1, -w, w]) if (!land(i + d)) coast = 1;
      const score = coast * 2 + (flow[i] > 0 ? 1.5 : 0) + (1 - hgt) + r() * 0.8;
      cands.push([score, x, y]);
    }
    cands.sort((a, b) => b[0] - a[0]);
    const towns = [], minD = Math.min(w, h) * 0.16;
    for (const [, x, y] of cands) {
      if (towns.length >= 7) break;
      if (towns.every(t => Math.hypot(t.x - x, t.y - y) > minD)) towns.push({ x, y, name: name(r), capital: towns.length === 0 });
    }
    const biomes = new Array(N), lake = new Uint8Array(N);
    let landCount = 0;
    for (let i = 0; i < N; i++) {
      biomes[i] = biome(elev[i], moist[i], sea); if (land(i)) landCount++;
      if (land(i) && filled[i] - elev[i] > 0.006) { lake[i] = 1; biomes[i] = "lake"; }
    }
    return { seed, w, h, sea, elev, filled, moist, biomes, lake, rivers, towns, name: name(r, 2), landFraction: landCount / N };
  }

  const api = { rng, makeNoise, fbm, biome, generate, name, priorityFlood, BIOMES };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Archipelago = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
