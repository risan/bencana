import { doorJson, totalOf } from '../src/lib/api.js';
import { numbersOf, regions } from '../src/lib/data.js';
import { LAST_QUAKE_YEAR, mostFelt, quakes, quakesNear } from '../src/lib/earthquakes.js';
import { formatNumber } from '../src/lib/format.js';
import { intlLocale } from '../src/lib/i18n.js';
import { VIEW } from '../src/lib/quake-canvas.js';
import { packQuakes } from '../src/lib/timelapse.js';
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
  await expect(page.locator('.notice', { hasText: 'Koreksi' })).toContainText(
    'Meninggal dan hilang: BNPB 110, kami 50.',
  );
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
    await expect(page.locator('.site-freshness')).toContainText(`1973–${LAST_QUAKE_YEAR}`);
    await expect(page.getByRole('table').first().locator('tbody td:first-child')).toHaveText(
      quakes
        .slice(-20)
        .toReversed()
        .map((quake) => dayOf(quake, locale)),
    );
  }
});

// The clock of the page stands still, and only goes on with `runFor`.
async function openTimelapse(page, path = '/gempa/') {
  await page.clock.install();
  await open(page, path);
  await expect(page.locator('.timelapse .btn-primary')).toBeEnabled();
  await page.clock.pauseAt(Date.now() + 60_000);

  const count = page.locator('.timelapse dd').first();
  const canvas = page.locator('.timelapse canvas');

  return {
    canvas,
    count,
    button: page.locator('.timelapse .btn-primary'),
    slider: page.getByRole('slider'),
    strongest: page.locator('.timelapse dd').last(),
    numberOf: async () => Number((await count.textContent()).replaceAll('.', '')),
    picture: () => canvas.evaluate((element) => element.toDataURL()),
  };
}

// As the value of the slider: with all of this month.
const NOVEMBER_2004 = (2004 - 1973) * 12 + 11;
// The years in the middle of the slider, which gets longer every month.
const middleYears = async (slider) => {
  const middle = 1973 + Number(await slider.getAttribute('max')) / 24;

  return new RegExp(`${Math.floor(middle - 0.3)}|${Math.floor(middle + 0.3)}`);
};
const untilMonth = (month) => {
  const next = new Date(Date.UTC(1973, month, 1) - 7 * 60 * 60 * 1000);

  return quakes.filter(({ time }) => time < next).length;
};

test('the slider goes to a month, with the keyboard and the mouse', async ({ page }) => {
  const { slider, strongest: text, count, picture } = await openTimelapse(page);
  const all = await picture();

  // All of them, before it plays.
  await expect(count).toHaveText(formatNumber(quakes.length, 'id'));
  await slider.fill(String(NOVEMBER_2004));
  await expect(slider).toHaveAttribute('aria-valuetext', 'Nov 2004');
  await expect(text).not.toContainText('9,1');
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Des 2004');
  await expect(text).toHaveText('M 9,1 26 Des 2004, dekat Kab. Simeulue');

  const in2004 = await picture();

  expect(in2004).not.toBe(all);
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Jan 1973');
  await expect(count).toHaveText(String(untilMonth(1)));
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Feb 1973');
  expect(await picture()).not.toBe(in2004);

  // From May to June 1999 the strongest stays the same, so only the dots can change the picture.
  await slider.fill(String((1999 - 1973) * 12 + 5));

  const strongestInMay = await text.textContent();
  const inMay = await picture();

  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Jun 1999');
  await expect(text).toHaveText(strongestInMay);
  expect(await picture()).not.toBe(inMay);

  const box = await slider.boundingBox();

  await page.mouse.move(box.x + 2, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 4 });
  await page.mouse.up();
  await expect(slider).toHaveAttribute('aria-valuetext', await middleYears(slider));
  await slider.press('End');
  await expect(count).toHaveText(formatNumber(quakes.length, 'id'));
  expect(await picture()).toBe(all);
});

