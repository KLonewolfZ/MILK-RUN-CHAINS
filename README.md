# Milk-Run Routing Maps (sample data)

Interactive milk-run routing maps for automotive plants in Thailand. Each page is a single self-contained HTML file: open it in a browser.

**All supplier names, parts, volumes and coordinates are illustrative sample data. They are not any manufacturer's real supplier network, and plant locations are approximate.**

Routes are planned with the Clarke–Wright savings heuristic under truck capacity, max stops per route and a 5-hour cycle limit. Lines on the map are straight segments between stops, not road paths.

## Plant explorer

`explorer.html` shows every plant on one page with a plant picker. A link can open a given plant directly, for example `explorer.html#honda-ayutthaya`.

The explorer is generated from the single map pages, so both always show the same plans. After adding, removing or changing a map page, regenerate it:

```bash
npm run build:explorer
```

The tests fail if the explorer is out of date with the map pages.

## Map pages

| Plant | File |
|---|---|
| Toyota Ban Pho | toyota-ban-pho.html |
| Toyota Gateway | toyota-gateway.html |
| Toyota Samrong | toyota-samrong.html |
| Toyota engine (Amata City) | toyota-engine-amata.html |
| AutoAlliance (AAT) Rayong | autoalliance-rayong.html |
| Ford FTM Rayong | ford-ftm-rayong.html |
| Honda Prachinburi | honda-prachinburi.html |
| Honda Ayutthaya | honda-ayutthaya.html |
| Honda Lat Krabang (motorcycle) | honda-lat-krabang-motorcycle.html |
| Honda engine (Ayutthaya) | honda-engine-ayutthaya.html |
| Isuzu Samrong | isuzu-samrong.html |
| Isuzu Gateway | isuzu-gateway.html |
| Isuzu engine (Gateway) | isuzu-engine-gateway.html |
| Mitsubishi Laem Chabang | mitsubishi-laem-chabang.html |
| Mitsubishi engine (Laem Chabang) | mitsubishi-engine-laem-chabang.html |
| Nissan Bang Sao Thong | nissan-bang-sao-thong.html |
| Nissan engine (Bang Sao Thong) | nissan-engine-bang-sao-thong.html |
| Mazda Powertrain (Amata City) | mazda-powertrain-amata.html |
| Suzuki Rayong | suzuki-rayong.html |
| MG Rayong | mg-rayong.html |
| Hino Bang Pakong | hino-bang-pakong.html |

## Tests

The pages are tested with Node's built-in test runner and Playwright (headless Chromium). The tests check that every page renders without errors and without sideways scrolling on a phone, that route plans respect truck capacity, stop and cycle-time limits for every control setting, that the controls work, and that `index.html` and this README list every map.

```bash
npm ci
npx playwright install chromium
npm test
```

GitHub Actions runs the same tests on every push to `main` and on every pull request (`.github/workflows/test.yml`).
