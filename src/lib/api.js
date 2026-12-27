// The JSON files, at build time.
import {
  doubtful,
  doubtfulIn,
  FIRST_YEAR,
  FIELDS,
  isProvince,
  LAST_YEAR,
  numbersOf,
  recordsOf,
  regions,
  years,
} from './data.js';
import { sumOf } from './disasters.js';
import { formatNumber } from './format.js';
import { LOCALES, localizeHref } from './i18n.js';
import * as m from '../paraglide/messages.js';

const cities = regions.filter((region) => !isProvince(region));

// The numbers of BNPB, also the doubtful ones: `doubtful` names those.
function recordsIn(region, year) {
  const codes = isProvince(region) ? cities.filter(({ provinceCode }) => provinceCode === region.code) : [region];
  const records = codes.map(({ code }) => recordsOf(code, year));

  return {
    ...Object.fromEntries(FIELDS.map((field) => [field, records.reduce((sum, record) => sum + record[field], 0)])),
    doubtful: doubtful
      .filter((item) => item.year === year && codes.some(({ code }) => code === item.code))
      .map(({ code, field }) => ({ code, field })),
  };
}

export const yearJson = (year) => ({
  year,
  regions: Object.fromEntries(regions.map((region) => [region.code, recordsIn(region, year)])),
});

export const regionJson = (region) => ({
  code: region.code,
  name: region.name,
  type: region.type,
  province: region.province,
  population: region.population,
  years: Object.fromEntries(years.map((year) => [year, recordsIn(region, year)])),
});

export const totalOf = (code) => sumOf(years.map((year) => numbersOf(code, year)));

const ORIGIN = 'https://bencana.risanb.com';
const inEach = (textOf) => Object.fromEntries(LOCALES.map((locale) => [locale, textOf(locale)]));

// What Wilayah ID shows on its page of this region. All sites that it opens have this form, with ready texts.
export function doorJson(region) {
  const total = totalOf(region.code);
  const period = { start: FIRST_YEAR, end: LAST_YEAR };
  const hasDoubts = doubtfulIn(region.code).length > 0;

  return {
    code: region.code,
    url: inEach((locale) => ORIGIN + localizeHref(`/daerah/${region.slug}/`, locale)),
    note: inEach((locale) => (hasDoubts ? m.door_note_doubtful(period, { locale }) : m.door_note(period, { locale }))),
    figures: [
      [m.measure_victims, total.victims],
      [m.measure_homes, total.homes],
    ].map(([label, value]) => ({
      label: inEach((locale) => label({}, { locale })),
      value: inEach((locale) => formatNumber(value, locale)),
    })),
  };
}
