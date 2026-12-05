// Tests for the milk-run map pages and the index page.
// Run with: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOT_MAPS = new Set(['index.html', 'explorer.html']);
const MAPS = readdirSync(ROOT).filter((f) => f.endsWith('.html') && !NOT_MAPS.has(f)).sort();
const fileUrl = (f) => pathToFileURL(path.join(ROOT, f)).href;

// Truck capacities, deliveries per day and max stops offered by each page's controls.
const CAPS = [8, 14, 24];
const FREQS = [2, 4, 6, 8];
const MAX_STOPS = [3, 4, 5];

let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

// Opens a page with every non-local request blocked, so results never depend on the network
// (the pages only fetch Google Fonts and fall back to system fonts without them).
async function openPage(file) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route('**/*', (route) =>
    route.request().url().startsWith('file:') ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource')) errors.push(msg.text());
  });
  await page.goto(fileUrl(file));
  return { context, page, errors };
}

test('there are map pages to test', () => {
  assert.ok(MAPS.length > 0, 'no map pages found');
});

test('index.html links every map page, and only map pages that exist', () => {
  const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const linked = [...html.matchAll(/file:'([^']+\.html)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(linked, MAPS);
});

test('README lists every map page', () => {
  const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  for (const f of MAPS) assert.ok(readme.includes(f), `README.md does not mention ${f}`);
});

for (const file of MAPS) {
  test(`${file}: has a title and the sample-data notice`, () => {
    const html = readFileSync(path.join(ROOT, file), 'utf8');
    assert.match(html.slice(0, 8192), /<title>[^<]+<\/title>/, 'missing <title> in the first 8KB');
    assert.ok(html.includes('ข้อมูลสมมติเพื่อสาธิตเท่านั้น'), 'missing the sample-data notice');
  });

  test(`${file}: renders without errors`, async () => {
    const { context, page, errors } = await openPage(file);
    try {
      const info = await page.evaluate(() => ({
        suppliers: SUP.length,
        routes: st.P.routes.length,
        kpis: document.querySelectorAll('#kpis .kpi').length,
        routeButtons: document.querySelectorAll('#routes .route').length,
        mapPoints: document.querySelectorAll('#map g.pt circle').length,
        timetableRows: document.querySelectorAll('#tt tbody tr').length,
        freq: st.freq,
        pageWidth: document.documentElement.scrollWidth,
      }));
      assert.deepEqual(errors, [], 'page reported errors');
      assert.equal(info.kpis, 4, 'expected 4 KPI tiles');
      assert.equal(info.routeButtons, info.routes, 'route list does not match the plan');
      assert.equal(info.mapPoints, info.suppliers, 'every supplier should be drawn once on the map');
      assert.equal(info.timetableRows, info.freq, 'timetable should have one row per delivery cycle');
      assert.ok(info.pageWidth <= 1280, 'page scrolls horizontally on desktop');

      await page.setViewportSize({ width: 390, height: 800 });
      const phoneWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(phoneWidth <= 390, `page scrolls horizontally at phone width (${phoneWidth}px)`);
    } finally {
      await context.close();
    }
  });

  test(`${file}: route plans respect capacity, stop and time limits`, async () => {
    const { context, page } = await openPage(file);
    try {
      const problems = await page.evaluate(
        ({ caps, freqs, maxStops }) => {
          const out = [];
          for (const cap of caps)
            for (const freq of freqs)
              for (const maxs of maxStops) {
                const where = `cap=${cap} freq=${freq} maxStops=${maxs}`;
                const P = plan(cap, freq, maxs);
                const seen = P.routes.flatMap((r) => r.stops.map((s) => s.id));
                if (seen.length !== SUP.length || new Set(seen).size !== SUP.length)
                  out.push(`${where}: each supplier must appear in exactly one route`);
                for (const r of P.routes) {
                  if (r.direct) {
                    if (r.stops.length !== 1) out.push(`${where} ${r.id}: direct route with several stops`);
                    if (r.perCycle * cap + 1e-9 < r.load) out.push(`${where} ${r.id}: direct trucks too small for the load`);
                  } else {
                    if (r.load > cap + 1e-9) out.push(`${where} ${r.id}: load ${r.load} exceeds capacity ${cap}`);
                    if (r.stops.length > maxs) out.push(`${where} ${r.id}: ${r.stops.length} stops exceeds ${maxs}`);
                    if (r.stops.length > 1 && r.T > MAXT + 1e-9)
                      out.push(`${where} ${r.id}: cycle ${Math.round(r.T)} min exceeds ${MAXT}`);
                  }
                  if (!(r.km > 0) || !(r.T > 0)) out.push(`${where} ${r.id}: distance and time must be positive`);
                }
                if (P.kmDay > P.base + 1e-6)
                  out.push(`${where}: milk-run distance ${P.kmDay} is longer than direct delivery ${P.base}`);
              }
          return out;
        },
        { caps: CAPS, freqs: FREQS, maxStops: MAX_STOPS },
      );
      assert.deepEqual(problems, []);
    } finally {
      await context.close();
    }
  });

  test(`${file}: controls re-plan and route selection works`, async () => {
    const { context, page, errors } = await openPage(file);
    try {
      await page.click('#freq button[data-v="6"]');
      assert.equal(await page.locator('#tt tbody tr').count(), 6, 'timetable should follow the chosen frequency');

      await page.selectOption('#truck', '24');
      assert.equal(await page.evaluate(() => st.cap), 24);

      const first = page.locator('#routes .route').first();
      const id = await first.getAttribute('data-r');
      await first.click();
      assert.equal(await first.getAttribute('aria-pressed'), 'true');
      assert.ok((await page.locator('#tt h2').innerText()).includes(id), 'timetable should show the selected route');
      assert.deepEqual(errors, [], 'page reported errors while interacting');
    } finally {
      await context.close();
    }
  });
}