test('the animated map plays, waits at a great earthquake, and stops', async ({ page }) => {
  const { slider, button, count, numberOf, picture } = await openTimelapse(page);

  await slider.fill(String(NOVEMBER_2004));
  await button.click();
  await page.clock.runFor(700);
  await expect(slider).toHaveAttribute('aria-valuetext', 'Des 2004');

  const waiting = await numberOf();

  await page.clock.runFor(500);
  expect(await numberOf()).toBe(waiting);
  // Past the wait, and then a pause in the middle.
  await page.clock.runFor(1500);
  await expect(button).toHaveText('Jeda');
  await button.click();
  await expect(button).toHaveText('Putar');

  const paused = await numberOf();
  const still = await picture();

  expect(paused).toBeGreaterThan(waiting);
  // All of the month on the slider, as when a reader goes there.
  expect(paused).toBe(untilMonth(Number(await slider.inputValue())));
  await page.clock.runFor(2000);
  expect(await numberOf()).toBe(paused);
  expect(await picture()).toBe(still);

  // The wait of one moment does not hold up another one.
  await slider.fill(String(NOVEMBER_2004));
  await button.click();
  await page.clock.runFor(300);
  await slider.fill('200');
  await button.click();
  await page.clock.runFor(500);
  expect(await numberOf()).toBeGreaterThan(untilMonth(200));

  // At the end it stops, and then it starts again from the first year.
  await slider.press('End');
  await slider.press('ArrowLeft');
  await button.click();
  await page.clock.runFor(4000);
  await expect(button).toHaveText('Putar');
  await expect(count).toHaveText(formatNumber(quakes.length, 'id'));

  // The flashes of the last month are not on the map when it starts again.
  const restart = async () => {
    // The fake clock has a frame every 16 ms. From the start of one, the first step is always as long.
    await page.clock.runFor(16 - Math.floor(await page.evaluate(() => performance.now() % 16)));
    await button.click();
    await page.clock.runFor(17);

    return picture();
  };
  const clean = await restart();

  await slider.press('End');
  await slider.press('ArrowLeft');
  await button.click();

  while ((await button.textContent()).trim() === 'Jeda') {
    await page.clock.runFor(17);
  }

  expect(await restart()).toBe(clean);
  await page.clock.runFor(500);
  await expect(slider).toHaveAttribute('aria-valuetext', /1973/);
});

test('the slider ends at the last month with earthquakes, and the bars at the end of that year', async ({ page }) => {
  const until2020 = quakes.filter(({ time }) => time < new Date('2020-06-15'));

  await page.route('**/gempa/timelapse.json', (route) =>
    route.fulfill({ json: packQuakes(until2020, 1973, (code) => code) }),
  );

  const { slider, count } = await openTimelapse(page);

  await expect(slider).toHaveAttribute('aria-valuetext', 'Jun 2020');
  await expect(count).toHaveText(formatNumber(until2020.length, 'id'));
  await expect(slider).toHaveAttribute('max', String(47 * 12 + 6));

  const [track, years] = [await slider.boundingBox(), await page.locator('.timelapse-years').boundingBox()];

  expect((track.x + track.width - years.x) / years.width).toBeCloseTo((47 * 12 + 6) / (48 * 12), 2);
});

test('new earthquakes flash, but not for a reader who wants less motion', async ({ page }) => {
  const { slider, button, picture, numberOf } = await openTimelapse(page);

  for (const [reducedMotion, flashes] of [
    ['no-preference', true],
    ['reduce', false],
  ]) {
    await page.emulateMedia({ reducedMotion });
    await slider.fill('200');
    await button.click();
    await page.clock.runFor(1000);
    expect(await numberOf()).toBeGreaterThan(untilMonth(200));

    const playing = await picture();

    // A pause takes the flashes away.
    await button.click();
    expect((await picture()) !== playing, reducedMotion).toBe(flashes);
  }
});

