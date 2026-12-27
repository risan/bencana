// What the map and the pages count. Runs both at build time and in the browser.

// Every year together.
export const ALL_YEARS = 'semua';

// The limits are the borders between the colours of the map: for cities and regencies, and for provinces.
export const MEASURES = {
  victims: {
    limits: {
      kota: { one: [1, 5, 20, 100], all: [1, 10, 50, 200] },
      provinsi: { one: [1, 10, 50, 200], all: [50, 200, 500, 1000] },
    },
  },
  homes: {
    limits: {
      kota: { one: [1, 50, 500, 2000], all: [100, 500, 2000, 10_000] },
      provinsi: { one: [50, 500, 2000, 10_000], all: [1000, 5000, 10_000, 50_000] },
    },
  },
};

const FIELDS = ['victims', 'injured', 'homes', 'light'];

// Without the doubtful numbers, which are null.
export const sumOf = (items) =>
  Object.fromEntries(FIELDS.map((field) => [field, items.reduce((sum, item) => sum + (item[field] ?? 0), 0)]));

// The place of each value in a sorted list. Equal values share a place, and the next one skips it: 1, 2, 2, 4.
export const ranksOf = (sorted) => sorted.map((value) => sorted.indexOf(value) + 1);
