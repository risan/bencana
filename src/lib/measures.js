// What the map can show. Runs both at build time and in the browser.
import { formatRupiah, formatShare, formatShort } from './format.js';

// We know only the population of December 2024, so an amount per person makes no sense for older years.
export const FIRST_YEAR_PER_PERSON = 2023;

// `limits` are the borders between the colours, and `short` writes them in the legend: for cities and regencies, and for provinces.
export const MEASURES = {
  staff: {
    field: 'staff_share',
    format: formatShare,
    short: formatShare,
    limits: { kota: [0.2, 0.3, 0.4, 0.5], provinsi: [0.2, 0.3, 0.4] },
  },
  own: {
    field: 'own_share',
    format: formatShare,
    short: formatShare,
    limits: { kota: [0.05, 0.1, 0.2, 0.4], provinsi: [0.2, 0.3, 0.4, 0.5] },
  },
  capital: {
    field: 'capital_share',
    format: formatShare,
    short: formatShare,
    limits: { kota: [0.05, 0.1, 0.15, 0.2], provinsi: [0.05, 0.1, 0.15, 0.2] },
  },
  person: {
    field: 'spending_per_person',
    format: formatRupiah,
    short: formatShort,
    limits: { kota: [2e6, 3e6, 5e6, 10e6], provinsi: [1e6, 1.5e6, 2e6, 4e6] },
  },
};
export const measuresOf = (year) =>
  Object.keys(MEASURES).filter((id) => id !== 'person' || year >= FIRST_YEAR_PER_PERSON);
