// What the site does when BNPB publishes the cities and regencies of a year: with made-up data, in another folder.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { FIELDS } from './disasters.js';

const API = pathToFileURL(path.resolve('src/lib/api.js')).href;
const DATA = pathToFileURL(path.resolve('src/lib/data.js')).href;

// The loader reads `data/` of the current folder once, so each set of files needs a process of its own.
function load(rows2025) {
  const dir = mkdtempSync(path.join(tmpdir(), 'bencana-'));
  const write = (file, lines) => writeFileSync(path.join(dir, 'data', file), `${lines.join('\n')}\n`);
  const header = ['code', ...FIELDS, 'homes_damaged'].join(',');
  // Dead, and damaged homes of all kinds together.
  const row = (code, dead) => `${code},${dead},0,0,0,0,,,,,0,0,0,,0`;

  mkdirSync(path.join(dir, 'data/disasters'), { recursive: true });
  write('regions.csv', [
    'code,bps_code,name,type,province_code,population',
    '11,11,Aceh,provinsi,11,1',
    '11.01,1103,Kab. Aceh Selatan,kabupaten,11,1',
  ]);
  write('corrections.csv', ['code,year,victims,homes,id,en,url']);
  write('doubts.csv', ['code,year,id,en']);
  write('events.csv', ['year,codes,id,en,url']);
  write('disasters/2024.csv', [header, row('11.01', 1)]);
  write('disasters/2025.csv', [header, ...rows2025.map(([code, dead]) => row(code, dead))]);

  const script = `
    const api = await import(${JSON.stringify(API)});
    const data = await import(${JSON.stringify(DATA)});
    const region = (code) => data.regions.find((item) => item.code === code);

    console.log(JSON.stringify({
      provinceYears: data.PROVINCE_YEARS,
      json: api.yearJson(2025),
      province: [api.totalOf('11').victims, api.doorJson(region('11')).note.en],
      city: [api.totalOf('11.01').victims, api.doorJson(region('11.01')).note.en, Object.keys(api.regionJson(region('11.01')).years)],
    }));
  `;
  const { status, stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: dir,
    encoding: 'utf8',
  });

  rmSync(dir, { recursive: true });
  assert.equal(status, 0, stderr);

  return JSON.parse(stdout);
}

test('a year with only provinces counts for them, and not for a city', () => {
  const { provinceYears, json, province, city } = load([['11', 5]]);

  assert.deepEqual(provinceYears, [2025]);
  assert.equal('regencies' in json, false);
  assert.deepEqual(province, [6, 'Disasters 2024–2025']);
  assert.deepEqual(city, [1, 'Disasters 2024–2024', ['2024']]);
});

test('the same year with cities and regencies works without a change of the code', () => {
  const { provinceYears, json, province, city } = load([['11.01', 7]]);

  assert.deepEqual(provinceYears, []);
  assert.equal(json.regencies['11.01'].dead, 7);
  assert.equal(json.provinces['11'].dead, 7);
  assert.deepEqual(province, [8, 'Disasters 2024–2025']);
  assert.deepEqual(city, [8, 'Disasters 2024–2025', ['2024', '2025']]);
});
