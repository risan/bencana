import { regions } from '../../lib/data.js';
import { FIRST_QUAKE_YEAR, quakes } from '../../lib/earthquakes.js';
import { packQuakes } from '../../lib/timelapse.js';

// For the animated map only. Other sites can use earthquakes.csv.
export const GET = () =>
  new Response(
    JSON.stringify(packQuakes(quakes, FIRST_QUAKE_YEAR, (code) => regions.find((region) => region.code === code).name)),
  );