test('the animated map follows the theme, and names the earthquake under the pointer', async ({ page }) => {
  const { canvas, picture } = await openTimelapse(page, '/en/gempa/');
  const light = await picture();

  await page.locator('.theme-toggle').click();
  await page.locator('.theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await picture()).not.toBe(light);
  await canvas.scrollIntoViewIfNeeded();

  const box = await canvas.boundingBox();
  const { lng, lat } = quakes.find(({ magnitude }) => magnitude === 9.1);

  await page.mouse.move(
    box.x + ((lng - VIEW.west) / (VIEW.east - VIEW.west)) * box.width,
    box.y + ((VIEW.north - lat) / (VIEW.north - VIEW.south)) * box.height,
  );
  await expect(page.locator('.timelapse-tip')).toContainText('M 9.1');
  await expect(page.locator('.timelapse-tip')).toContainText('Dec 26, 2004, near Kab. Simeulue');
  await page.mouse.move(box.x + box.width / 2, box.y - 20);
  await expect(page.locator('.timelapse-tip')).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, viewport: PHONE });

  // A finger that goes from one point to another.
  async function swipe(page, from, to) {
    const session = await page.context().newCDPSession(page);
    const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });

    await send('touchStart', [from]);

    for (const part of [0.1, 0.3, 0.6, 1]) {
      await send('touchMove', [{ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }]);
    }

    await send('touchEnd', []);
  }

  const placeOf = ({ lng, lat }, box) => ({
    x: box.x + ((lng - VIEW.west) / (VIEW.east - VIEW.west)) * box.width,
    y: box.y + ((VIEW.north - lat) / (VIEW.north - VIEW.south)) * box.height,
  });

  test('a tap on the animated map keeps the text, which stays on the screen', async ({ page }) => {
    const { canvas, slider } = await openTimelapse(page);
    const tip = page.locator('.timelapse-tip');

    await canvas.scrollIntoViewIfNeeded();

    const box = await canvas.boundingBox();
    const inMiddle = quakes.toSorted((a, b) => Math.abs(a.lng - 118.2) - Math.abs(b.lng - 118.2)).slice(0, 4);
    const ends = quakes.toSorted((a, b) => a.lng - b.lng);

    for (const quake of [...inMiddle, ends[0], ends.at(-1)]) {
      const place = placeOf(quake, box);

      await page.touchscreen.tap(place.x, place.y);
      await expect(tip).toContainText(/M \d,\d/);

      const text = await tip.boundingBox();

      expect(text.x).toBeGreaterThanOrEqual(0);
      expect(text.x + text.width).toBeLessThanOrEqual(PHONE.width);
    }

    await page.clock.runFor(1000);
    await expect(tip).toBeVisible();
    await slider.press('Home');
    await expect(tip).toHaveCount(0);
  });

  test('a finger scrolls the page from the map, and moves the slider', async ({ page }) => {
    const { canvas, slider } = await openTimelapse(page);

    await canvas.scrollIntoViewIfNeeded();

    const scrolled = await page.evaluate(() => scrollY);
    const start = placeOf(
      quakes.find(({ magnitude }) => magnitude === 9.1),
      await canvas.boundingBox(),
    );

    await swipe(page, start, { x: start.x, y: start.y - 200 });
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scrolled);
    await expect(page.locator('.timelapse-tip')).toHaveCount(0);
    await slider.scrollIntoViewIfNeeded();

    const years = await slider.boundingBox();
    const y = years.y + 20;

    await swipe(page, { x: years.x + years.width - 4, y }, { x: years.x + years.width / 2, y });
    await expect(slider).toHaveAttribute('aria-valuetext', await middleYears(slider));
  });
});

test('a script of the map that does not load can be tried again', async ({ page }) => {
  await page.route(/_astro\/borders.*\.js/, (route) => route.abort());
  await page.goto('/en/gempa/');

  const retry = page.getByRole('alert').getByRole('link', { name: 'Try again' });

  await expect(retry).toBeVisible();
  await page.unroute(/_astro\/borders.*\.js/);
  await retry.click();
  await expect(page.getByRole('button', { name: 'Play' })).toBeEnabled();
  await expect(retry).toBeHidden();
});

