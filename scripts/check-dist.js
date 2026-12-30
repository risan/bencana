import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { doorJson, regionJson, yearJson } from '../src/lib/api.js';
import { correctionsIn, regions, years } from '../src/lib/data.js';
import { csvOf, FILES } from '../src/lib/downloads.js';

// Cloudflare's free plan allows 20,000 files per deployment and 25 MiB per file.
const MAX_FILES = 19000;
const MAX_FILE_BYTES = 24 * 1024 * 1024;
const DIST_DIR = 'dist';

function listFiles(dir) {
  const files = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const entryPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...listFiles(entryPath));
    } else {
      files.push(entryPath);
    }
  }

  return files;
}

const files = listFiles(DIST_DIR);
const sourceMaps = files.filter((file) => file.endsWith('.map'));
const oversized = files.filter((file) => statSync(file).size > MAX_FILE_BYTES);

console.log(`${DIST_DIR}/ has ${files.length} files (limit ${MAX_FILES}).`);

if (files.length > MAX_FILES) {
  console.error(
    `Too many files: ${files.length} > ${MAX_FILES}. Cloudflare's free plan allows 20,000 files per deployment.`,
  );
  process.exit(1);
}

// Cloudflare serves the nearest 404.html up the path, one per language.
for (const notFoundPage of ['404.html', 'en/404.html']) {
  if (!existsSync(path.join(DIST_DIR, notFoundPage))) {
    console.error(`${DIST_DIR}/${notFoundPage} is missing.`);
    process.exit(1);
  }
}

// Every download has the numbers of `data/`.
const zip = unzipSync(readFileSync(path.join(DIST_DIR, 'download/bencana.zip')));
const downloads = [
  ...FILES.map((name) => [`csv/${name}.csv`, csvOf(name)]),
  ...years.map((year) => [`api/years/${year}.json`, JSON.stringify(yearJson(year))]),
  ...regions.map((region) => [`api/regions/${region.code}.json`, JSON.stringify(regionJson(region))]),
  ...regions.map((region) => [`api/wilayah/${region.code}.json`, JSON.stringify(doorJson(region))]),
];

// Every file of `data/` that readers are promised, also when somebody takes one out of FILES.
for (const name of ['regions', 'earthquakes', 'events', 'corrections', 'doubts']) {
  if (!FILES.includes(name) || !zip[`bencana/${name}.csv`]) {
    console.error(`${name}.csv cannot be downloaded.`);
    process.exit(1);
  }
}

const wrong = [
  ...downloads.filter(([file, text]) => readFileSync(path.join(DIST_DIR, file), 'utf8') !== text),
  ...FILES.filter((name) => strFromU8(zip[`bencana/${name}.csv`] ?? new Uint8Array()) !== csvOf(name)),
];

if (wrong.length > 0) {
  console.error(`${wrong.length} downloads do not have the numbers of data/, such as ${[wrong[0]].flat()[0]}.`);
  process.exit(1);
}

const CORRECTED = { id: 'dengan koreksi kami', en: 'with our corrections' };

// The card on Wilayah ID and the page that it opens have the same numbers, and a search result does not call our
// corrected numbers those of BNPB.
for (const region of regions) {
  const { url, figures } = doorJson(region);

  for (const [locale, address] of Object.entries(url)) {
    const page = readFileSync(path.join(DIST_DIR, new URL(address).pathname, 'index.html'), 'utf8');
    const shown = new Map(
      [...page.matchAll(/<dt[^>]*>([^<]*)<\/dt>\s*<dd[^>]*>([^<]*)</g)].map(([, label, value]) => [
        label,
        value.trim(),
      ]),
    );
    const missing = figures.find(({ label, value }) => shown.get(label[locale]) !== value[locale]);

    if (missing) {
      console.error(`${address} does not have the ${missing.label.en} of the card on Wilayah ID.`);
      process.exit(1);
    }

    const description = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
    const lede = page.match(/<p class="lede"[^>]*>([^<]*)</)?.[1].trim();

    if (description !== lede || lede.includes(CORRECTED[locale]) !== correctionsIn(region.code).length > 0) {
      console.error(`${address} does not say correctly whether its numbers have our corrections.`);
      process.exit(1);
    }
  }
}

