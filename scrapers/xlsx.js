// Reads the first sheet of an Excel file: a ZIP with XML inside. Returns rows of texts, with an empty text for no value.
import { strFromU8, unzipSync } from 'fflate';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) => text.replaceAll(/&(amp|lt|gt|quot|apos);/g, (_, name) => ENTITIES[name]);
const textsIn = (xml) => [...xml.matchAll(/<t(?: [^>]*)?>([^<]*)<\/t>/g)].map(([, text]) => decode(text)).join('');
const columnOf = (letters) => [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

export function readSheet(bytes) {
  const files = unzipSync(bytes);
  const shared = [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<si>(.*?)<\/si>/gs)].map(([, xml]) =>
    textsIn(xml),
  );
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);

  return [...sheet.matchAll(/<row [^>]*?(?:\/>|>(.*?)<\/row>)/gs)].map(([, cells = '']) => {
    const row = [];

    for (const [, column, attributes, inside = ''] of cells.matchAll(
      /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs,
    )) {
      const value = inside.match(/<v>([^<]*)<\/v>/)?.[1] ?? '';

      row[columnOf(column)] = attributes.includes('t="s"') ? shared[Number(value)] : decode(value);
    }

    return Array.from(row, (value) => (value ?? '').trim());
  });
}
