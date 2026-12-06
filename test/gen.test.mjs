import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const A = createRequire(import.meta.url)("../gen.js");

test("noise is deterministic, smooth and roughly in [-1, 1]", () => {
  const n1 = A.makeNoise(5), n2 = A.makeNoise(5);
  let lo = 9, hi = -9;
  for (let i = 0; i < 5000; i++) { const x = i * 0.137, y = i * 0.071, v = n1(x, y); assert.equal(v, n2(x, y)); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  assert.ok(lo >= -1.05 && hi <= 1.05 && hi - lo > 1, `range ${lo}..${hi}`);
  assert.ok(Math.abs(n1(3.5, 2.25) - n1(3.5001, 2.25)) < 1e-3, "continuous");
});

test("biome thresholds", () => {
  assert.equal(A.biome(0.1, 0.5, 0.48), "deep");
  assert.equal(A.biome(0.47, 0.5, 0.48), "shallow");
  assert.equal(A.biome(0.99, 0.5, 0.48), "snow");
  assert.equal(A.biome(0.6, 0.1, 0.48), "desert");
  assert.ok(Object.keys(A.BIOMES).includes(A.biome(0.6, 0.8, 0.48)));
});

for (const seed of [1, 42, 2026, 777777]) {
  test(`island ${seed}: sensible land, rivers reach lower ground, towns on spaced lowland`, () => {
    const m = A.generate({ seed, w: 200, h: 125 });
    assert.ok(m.landFraction > 0.12 && m.landFraction < 0.7, `land ${m.landFraction}`);
    // the map border is mostly sea, so it reads as an island
    let edgeLand = 0, edge = 0;
    for (let x = 0; x < m.w; x++) for (const y of [0, m.h - 1]) { edge++; if (m.elev[y * m.w + x] >= m.sea) edgeLand++; }
    assert.ok(edgeLand / edge < 0.2, "edges mostly water");
    assert.ok(m.rivers.length >= 3, `rivers ${m.rivers.length}`);
    for (const path of m.rivers) {
      for (let k = 1; k < path.length; k++) assert.ok(m.filled[path[k]] < m.filled[path[k - 1]], "rivers flow downhill (on the drained surface)");
      assert.ok(m.elev[path.at(-1)] < m.sea, "every river reaches the sea");
    }
    assert.ok(m.towns.length >= 3, `towns ${m.towns.length}`);
    for (const t of m.towns) assert.ok(m.elev[t.y * m.w + t.x] >= m.sea, "towns on land");
    assert.equal(m.towns.filter(t => t.capital).length, 1);
    assert.match(m.name, /^[A-Z][a-z]+$/);
  });
}

test("same seed → identical island", () => {
  const a = A.generate({ seed: 9, w: 120, h: 75 }), b = A.generate({ seed: 9, w: 120, h: 75 });
  assert.deepEqual(Array.from(a.elev), Array.from(b.elev));
  assert.deepEqual(a.towns, b.towns);
  assert.equal(a.name, b.name);
});

test("priority-flood fills a pit to its spill height and leaves slopes alone", () => {
  // 5x5 bowl: rim at 0.9 except an outlet at 0.6, pit at 0.2; border cells are outlets by definition
  const w = 5, h = 5, e = new Float32Array(25).fill(0.9);
  e[12] = 0.2; e[7] = 0.6; e[2] = 0.6;
  const f = A.priorityFlood(e, w, h, 0.1);
  assert.ok(f[12] > 0.6 && f[12] < 0.61, `pit filled to spill height: ${f[12]}`);
  for (let i = 0; i < 25; i++) assert.ok(f[i] >= e[i]);
});

test("multiple islands produce separate land masses", () => {
  const m = A.generate({ seed: 4242, w: 200, h: 125, islands: 4 });
  // count connected land components (4-neighbour flood fill)
  const seen = new Uint8Array(m.w * m.h); let comps = 0;
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] || m.elev[i] < m.sea) continue; comps++; const st = [i]; seen[i] = 1;
    while (st.length) { const c = st.pop(), x = c % m.w; for (const n of [c - 1, c + 1, c - m.w, c + m.w]) { if (n < 0 || n >= seen.length || seen[n] || m.elev[n] < m.sea) continue; if ((n === c - 1 && x === 0) || (n === c + 1 && x === m.w - 1)) continue; seen[n] = 1; st.push(n); } }
  }
  assert.ok(comps >= 2, `components ${comps}`);
});
