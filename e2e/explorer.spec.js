import { doorJson, totalOf } from '../src/lib/api.js';
import { numbersOf, regions } from '../src/lib/data.js';
import { mostFelt, quakes, quakesNear } from '../src/lib/earthquakes.js';
import { formatNumber } from '../src/lib/format.js';
import { intlLocale } from '../src/lib/i18n.js';
import { checkSelect, choose, expect, PHONE, test } from './fixtures.js';

const dayOf = ({ time }, locale) =>
  new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeZone: 'Asia/Jakarta' }).format(time);

// Before the scripts start, a choice does nothing.
async function open(page, path) {
  await page.goto(path);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

test('the list ranks the regions, and a search finds one', async ({ page }) => {
  await open(page, '/');

  const rows = page.locator('.region-list > li');

  await expect(rows).toHaveCount(514);
  await expect(rows.first()).toContainText('Kota Palu');
  await expect(rows.first()).toContainText(formatNumber(totalOf('72.71').victims, 'id'));
  await page.getByRole('searchbox').fill('cianjur');
  await expect(rows).toHaveCount(1);
  await rows.getByRole('button').click();
  await expect(page).toHaveURL(/daerah=32\.03/);
  await page.getByRole('link', { name: 'Rincian Kab. Cianjur' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bencana di Kab. Cianjur');
  await expect(page.getByRole('link', { name: 'Gempa Cianjur' })).toBeVisible();
  await page.getByRole('link', { name: 'EN', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Disasters in Kab. Cianjur');
});

test('a year, a measure and a level are in the address', async ({ page }) => {
  await open(page, '/');
  await choose(page.getByLabel('Tahun'), '2021');
  await page.getByRole('button', { name: 'Rumah rusak' }).click();
  await page.getByRole('button', { name: 'Provinsi', exact: true }).click();
  await expect(page).toHaveURL('/?tahun=2021&lihat=homes&tingkat=provinsi');
  await expect(page.locator('.map-legend')).toContainText('Rumah rusak berat dan sedang, 2021');
  await expect(page.locator('.region-list > li')).toHaveCount(38);
  await expect(page.locator('.region-list > li').first()).toContainText('Nusa Tenggara Timur');
});

test('a link opens the same view, and loads the borders once', async ({ page }) => {
  const borders = [];

  page.on('response', (response) => /provinces.*json/.test(response.url()) && borders.push(response.status()));
  await open(page, '/en/?tahun=2018&tingkat=provinsi&daerah=52');
  await expect(page.locator('.map-legend')).toContainText('People dead and missing, 2018');
  await expect(page.locator('.is-selected')).toContainText(formatNumber(numbersOf('52', 2018).victims, 'en'));
  await page.waitForLoadState('networkidle');
  expect(borders).toEqual([200]);
});

test('a corrected number says so, in the list and on the page', async ({ page }) => {
  await open(page, '/?tahun=2016&daerah=33.06');
  await expect(page.locator('.is-selected')).toContainText('dikoreksi: 2016');
  await expect(page.locator('.is-selected .food-price')).toHaveText('50');
  await choose(page.getByLabel('Tahun'), '2015');
  await expect(page.locator('.is-selected')).not.toContainText('dikoreksi');

  await open(page, '/daerah/kab-purworejo/');
  await expect(page.locator('.notice')).toContainText('Meninggal dan hilang: BNPB 110, kami 50.');
  await expect(page.locator('.lede')).toContainText('dengan koreksi kami');
  await expect(page.locator('.figures')).toContainText('(2016)');
  await expect(page.getByRole('row', { name: /^2016/ })).toContainText('50');

  await open(page, '/en/daerah/kota-semarang/');
  await expect(page.locator('.figures')).toContainText('Most: 6 (2017, 2022)');
});

test('2024 has victims, but no homes to compare', async ({ page }) => {
  await open(page, '/?tahun=2024&daerah=13.01');
  await expect(page.locator('.is-selected .food-price')).toHaveText('30');
  await expect(page.locator('.is-selected dl > div', { hasText: 'Rumah rusak' })).toContainText('–');
  await page.getByRole('button', { name: 'Rumah rusak' }).click();
  await expect(page.getByLabel('Tahun')).toHaveText('Semua');
  await page.getByLabel('Tahun').click();
  await expect(page.getByRole('option')).toHaveText([
    'Semua',
    ...Array.from({ length: 11 }, (_, index) => String(2023 - index)),
  ]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(page.locator('.map-legend')).toContainText('2013–2023');

  await open(page, '/?tahun=2024&lihat=homes');
  await expect(page.locator('.map-legend')).toContainText('2013–2023');

  await open(page, '/daerah/kab-sukabumi/');
  await expect(page.locator('.notice', { hasText: 'meragukan' })).toContainText('10.354');
  await expect(page.getByRole('row', { name: /^2024/ })).toContainText('1.768 total, termasuk rusak ringan');
});

test('all years keep their victims next to the homes, and a doubtful number says so', async ({ page }) => {
  const fact = (label) => page.locator('.is-selected dl > div', { hasText: label });

  await open(page, '/?daerah=13.01');
  await expect(fact('Meninggal dan hilang, 2013–2024')).toContainText('36');
  await page.getByRole('button', { name: 'Rumah rusak' }).click();
  await expect(fact('Meninggal dan hilang, 2013–2024')).toContainText('36');
  await expect(fact('Rumah rusak, 2013–2023')).toBeVisible();
  await expect(fact('Luka atau sakit')).not.toContainText('mungkin salah');

  for (const path of ['/?tahun=2024&daerah=32.02', '/?tingkat=provinsi&daerah=32']) {
    await open(page, path);
    await expect(fact('Luka atau sakit')).toContainText('mungkin salah');
  }

  await choose(page.getByLabel('Tahun'), '2023');
  await expect(fact('Luka atau sakit')).not.toContainText('mungkin salah');
});

test('the chosen region stays in view when its rank changes', async ({ page }) => {
  await open(page, '/?daerah=72.71');
  await choose(page.getByLabel('Tahun'), '2023');
  await expect(page.locator('.is-selected')).toContainText('Kota Palu');
  await expect(page.locator('.is-selected')).toBeInViewport();
});

test('a link to a region shows the map on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, '/?daerah=15.09');
  await expect(page.locator('.is-selected')).toContainText('Kab. Tebo');
  await expect(page.locator('.map-card')).toBeInViewport();
  await choose(page.getByLabel('Tahun'), '2020');
  await expect(page.locator('.map-legend')).toContainText('2020');
  await expect(page.locator('.map-card')).toBeInViewport();
});

test('on a phone, a region that the reader opens in the list shows its details', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, '/');

  // The last row above the menu.
  const row = page.locator('.region-list > li').nth(9);

  await row.evaluate((item) => window.scrollBy(0, item.getBoundingClientRect().bottom - window.innerHeight + 60));
  await row.getByRole('button').click();
  await expect(async () => {
    const header = await page.getByRole('banner').boundingBox();
    const facts = await row.locator('.region-facts').boundingBox();
    const link = await row.getByRole('link').boundingBox();
    const menu = await page.locator('.tab-bar').boundingBox();

    expect(facts.y).toBeGreaterThan(header.y + header.height);
    expect(link.y + link.height).toBeLessThan(menu.y);
  }).toPass({ timeout: 5000 });
});

test('borders that do not load can be tried again', async ({ page }) => {
  const borders = /regencies.*json/;

  await page.route(borders, (route) => route.fulfill({ status: 500 }));
  await open(page, '/');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('.region-list > li')).toHaveCount(514);
  await page.unroute(borders);

  const loaded = page.waitForResponse(borders);

  await page.getByRole('button', { name: 'Coba lagi' }).click();
  expect((await loaded).ok()).toBe(true);
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the card on Wilayah ID has the numbers of the page it opens', async ({ page, request }) => {
  const region = regions.find(({ slug }) => slug === 'kab-garut');
  const card = await (await request.get(`/api/wilayah/${region.code}.json`)).json();

  expect(card).toEqual(doorJson(region));
  await page.goto(new URL(card.url.id).pathname);

  for (const { label, value } of card.figures) {
    await expect(page.locator('.figures > div', { hasText: label.id })).toContainText(value.id);
  }
});

test('the earthquakes link to the nearest region, which has its own list', async ({ page }) => {
  await open(page, '/gempa/');

  const strongest = page.getByRole('table').nth(1).getByRole('row').nth(1);

  await expect(strongest).toContainText('26 Des 2004');
  await expect(strongest).toContainText('9,1');
  await strongest.getByRole('link', { name: 'Kab. Simeulue' }).click();
  await expect(page.getByRole('heading', { name: 'Gempa yang paling mengguncang' })).toBeVisible();
  await expect(page.getByRole('row', { name: /26 Des 2004/ })).toContainText('44 km');

  // Not the strongest ones nearby first, but the most felt.
  const [felt] = mostFelt(quakesNear('32.03'), 1);

  await open(page, '/daerah/kab-cianjur/');
  await expect(page.getByRole('table').nth(1).getByRole('row').nth(1)).toContainText(dayOf(felt, 'id'));
  await expect(page.getByRole('row', { name: /21 Nov 2022/ })).toContainText('5,6');

  const calm = regions.find(({ code }) => quakesNear(code).length === 0);

  await open(page, `/en/daerah/${calm.slug}/`);
  await expect(page.getByText(`${calm.name} had no such earthquake nearby since 1973.`)).toBeVisible();
});

test('the newest earthquakes come first, in both languages', async ({ page }) => {
  for (const [path, locale] of [
    ['/gempa/', 'id'],
    ['/en/gempa/', 'en'],
  ]) {
    await open(page, path);
    await expect(page.locator('.site-freshness')).toContainText(`1973–${quakes.at(-1).time.getUTCFullYear()}`);
    await expect(page.getByRole('table').first().locator('tbody td:first-child')).toHaveText(
      quakes
        .slice(-20)
        .toReversed()
        .map((quake) => dayOf(quake, locale)),
    );
  }
});

test('the animated map plays, stops, and goes to a month', async ({ page }) => {
  await open(page, '/gempa/');

  const count = page.locator('.timelapse dd').first();
  const strongestText = page.locator('.timelapse dd').last();
  const slider = page.getByRole('slider', { name: 'Bulan' });
  const numberOf = async () => Number((await count.textContent()).replaceAll('.', ''));

  // All of them, before it plays.
  await expect(count).toHaveText(formatNumber(quakes.length, 'id'));

  // December 2004, and one month back with the keyboard.
  await slider.fill(String((2004 - 1973) * 12 + 12));
  await expect(slider).toHaveAttribute('aria-valuetext', 'Des 2004');
  await expect(strongestText).toHaveText('M 9,1 26 Des 2004, dekat Kab. Simeulue');
  await slider.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Nov 2004');
  await expect(strongestText).not.toContainText('9,1');

  const atNovember = await numberOf();

  await page.getByRole('button', { name: 'Putar' }).click();
  await expect.poll(numberOf).toBeGreaterThan(atNovember);
  await page.getByRole('button', { name: 'Jeda' }).click();

  const atPause = await numberOf();

  await page.waitForTimeout(300);
  expect(await numberOf()).toBe(atPause);

  // At the end, it starts again from the first year.
  await slider.press('End');
  await expect(count).toHaveText(formatNumber(quakes.length, 'id'));
  await page.getByRole('button', { name: 'Putar' }).click();
  await expect(slider).toHaveAttribute('aria-valuetext', /197\d/);
});

test('the animated map names the earthquake under the pointer', async ({ page }) => {
  await open(page, '/en/gempa/');

  const canvas = page.locator('.timelapse canvas');

  await expect(page.getByRole('button', { name: 'Play' })).toBeEnabled();
  await canvas.scrollIntoViewIfNeeded();

  const box = await canvas.boundingBox();

  // South of Java there are earthquakes everywhere.
  await page.mouse.move(box.x + box.width * 0.33, box.y + box.height * 0.82);
  await expect(page.locator('.timelapse-tip')).toContainText(/M \d\.\d.*near .*Depth \d+ km/);
});

test('the animated map can be loaded again after an error', async ({ page }) => {
  await page.route('**/gempa/timelapse.json', (route) => route.abort(), { times: 1 });
  await open(page, '/gempa/');
  await page.getByRole('button', { name: 'Coba lagi' }).click();
  await expect(page.getByRole('button', { name: 'Putar' })).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the earthquakes can be downloaded', async ({ page, request }) => {
  await page.goto('/download/');
  await expect(page.getByRole('link', { name: 'earthquakes.csv' })).toHaveAttribute('href', '/csv/earthquakes.csv');

  const csv = await (await request.get('/csv/earthquakes.csv')).text();

  expect(csv.trim().split('\n')).toHaveLength(quakes.length + 1);
});

test('nothing is wider than a phone', async ({ page }) => {
  await page.setViewportSize(PHONE);

  for (const path of [
    '/',
    '/daerah/',
    '/daerah/kab-kep-siau-tagulandang-biaro/',
    '/daerah/kab-pacitan/',
    '/en/sources/',
    '/download/',
    '/gempa/',
    '/en/gempa/',
  ]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(PHONE.width);

    // A table that scrolls on its own does not make the page wider.
    if (path.includes('/gempa/')) {
      for (const table of await page.locator('.table-scroll').all()) {
        expect(await table.evaluate((box) => box.scrollWidth - box.clientWidth), path).toBe(0);
      }
    }
  }
});

test('a base map that never answers does not keep the map empty', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/**', () => {});
  await page.goto('/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 8000 });
});

test('the list of years works with the keyboard and with a click of a screen reader', async ({ page }) => {
  await open(page, '/');
  await checkSelect(page.getByLabel('Tahun'), 'Tahun');
  await expect(page).toHaveURL(/tahun=2014/);
});

test('only the provinces of the flood of 2025 say that its victims are not in the numbers yet', async ({ page }) => {
  for (const [path, count] of [
    ['/daerah/aceh/', 1],
    ['/en/daerah/sumatera-barat/', 1],
    ['/daerah/jawa-barat/', 0],
  ]) {
    await page.goto(path);
    await expect(page.locator('.notice', { hasText: '2025' })).toHaveCount(count);
  }
});