// Search engines get exactly the pages that have an address of their own.
const addresses = files
  .filter((file) => file.endsWith('.html'))
  .flatMap((file) => readFileSync(file, 'utf8').match(/(?<=<link rel="canonical" href=")[^"]+/g) ?? []);
const listed = readFileSync(path.join(DIST_DIR, 'sitemap.xml'), 'utf8').match(/(?<=<loc>)[^<]+/g) ?? [];

if (!listed.length || String(listed.sort()) !== String(addresses.sort())) {
  console.error(`sitemap.xml has ${listed.length} pages, and ${addresses.length} pages have an address.`);
  process.exit(1);
}

// A shared link has a picture in the language of its page, and search engines can read the data of the page.
for (const file of files.filter((name) => name.endsWith('.html'))) {
  const html = readFileSync(file, 'utf8');

  if (!html.includes('<link rel="canonical"')) {
    continue;
  }

  const [, locale] = html.match(/<html lang="(\w+)"/);
  const [, image] = html.match(/<meta property="og:image" content="([^"]+)"/) ?? [];
  const picture = path.join(DIST_DIR, locale === 'id' ? 'og.png' : 'og-en.png');
  const [, data] = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s) ?? [];
  const parts = data ? JSON.parse(data)['@graph'] : [];
  const downloads = parts.flatMap(({ distribution = [] }) => distribution.map(({ contentUrl }) => contentUrl));
  const size = existsSync(picture) && readFileSync(picture);

  if (
    !image?.endsWith(`/${path.basename(picture)}`) ||
    // The width and the height of a PNG file.
    !size ||
    size.readUInt32BE(16) !== 1200 ||
    size.readUInt32BE(20) !== 630 ||
    parts.length === 0 ||
    !downloads.every((url) => existsSync(path.join(DIST_DIR, new URL(url).pathname)))
  ) {
    console.error(`${file} does not have the right picture or data for a shared link and for search engines.`);
    process.exit(1);
  }
}

// PagePatrol counts each page once, without holding up the other scripts, and lists the broken links that lead to a 404 page.
for (const file of files.filter((name) => name.endsWith('.html'))) {
  const html = readFileSync(file, 'utf8');
  const tags = html.match(/<script[^>]*patrol\.risanb\.com[^>]*>/g) ?? [];
  const isMissing = path.basename(file) === '404.html';

  if (
    tags.length !== 1 ||
    !/\sasync\b/.test(tags[0]) ||
    !tags[0].includes('data-site="bencana.datatins.com"') ||
    tags[0].includes('data-missing') !== isMissing ||
    tags[0].includes('data-auto="false"') !== isMissing
  ) {
    console.error(`${file} does not have the right PagePatrol script.`);
    process.exit(1);
  }

  const links =
    html.match(
      /<a\s[^>]*href="\/(?:api|csv|download)\/[^"]+\.(?:csv|json|zip)"[^>]*>|<button[^>]*id="export"[^>]*>/g,
    ) ?? [];
  const uncounted = links.find((link) => !link.includes('data-pagepulse-click="Download data"'));

  if (uncounted) {
    console.error(`${file} has a download that PagePatrol does not count: ${uncounted}`);
    process.exit(1);
  }
}

if (sourceMaps.length > 0) {
  console.error(`Source maps must not be public:\n${sourceMaps.join('\n')}`);
  process.exit(1);
}

// See `older-phones` in astro.config.mjs.
// Pages have scripts and styles inside too.
const NEWER_CODE = /\bstatic\s*\{|@media[^{]*[<>]/;
const untranslated = files.filter(
  (file) => /\.(js|css|html)$/.test(file) && NEWER_CODE.test(readFileSync(file, 'utf8')),
);

if (untranslated.length > 0) {
  console.error(`Older phones cannot read these files:\n${untranslated.join('\n')}`);
  process.exit(1);
}

if (oversized.length > 0) {
  console.error(`Files over 24 MiB (Cloudflare's limit is 25 MiB per file):\n${oversized.join('\n')}`);
  process.exit(1);
}
