// The JSON files, at build time.
import {
  correctionsIn,
  doubtsIn,
  FIRST_YEAR,
  isProvince,
  LAST_HOMES_YEAR,
  LAST_YEAR,
  numbersOf,
  recordsIn,
  regions,
  years,
} from './data.js';
import { sumOf } from './disasters.js';
import { formatNumber } from './format.js';
import { LOCALES, localizeHref } from './i18n.js';
import * as m from '../paraglide/messages.js';

// The columns of BNPB, and then the two numbers of the site. Those are other ones where `corrected` is true.
function yearOf({ code }, year) {
  const { victims, homes } = numbersOf(code, year);

  return {
    ...recordsIn(code, year),
    victims,
    homes,
    corrected: correctionsIn(code).some((item) => item.year === year),
    doubtful: doubtsIn(code).some((item) => item.year === year),
  };
}

const ofAll = (list, year) => Object.fromEntries(list.map((region) => [region.code, yearOf(region, year)]));

export const yearJson = (year) => ({
  year,
  provinces: ofAll(regions.filter(isProvince), year),
  regencies: ofAll(
    regions.filter((region) => !isProvince(region)),
    year,
  ),
});

export const regionJson = (region) => ({
  code: region.code,
  name: region.name,
  type: region.type,
  province: region.province,
  population: region.population,
  years: Object.fromEntries(years.map((year) => [year, yearOf(region, year)])),
});

export const totalOf = (code) => sumOf(years.map((year) => numbersOf(code, year)));

// A number that ends before the others says so.
export const periodLabel = (label, end = LAST_YEAR, locale) =>
  end === LAST_YEAR ? label : `${label}, ${m.period({ start: FIRST_YEAR, end }, { locale })}`;

const ORIGIN = 'https://bencana.risanb.com';
const inEach = (textOf) => Object.fromEntries(LOCALES.map((locale) => [locale, textOf(locale)]));

// What Wilayah ID shows on its page of this region. All sites that it opens have this form, with ready texts.
export function doorJson(region) {
  const total = totalOf(region.code);

  return {
    code: region.code,
    url: inEach((locale) => ORIGIN + localizeHref(`/daerah/${region.slug}/`, locale)),
    note: inEach((locale) => m.door_note({ start: FIRST_YEAR, end: LAST_YEAR }, { locale })),
    figures: [
      [m.measure_victims, total.victims],
      [m.measure_homes, total.homes, LAST_HOMES_YEAR],
    ].map(([label, value, end]) => ({
      label: inEach((locale) => periodLabel(label({}, { locale }), end, locale)),
      value: inEach((locale) => formatNumber(value, locale)),
    })),
  };
}
