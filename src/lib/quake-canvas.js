// Draws the earthquakes on a map. Runs in the browser.
import { countAt } from './timelapse.js';

// A little more than the box of scrapers/earthquakes.js, so that every earthquake has a place on the map.
export const VIEW = { west: 91.4, east: 145, south: -14.4, north: 9.4 };
export const ASPECT = (VIEW.east - VIEW.west) / (VIEW.north - VIEW.south);

// One hue: the closer to the ground, the stronger the colour. The steps are those of seismologists, in km.
const DEPTHS = [70, 300];
export const DEPTH_TEXTS = ['< 70 km', '70–299 km', '≥ 300 km'];
export const DEPTH_COLORS = {
  light: ['#8a330c', '#bf6426', '#d9935c'],
  dark: ['#ffc79c', '#e08345', '#a35a26'],
};
export const depthStep = (depth) => DEPTHS.filter((from) => depth >= from).length;

const FLASH_MS = 500;
const RING_MS = 1400;
const RING_MAGNITUDE = 6.5;
const lifeOf = ({ magnitude }) => (magnitude >= RING_MAGNITUDE ? RING_MS : FLASH_MS);

// Twice as wide for each magnitude. On a small screen all are smaller.
export const radiusOf = (magnitude, width) => 1.4 * 2 ** (magnitude - 5) * Math.min(1, Math.max(0.4, width / 1200));

const placeOf = ({ lng, lat }, width) => ({
  x: ((lng - VIEW.west) / (VIEW.east - VIEW.west)) * width,
  y: ((VIEW.north - lat) / (VIEW.north - VIEW.south)) * (width / ASPECT),
});

// A finger or a pointer does not need to hit a small dot exactly.
const REACH = 3;

// The circle around the point whose centre is the closest. Only without one, a dot beside the point.
export function quakeAt(quakes, { x, y }, width) {
  let best;

  for (const quake of quakes) {
    const place = placeOf(quake, width);
    const radius = radiusOf(quake.magnitude, width);
    const distance = Math.hypot(place.x - x, place.y - y);
    const isInside = distance <= radius;

    if (distance <= radius + REACH && (!best || (isInside === best.isInside ? distance < best.distance : isInside))) {
      best = { quake, ...place, distance, isInside };
    }
  }

  return best;
}

export function createQuakeCanvas(canvas, { shapes, quakes }) {
  const context = canvas.getContext('2d');
  const land = document.createElement('canvas').getContext('2d');
  // The earthquakes that already happened stay in this picture, so that a frame only draws the new ones.
  const past = document.createElement('canvas').getContext('2d');
  let pastCount = 0;
  let width = 0;
  let height = 0;
  let theme = 'light';
  let ink = '';

  const colorOf = (depth) => DEPTH_COLORS[theme][depthStep(depth)];

  function circle(target, quake, radius) {
    const { x, y } = placeOf(quake, width);

    target.beginPath();
    target.arc(x, y, radius, 0, Math.PI * 2);
  }

  function drawLand() {
    const style = getComputedStyle(canvas);

    ink = style.getPropertyValue('--ink');
    land.clearRect(0, 0, width, height);
    land.fillStyle = style.getPropertyValue('--land');
    land.strokeStyle = style.getPropertyValue('--rule-strong');
    land.lineWidth = 0.75;
    land.beginPath();

    for (const { geometry } of shapes) {
      for (const polygon of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) {
        for (const ring of polygon) {
          for (const [index, [lng, lat]] of ring.entries()) {
            const { x, y } = placeOf({ lng, lat }, width);

            land[index ? 'lineTo' : 'moveTo'](x, y);
          }

          land.closePath();
        }
      }
    }

    land.fill('evenodd');
    land.stroke();
  }

  function drawPast(count) {
    if (count < pastCount) {
      past.clearRect(0, 0, width, height);
      pastCount = 0;
    }

    for (; pastCount < count; pastCount += 1) {
      const quake = quakes[pastCount];

      past.fillStyle = colorOf(quake.depth);
      past.strokeStyle = past.fillStyle;
      past.globalAlpha = quake.magnitude >= 7 ? 0.25 : 0.45;
      circle(past, quake, radiusOf(quake.magnitude, width));
      past.fill();

      if (quake.magnitude >= 7) {
        past.globalAlpha = 0.9;
        past.stroke();
      }
    }
  }

  // `flashes` has the earthquakes that just happened: { quake, start }.
  function draw({ month, flashes = [], marked, now = 0 }) {
    drawPast(countAt(quakes, month));
    context.clearRect(0, 0, width, height);
    context.drawImage(land.canvas, 0, 0, width, height);
    context.drawImage(past.canvas, 0, 0, width, height);

    for (const { quake, start } of flashes) {
      const age = Math.min(1, Math.max(0, (now - start) / lifeOf(quake)));
      const radius = radiusOf(quake.magnitude, width);

      context.fillStyle = colorOf(quake.depth);
      context.strokeStyle = context.fillStyle;
      context.globalAlpha = 1 - age;

      if (quake.magnitude >= RING_MAGNITUDE) {
        context.lineWidth = 2;
        circle(context, quake, radius + age * (radius * 2 + 12));
        context.stroke();
      } else {
        circle(context, quake, radius + (1 - age) * 2);
        context.fill();
      }
    }

    context.globalAlpha = 1;

    if (marked) {
      context.strokeStyle = ink;
      context.lineWidth = 1.5;
      circle(context, marked, radiusOf(marked.magnitude, width) + 2);
      context.stroke();
    }
  }

  return {
    draw,
    isOver: ({ quake, start }, now) => now - start >= lifeOf(quake),

    // The size or the theme changed.
    reset(newTheme) {
      const scale = window.devicePixelRatio || 1;

      theme = newTheme;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      pastCount = 0;

      for (const target of [context, land, past]) {
        target.canvas.width = Math.round(width * scale);
        target.canvas.height = Math.round(height * scale);
        target.setTransform(scale, 0, 0, scale, 0, 0);
      }

      drawLand();
    },
  };
}
