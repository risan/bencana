import assert from 'node:assert/strict';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { readSheet } from './xlsx.js';

const read = (cells) =>
  readSheet(
    zipSync({
      'xl/sharedStrings.xml': strToU8('<sst><si><t>1.234</t></si><si><r><t>A &amp; </t></r><r><t>B</t></r></si></sst>'),
      'xl/worksheets/sheet1.xml': strToU8(`<sheetData><row r="1">${cells}</row></sheetData>`),
    }),
  );

test('a cell has its text at the place of its column', () => {
  assert.deepEqual(
    read('<c r="A1" s="2"><v>1.0</v></c><c r="B1"/><c s="1" r="D1" t="s"><v>0</v></c><c r="E1" t="s"><v>1</v></c>'),
    [['1', '', '', '1.234', 'A & B']],
  );
});

test('a cell of another kind stops the build', () => {
  assert.throws(() => read('<c r="A1" t="inlineStr"><is><t>15</t></is></c>'), /another kind/);
  assert.throws(() => read('<c r="A1"><v>1.5</v></c>'), /another kind/);
  assert.throws(() => read('<c r="A1" t="s"><v>9</v></c>'), /another kind/);
});
