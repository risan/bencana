// The earthquakes of the animated map. The build packs them into one small file, and the browser unpacks it.
// Time is counted in months since January of the first year, so that every year is equally wide.
const DAY_MS = 24 * 60 * 60 * 1000;
const JAKARTA_MS = 7 * 60 * 60 * 1000;

const firstDay = (year) => Date.UTC(year, 0, 1) / DAY_MS;

function monthOf(day, firstYear) {
  const date = new Date(day * DAY_MS);

  return (date.getUTCFullYear() - firstYear) * 12 + date.getUTCMonth() + (date.getUTCDate() - 1) / 31;
}

// Lists of whole numbers, and days as the difference with the one before: a quarter of the size of a list of objects.
export function packQuakes(quakes, firstYear) {
  const places = [...new Set(quakes.map(({ near }) => near[0].code))];
  const days = quakes.map(({ time }) => Math.floor((time.getTime() + JAKARTA_MS) / DAY_MS) - firstDay(firstYear));

  return {
    firstYear,
    places,
    days: days.map((day, index) => day - (days[index - 1] ?? 0)),
    lats: quakes.map(({ lat }) => Math.round(lat * 100)),
    lngs: quakes.map(({ lng }) => Math.round(lng * 100)),
    depths: quakes.map(({ depth }) => depth),
    magnitudes: quakes.map(({ magnitude }) => Math.round(magnitude * 100)),
    nearest: quakes.map(({ near }) => places.indexOf(near[0].code)),
  };
}

// `date` is the day in Jakarta, at midnight UTC.
export function unpackQuakes({ firstYear, places, days, lats, lngs, depths, magnitudes, nearest }) {
  let day = firstDay(firstYear);

  return days.map((step, index) => {
    day += step;

    return {
      date: new Date(day * DAY_MS),
      month: monthOf(day, firstYear),
      lat: lats[index] / 100,
      lng: lngs[index] / 100,
      depth: depths[index],
      magnitude: magnitudes[index] / 100,
      code: places[nearest[index]],
    };
  });
}

// How many of the earthquakes were before this moment.
export function countAt(quakes, month) {
  let low = 0;
  let high = quakes.length;

  while (low < high) {
    const middle = (low + high) >> 1;

    if (quakes[middle].month < month) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  return low;
}

export function strongestOfYear(quakes, month) {
  let strongest;

  for (const quake of quakes.slice(countAt(quakes, month - 12), countAt(quakes, month))) {
    if (!strongest || quake.magnitude >= strongest.magnitude) {
      strongest = quake;
    }
  }

  return strongest;
}