// What a map page shows for its default settings: the plant, the suppliers and the four KPI tiles.
const snapshot = () => ({
  plant: PLANT,
  suppliers: SUP,
  kpis: [...document.querySelectorAll('#kpis .kpi')].map((k) => k.innerText),
  routes: st.P.routes.map((r) => r.stops.map((s) => s.id).join('>')),
});

test('explorer.html is up to date with the map pages', () => {
  const html = readFileSync(path.join(ROOT, 'explorer.html'), 'utf8');
  const keys = [...html.matchAll(/"key":"([^"]+)"/g)].map((m) => m[1] + '.html').sort();
  assert.deepEqual(keys, MAPS, 'run "npm run build:explorer" after adding, removing or renaming a map page');
});

test('explorer.html shows every plant exactly as its own page does', async () => {
  const { context, page, errors } = await openPage('explorer.html');
  try {
    assert.equal(await page.locator('#plant option').count(), MAPS.length, 'picker should list every plant');
    for (const file of MAPS) {
      const key = file.replace(/\.html$/, '');
      await page.selectOption('#plant', key);
      await page.waitForFunction((k) => location.hash === '#' + k, key);
      const got = await page.evaluate(snapshot);

      const single = await openPage(file);
      const want = await single.page.evaluate(snapshot);
      await single.context.close();

      assert.deepEqual(got, want, `${key}: explorer differs from ${file}; run "npm run build:explorer"`);
      assert.equal(await page.locator('#single').getAttribute('href'), file);
      assert.equal(
        await page.locator('#map g.pt circle').count(),
        want.suppliers.length,
        `${key}: every supplier should be drawn once`,
      );
    }
    assert.deepEqual(errors, [], 'explorer reported errors while switching plants');
  } finally {
    await context.close();
  }
});

test('explorer.html opens the plant named in the link', async () => {
  const key = MAPS[MAPS.length - 1].replace(/\.html$/, '');
  const context = await browser.newContext();
  await context.route('**/*', (route) =>
    route.request().url().startsWith('file:') ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  try {
    await page.goto(fileUrl('explorer.html') + '#' + key);
    assert.equal(await page.locator('#plant').inputValue(), key);
    await page.setViewportSize({ width: 390, height: 800 });
    const phoneWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(phoneWidth <= 390, `explorer scrolls horizontally at phone width (${phoneWidth}px)`);
  } finally {
    await context.close();
  }
});

test('index.html renders a card per map and the filters work', async () => {
  const { context, page, errors } = await openPage('index.html');
  try {
    assert.equal(await page.locator('a.card').count(), MAPS.length);
    await page.click('#filters button[data-f="engine"]');
    const engine = await page.locator('a.card').count();
    await page.click('#filters button[data-f="vehicle"]');
    const vehicle = await page.locator('a.card').count();
    assert.ok(engine > 0 && vehicle > 0, 'both filters should show cards');
    assert.equal(engine + vehicle, MAPS.length, 'filters should split the maps without overlap');
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
