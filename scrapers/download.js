// Saves the disaster files of BNPB in `raw/<year>/<province>.xlsx`. BNPB links these public folders from its open data catalogue,
// such as https://data.bnpb.go.id/dataset/jumlah-kejadian-dan-dampak-bencana-tahun-2023 (CC BY).
//
// The years from 2024 are on data.bnpb.go.id itself, which refuses programs. A person saves
// them by hand in `raw/<year>/`, under their own names.
import './browser.js';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const FOLDERS = {
  2013: '1P6aH3hmMQ8K3A6J0ABtT-uM4bfLeYFdr',
  2014: '1NsN2l293L8vyxPq0wxRbmvRyqBQvVq-Z',
  2015: '1iJ3br2AAf2y92CrODRa_q_5YzevneOa6',
  2016: '19q72ocka_qm4cA0VYp0fFKYL4cgh4dLS',
  2017: '1tuz5clbQ3r65MSj25SPuNLzqszlrkMzb',
  2018: '169bzm5LKNf0Bmec4yBX2CASWcfxX6j14',
  2019: '1DmMx0Zq4FGMZGQTEZJVK806T4h-OQh9t',
  2020: '130sGQ59HWeS2CtBAYwq3c2ebr25cs96u',
  2021: '1NGzGyYIr1CBhdVByeVMgMDIxtlOZjSam',
  2022: '1u5AJWrbgSec1PRwYo1NHxYoX3HnH7lkn',
  2023: '1ZmYjgbTTf6bByz_XvORmkJHpCRASXvEG',
};
const PROVINCES = 38;
const PAUSE = 700;

// A ZIP file starts with "PK" and ends with a list of its files. An error page of Google has neither, and half a file no list.
const isWorkbook = (bytes) => bytes.subarray(0, 2).toString() === 'PK' && bytes.includes('PK\x05\x06');

// Google can also send an error with the status of a good answer, so the content decides.
async function get(url, isGood) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });

      if (!response.ok) {
        throw new Error(`${url}: ${response.status}`);
      }

      const bytes = Buffer.from(await response.arrayBuffer());

      if (!isGood(bytes)) {
        throw new Error(`${url}: not the expected content`);
      }

      return bytes;
    } catch (error) {
      if (attempt === 4) {
        throw error;
      }

      await sleep(attempt * 5000);
    }
  }
}

function readFolder(page, year) {
  const files = [...page.matchAll(/file\/d\/([\w-]+)\/.*?flip-entry-title">stat_by_wil_(\d\d)_(\d{4})\.xlsx</gs)];

  return files.filter(([, , , of]) => of === year).map(([, id, province]) => ({ id, province }));
}

async function filesOf(year) {
  const page = await get(
    `https://drive.google.com/embeddedfolderview?id=${FOLDERS[year]}`,
    (bytes) => readFolder(bytes.toString(), year).length === PROVINCES,
  );

  return readFolder(page.toString(), year);
}

for (const year of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(FOLDERS)) {
  const dir = path.join('raw', year);

  mkdirSync(dir, { recursive: true });

  for (const { id, province } of await filesOf(year)) {
    const file = path.join(dir, `${province}.xlsx`);

    if (existsSync(file)) {
      continue;
    }

    const bytes = await get(`https://drive.google.com/uc?export=download&id=${id}`, isWorkbook);

    // A run that stops must not leave half a file.
    writeFileSync(`${file}.part`, bytes);
    renameSync(`${file}.part`, file);
    await sleep(PAUSE);
  }

  console.log(`${year}: ${PROVINCES} files`);
}
