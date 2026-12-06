# archipelago 🏝️

**A procedural island generator.** Every seed gives you a new island with relief shading, rivers that drain to the sea, lakes, biomes, and towns with invented names.

▶ **Live: [huggingface.co/spaces/BetaZeta/archipelago](https://huggingface.co/spaces/BetaZeta/archipelago)**

| One island | Four islands |
|---|---|
| ![](docs/screenshot.png) | ![](docs/archipelago.png) |

## Features

- **New island** in about 0.3 s. **Copy link** shares the exact island (`#seed-sea-ruggedness-islands`).
- Sliders for **sea level**, **ruggedness** and **number of islands**.
- Hover the map to read the terrain and elevation in metres. **Save PNG** downloads the chart.
- No dependencies, no build step: `index.html` plus `gen.js` (about 200 lines).

## How it works

1. **Terrain**: fractal gradient noise (6 octaves of Perlin-style noise with a quintic fade), plus a radial falloff per island so the map edges sink into the sea.
2. **Moisture**: a second, independent noise field. Elevation × moisture gives **13 biomes**, from mangrove-like marsh to snow caps.
3. **Hydrology**: the [priority-flood](https://arxiv.org/abs/1511.04463) algorithm (Barnes et al.) raises every closed basin to its spill height. Rivers then follow steepest descent on the drained surface, so **every river reaches the sea**. The basins that got filled become **lakes**.
4. **Settlements**: lowland cells are scored by being on the coast, next to a river and low-lying. Towns are picked greedily with a minimum spacing, and the best spot becomes the capital (■).
5. **Names**: a syllable generator (`Ka·ra·is`, `Nui·ki·um`…). Same seed, same names.
6. **Rendering**: hillshading lit from the north-west, depth tint plus a surf line on the sea, and smooth upscaling. Rivers widen downstream. Finally a compass rose and a scale bar.

## Run locally

```bash
python3 -m http.server 8000      # open http://localhost:8000
npm test                         # 9 tests: noise, biomes, hydrology, towns, multi-island, determinism
```

## Ideas

- [ ] Roads between towns (A* weighted by slope)
- [ ] Old parchment map theme
- [ ] Export as a game-ready heightmap (16-bit PNG)

MIT licensed.
