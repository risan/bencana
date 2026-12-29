// Runs the script in a temporary folder, with a Google Drive that gives errors first.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

const DRIVE = `
import { syncBuiltinESMExports } from 'node:module';
import timers from 'node:timers/promises';

timers.setTimeout = async () => {};
syncBuiltinESMExports();

const file = (index) => 'file/d/id' + index + '/view"><div class="flip-entry-title">stat_by_wil_' + (10 + index) + '_2023.xlsx<';
const listOf = (count) => Array.from({ length: count }, (_, index) => file(index)).join('');
const answers = {
  folder: [new Response('busy', { status: 503 }), new Response(listOf(20)), new Response(listOf(38))],
  file: JSON.parse(process.env.FILES).map((text) => new Response(text)),
};

globalThis.fetch = async (url) => {
  const answer = answers[url.includes('embeddedfolderview') ? 'folder' : 'file'].shift();

  if (!answer) {
    console.error('one request too many: ' + url);
    process.exit(3);
  }

  return answer;
};`;
const WORKBOOK = 'PK the files PK\x05\x06';

function download(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), 'bencana-'));
  const dir = path.join(root, 'raw/2023');

  t.after(() => rmSync(root, { recursive: true }));
  mkdirSync(dir, { recursive: true });

  // All but the last file are there already.
  for (let province = 10; province < 47; province += 1) {
    writeFileSync(path.join(dir, `${province}.xlsx`), 'saved before');
  }

  const { status, stderr } = spawnSync(
    process.execPath,
    ['--import', `data:text/javascript,${encodeURIComponent(DRIVE)}`, path.resolve('scrapers/download.js'), '2023'],
    { cwd: root, encoding: 'utf8', env: { ...process.env, FILES: JSON.stringify(files) } },
  );

  return { status, stderr, file: path.join(dir, '47.xlsx') };
}

test('an error, half a list, an error page and half a file are asked for again', (t) => {
  const { status, stderr, file } = download(t, ['<html>Error</html>', 'PK the fi', WORKBOOK]);

  assert.equal(status, 0, stderr);
  assert.equal(readFileSync(file, 'latin1'), WORKBOOK);
});

test('a file that stays wrong stops the script and is not saved', (t) => {
  const { status, stderr, file } = download(t, Array(4).fill('<html>Error</html>'));

  assert.equal(status, 1);
  assert.match(stderr, /not the expected content/);
  assert.equal(existsSync(file), false);
});
