import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as m from '../paraglide/messages.js';

const load = (locale) =>
  Object.keys(JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))).filter((key) => key !== '$schema');

const sourceFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return entry.name === 'paraglide' ? [] : sourceFiles(file);
    }

    return /\.(astro|js)$/.test(entry.name) && !entry.name.endsWith('.test.js') ? [file] : [];
  });

test('both languages have the same message keys', () => {
  assert.deepEqual(load('id').sort(), load('en').sort());
});

test('every message key is used in the source', () => {
  const source = sourceFiles('src')
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
  const unused = load('id').filter((key) => !source.includes(`m.${key}(`));

  assert.deepEqual(unused, []);
});

test('every used message key exists', () => {
  const source = sourceFiles('src')
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
  const used = [...source.matchAll(/\bm\.([a-z0-9_]+)\(/g)].map((match) => match[1]);
  const known = new Set(load('id'));

  assert.deepEqual(
    [...new Set(used)].filter((key) => !known.has(key)),
    [],
  );
});

test('both languages use the same placeholders', () => {
  const [en, id] = ['en', 'id'].map((locale) => JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8')));
  // English has a form for one home and another for more.
  const formsOf = (text) => (typeof text === 'string' ? [text] : Object.values(text[0].match));
  const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

  for (const key of load('en')) {
    for (const text of formsOf(en[key])) {
      assert.deepEqual(placeholders(text), placeholders(id[key]), key);
    }
  }
});

test('English writes one home, and more homes', () => {
  const ledeOf = (homes) =>
    m.region_lede({ start: 2013, end: 2024, homes_end: 2023, name: 'Sabang', victims: '1', homes }, { locale: 'en' });

  assert.match(ledeOf('1'), / 1 dead or missing\. .* 1 home had /);
  assert.match(ledeOf('1,001'), / 1,001 homes had /);
});

test('English writes one earthquake, and more earthquakes', () => {
  const textOf = (count) => m.earthquakes_near({ name: 'Sabang', count }, { locale: 'en' });

  assert.equal(textOf('1'), 'Sabang had 1 earthquake nearby since 1973.');
  assert.match(textOf('21'), /^Sabang had 21 earthquakes nearby/);
});