test('when one file of the map fails, the other one stops', async ({ page }) => {
  const stopped = [];

  page.on('requestfailed', (request) => stopped.push(request.url()));
  await page.route(/provinces.*json/, () => {});
  await page.route('**/gempa/timelapse.json', (route) => route.fulfill({ status: 500 }));
  await open(page, '/gempa/');
  await expect(page.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  await expect.poll(() => stopped.some((url) => /provinces/.test(url))).toBe(true);
});

for (const [name, file] of [
  ['earthquakes', '**/gempa/timelapse.json'],
  ['borders', /provinces.*json/],
]) {
  test(`the animated map can be loaded again when the ${name} fail or never come`, async ({ page }) => {
    let attempt = 0;

    await page.clock.install();
    await page.route(file, (route) => {
      attempt += 1;

      if (attempt === 1) {
        return route.abort();
      }

      // The second one never gets an answer.
      return attempt === 2 ? undefined : route.continue();
    });
    await open(page, '/gempa/');

    const retry = page.getByRole('button', { name: 'Coba lagi' });

    await retry.click();
    await expect(retry).toHaveCount(0);
    await expect.poll(() => attempt).toBe(2);
    await page.clock.fastForward(21_000);
    await retry.click();
    await expect(page.getByRole('button', { name: 'Putar' })).toBeEnabled();
    await expect(retry).toHaveCount(0);
  });
}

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

const PROVINCES_ONLY = 'Untuk 2025, BNPB hanya punya angka per provinsi.';

test('2025 shows the provinces, and going back to the cities shows all years', async ({ page }) => {
  await open(page, '/');

  const rows = page.locator('.region-list > li');
  const legend = page.locator('.map-legend');
  const cities = page.getByRole('button', { name: 'Kabupaten dan kota' });
  const provinces = page.getByRole('button', { name: 'Provinsi', exact: true });

  await expect(legend).toContainText('2013–2024');
  await choose(page.getByLabel('Tahun'), '2025');
  await expect(provinces).toHaveAttribute('aria-pressed', 'true');
  await expect(rows).toHaveCount(38);
  await expect(page.getByRole('status')).toHaveText(PROVINCES_ONLY);
  await expect(legend).toContainText('Orang meninggal dan hilang, 2025');
  await expect(rows.first()).toContainText('Aceh');
  await expect(rows.first().locator('.food-price')).toHaveText('596');
  await expect(page.locator('.explain')).toContainText('1.880 orang di seluruh Indonesia, 2025.');
  await expect(page).toHaveURL('/?tahun=2025');

  await cities.click();
  await expect(page.getByLabel('Tahun')).toHaveText('Semua');
  await expect(rows).toHaveCount(514);
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(legend).toContainText('2013–2024');
  await expect(page.locator('.explain')).toContainText('2013–2024');
  await expect(page).toHaveURL('/');

  await provinces.click();
  await expect(legend).toContainText('2013–2025');
  await expect(page.locator('.explain')).toContainText('2013–2025');
  await rows.filter({ hasText: 'Aceh' }).getByRole('button').click();
  await expect(page.locator('.is-selected')).toContainText('Meninggal dan hilang, 2013–2025');
  await expect(page.locator('.is-selected')).toContainText('Rumah rusak, 2013–2023');

  // The homes end in 2023, also on the provinces.
  await choose(page.getByLabel('Tahun'), '2025');
  await page.getByRole('button', { name: 'Rumah rusak' }).click();
  await expect(page.getByLabel('Tahun')).toHaveText('Semua');
  await expect(legend).toContainText('2013–2023');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('a link to 2025 opens the provinces', async ({ page }) => {
  for (const path of ['/en/?tahun=2025', '/en/?tahun=2025&tingkat=kota']) {
    await open(page, path);
    await expect(page.locator('.region-list > li')).toHaveCount(38);
    await expect(page.getByRole('status')).toHaveText('For 2025, BNPB has numbers only by province.');
    await expect(page).toHaveURL('/en/?tahun=2025');
  }

  await open(page, '/?tahun=2025&lihat=homes');
  await expect(page.getByLabel('Tahun')).toHaveText('Semua');
  await expect(page.locator('.region-list > li')).toHaveCount(514);
});

test('a link to 2025 keeps a province, and clears a city', async ({ page }) => {
  const params = () => Object.fromEntries(new URL(page.url()).searchParams);

  for (const level of ['', '&tingkat=kota', '&tingkat=provinsi']) {
    await open(page, `/?tahun=2025&daerah=11${level}`);
    await expect(page.locator('.is-selected .food-price')).toHaveText('596');
    expect(params()).toEqual({ tahun: '2025', daerah: '11' });
  }

  for (const level of ['&tingkat=provinsi', '&tingkat=kota', '']) {
    await open(page, `/?tahun=2025&daerah=11.71${level}`);
    await expect(page.locator('.region-list > li')).toHaveCount(38);
    await expect(page.locator('.is-selected')).toHaveCount(0);
    expect(params()).toEqual({ tahun: '2025' });
  }

  // Homes have no 2025, so the cities stay.
  await open(page, '/?tahun=2025&lihat=homes&daerah=11.71');
  await expect(page.locator('.is-selected')).toContainText('Kota Banda Aceh');
});

test('the list of regions and the download page say what each level has', async ({ page }) => {
  await page.goto('/en/daerah/');
  await expect(page.locator('.lede')).toContainText('Provinces have 2013–2025. Cities and regencies have 2013–2024.');

  await page.goto('/en/download/');
  await expect(
    page.getByText('In a year with numbers per city and regency, a city or regency that is not'),
  ).toBeVisible();
  await expect(page.getByText('For 2025, there are only numbers by province.')).toBeVisible();
});

test('a province page has 2025, with its events and all homes together', async ({ page }) => {
  await page.goto('/daerah/aceh/');

  const row = page.getByRole('row', { name: /^2025/ });

  await expect(row).toContainText('596');
  await expect(row).toContainText('198.082 total, termasuk rusak ringan');
  await expect(row.getByRole('link', { name: 'Banjir dan longsor Sumatra' })).toBeVisible();
  await expect(page.locator('.lede')).toContainText('Pada 2013–2025');
  await expect(page.locator('.figures')).toContainText(formatNumber(totalOf('11').victims, 'id'));
  await expect(page.locator('.site-freshness')).toHaveText('Data 2013–2025');
  await expect(page.getByText('Sampai 2024, angkanya adalah jumlah semua kabupaten dan kotanya.')).toBeVisible();
  await expect(page.locator('.notice', { hasText: 'hanya punya angka per provinsi' })).toHaveCount(0);
});

test('a city page ends in 2024, and says what BNPB has for its province', async ({ page }) => {
  for (const [path, code, province, href] of [
    ['/daerah/kota-banda-aceh/', '11', 'Aceh', '/daerah/aceh/'],
    ['/en/daerah/kota-bandung/', '32', 'Jawa Barat', '/en/daerah/jawa-barat/'],
  ]) {
    await page.goto(path);

    const notice = page.locator('.notice', { hasText: '2025' });

    await expect(notice).toContainText(`${formatNumber(numbersOf(code, 2025).victims, 'id')}.`);
    await expect(notice.getByRole('link', { name: province })).toHaveAttribute('href', href);
    await expect(page.getByRole('row', { name: /^2025/ })).toHaveCount(0);
    await expect(page.getByRole('row', { name: /^2024/ })).toHaveCount(1);
    await expect(page.locator('.lede')).toContainText('2013–2024');
    await expect(page.locator('.site-freshness')).toHaveText('Data 2013–2024');
  }
});

test('no table scrolls sideways on a small phone, also with long numbers and names', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });

  for (const path of ['/daerah/jawa-barat/', '/daerah/banten/', '/en/daerah/jawa-barat/', '/en/daerah/banten/']) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);

    for (const table of await page.locator('.table-scroll').all()) {
      expect(await table.evaluate((box) => box.scrollWidth - box.clientWidth), path).toBe(0);
    }
  }
});

test('a link to 2025 loads only the borders of the provinces', async ({ page }) => {
  const files = [];

  page.on('request', (request) => files.push(request.url()));

  for (const level of ['', '&tingkat=kota']) {
    await open(page, `/?tahun=2025${level}`);
    await expect.poll(() => files.some((url) => url.includes('provinces'))).toBe(true);
    expect(files.filter((url) => url.includes('regencies'))).toEqual([]);
  }
});

test('the buttons of the map do not scroll sideways on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });

  for (const path of ['/', '/?lihat=homes', '/en/', '/en/?lihat=homes']) {
    await open(page, path);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.locator('.map-card .seg').evaluate((box) => box.scrollWidth - box.clientWidth), path).toBe(0);
  }
});

test('2025 is not wider than a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });

  for (const prefix of ['', '/en']) {
    for (const path of ['/?tahun=2025', '/daerah/aceh/', '/daerah/kota-banda-aceh/', '/sources/', '/download/']) {
      await open(page, prefix + path);

      if (path.startsWith('/?')) {
        await expect(page.getByRole('status')).toBeVisible();
      }

      expect(await page.evaluate(() => document.documentElement.scrollWidth), prefix + path).toBeLessThanOrEqual(360);
    }
  }
});
