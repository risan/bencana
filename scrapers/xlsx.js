// Reads a sheet of an Excel file: a ZIP with XML inside. Returns rows of texts, with an empty text for no value.
import { strFromU8, unzipSync } from 'fflate';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) => text.replaceAll(/&(amp|lt|gt|quot|apos);/g, (_, name) => ENTITIES[name]);
const textsIn = (xml) => [...xml.matchAll(/<t(?: [^>]*)?>([^<]*)<\/t>/g)].map(([, text]) => decode(text)).join('');
const columnOf = (letters) => [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

// BNPB saves every value as a shared text. A cell of another kind must not turn into an empty one.
function valueOf(type, inside, shared, isGood) {
  const value = inside.match(/<v>([^<]*)<\/v>/)?.[1];

  if (value === undefined && !inside.includes('<')) {
    return '';
  }

  if (type === 's' && shared[value] !== undefined) {
    return shared[value];
  }

  if ((type === undefined || type === 'n') && isGood.test(value)) {
    return String(Number(value));
  }

  throw new Error(`A cell of another kind: ${type} "${inside}"`);
}

// The files of 2024 also have the places of the regions, such as 3.1628.
export function readSheet(bytes, { sheet: number = 1, hasPlaces = false } = {}) {
  const files = unzipSync(bytes);
  const shared = [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<si>(.*?)<\/si>/gs)].map(([, xml]) =>
    textsIn(xml),
  );
  const sheet = strFromU8(files[`xl/worksheets/sheet${number}.xml`]);

  const isGood = hasPlaces ? /^-?\d+(\.\d+)?(E-\d+)?$/ : /^\d+(\.0)?$/;

  return [...sheet.matchAll(/<row [^>]*?(?:\/>|>(.*?)<\/row>)/gs)].map(([, cells = '']) => {
    const row = [];

    for (const [, attributes, inside = ''] of cells.matchAll(/<c ([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      const column = attributes.match(/\br="([A-Z]+)\d+"/)?.[1];

      row[columnOf(column ?? '')] = valueOf(attributes.match(/\bt="(\w+)"/)?.[1], inside, shared, isGood);
    }

    return Array.from(row, (value) => (value ?? '').trim());
  });
}
