<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { loadBorders } from '../lib/borders.js';
import { formatNumber } from '../lib/format.js';
import { intlLocale } from '../lib/i18n.js';
import { icon } from '../lib/icons.js';
import { ASPECT, createQuakeCanvas, DEPTH_COLORS, DEPTH_TEXTS, quakeAt, radiusOf } from '../lib/quake-canvas.js';
import { countAt, countsByYear, playTo, strongestOfYear, unpackQuakes } from '../lib/timelapse.js';

const { labels } = defineProps({ labels: { type: Object, required: true } });

const MONTHS_PER_SECOND = 10;
const WAIT_MS = 1500;
const LOAD_MS = 20_000;
const MAGNITUDES = [5, 6, 7, 8, 9];

const { locale } = labels;
const dateOf = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeZone: 'UTC' });
const monthYear = new Intl.DateTimeFormat(intlLocale(locale), { month: 'short', year: 'numeric', timeZone: 'UTC' });
const magnitudeOf = new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const canvas = ref(null);
const firstYear = ref(0);
const quakes = shallowRef([]);
// The moment on the map, in months since the first year. At 1, all of the first January happened.
const month = ref(0);
const isPlaying = ref(false);
const hasFailed = ref(false);
const theme = ref('light');
const width = ref(1200);
const tip = shallowRef(null);

const isReady = computed(() => quakes.value.length > 0);
const counts = computed(() => (isReady.value ? countsByYear(quakes.value) : []));
const length = computed(() => counts.value.length * 12);
// The last month with an earthquake. The rest of that year has bars, but cannot be chosen.
const end = computed(() => (isReady.value ? Math.floor(quakes.value.at(-1).month) + 1 : 1));
const most = computed(() => Math.max(...counts.value));
const bars = computed(() =>
  counts.value.map((value, index) => `M${index + 0.1} 1V${(1 - value / most.value).toFixed(3)}h.8V1z`).join(''),
);
const barsText = computed(() =>
  labels.bars
    .replace('{year}', firstYear.value + counts.value.indexOf(most.value))
    .replace('{count}', formatNumber(most.value, locale)),
);
const decades = computed(() =>
  counts.value.map((_, index) => firstYear.value + index).filter((year) => year % 10 === 0),
);
const count = computed(() => countAt(quakes.value, month.value));
const strongest = computed(() => strongestOfYear(quakes.value, month.value));
const shownMonth = computed(() =>
  isReady.value ? monthYear.format(Date.UTC(firstYear.value, Math.max(1, Math.ceil(month.value)) - 1, 1)) : '–',
);
const textOf = ({ magnitude, date, place }) => ({
  title: `M ${magnitudeOf.format(magnitude)}`,
  rest: `${dateOf.format(date)}, ${labels.near.replace('{name}', place)}`,
});

let map;
let observer;
let darkMode;
let request;
let frame;
let last = 0;
let waitsUntil = 0;
let flashes = [];

const draw = (now = 0) => map?.draw({ month: month.value, flashes, marked: strongest.value, now });

function reset() {
  theme.value = document.documentElement.dataset.theme ?? (darkMode.matches ? 'dark' : 'light');
  width.value = canvas.value.clientWidth;
  tip.value = null;
  map?.reset(theme.value);
  draw(performance.now());
}

function stop() {
  cancelAnimationFrame(frame);
  isPlaying.value = false;
  tip.value = null;
  waitsUntil = 0;
  flashes = [];
}

function step(now) {
  // A tab in the background gets no frames, and goes on where it stopped.
  const passed = Math.min(100, now - last);

  last = now;

  if (isPlaying.value && now >= waitsUntil) {
    const before = count.value;
    const next = playTo(
      quakes.value,
      month.value,
      Math.min(end.value, month.value + (passed / 1000) * MONTHS_PER_SECOND),
    );

    month.value = next.month;

    if (next.waits) {
      waitsUntil = now + WAIT_MS;
    }

    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      flashes.push(...quakes.value.slice(before, count.value).map((quake) => ({ quake, start: now })));
    }

    if (month.value >= end.value) {
      isPlaying.value = false;
    }
  }

  flashes = flashes.filter((flash) => !map.isOver(flash, now));
  draw(now);

  if (isPlaying.value || flashes.length) {
    frame = requestAnimationFrame(step);
  }
}

function toggle() {
  const starts = !isPlaying.value;

  stop();

  if (starts) {
    isPlaying.value = true;
    month.value = month.value >= end.value ? 0 : month.value;
    last = performance.now();
    frame = requestAnimationFrame(step);
  } else {
    // To the end of the month on the slider, so that a month always has the same earthquakes.
    month.value = Math.ceil(month.value);
    draw();
  }
}

function moveTo(event) {
  stop();
  month.value = Number(event.target.value);
  draw();
}

function point(event) {
  const box = canvas.value.getBoundingClientRect();
  const place = { x: event.clientX - box.left, y: event.clientY - box.top };

  tip.value = quakeAt(quakes.value.slice(0, count.value), place, width.value) ?? null;
}

// A finger that moves scrolls the page. Only its tap, which is a click, points at an earthquake.
function hover(event) {
  if (event.pointerType !== 'touch') {
    point(event);
  }
}

// After a tap, the finger leaves too, and the text must stay.
function leave(event) {
  if (event.pointerType !== 'touch') {
    tip.value = null;
  }
}

async function load() {
  hasFailed.value = false;
  // Not AbortSignal.timeout(), which older phones do not have.
  const attempt = new AbortController();
  const { signal } = attempt;
  const timer = setTimeout(() => attempt.abort(), LOAD_MS);

  request = attempt;

  try {
    const loadQuakes = async () => {
      const response = await fetch('/gempa/timelapse.json', { signal });

      if (!response.ok) {
        throw new Error(`Earthquakes: ${response.status}`);
      }

      return response.json();
    };
    const [shapes, packed] = await Promise.all([loadBorders('provinces', signal), loadQuakes()]);

    firstYear.value = packed.firstYear;
    quakes.value = unpackQuakes(packed);
    month.value = end.value;
    map = createQuakeCanvas(canvas.value, { shapes, quakes: quakes.value });
    reset();
  } catch (error) {
    console.warn(error);
    hasFailed.value = true;
    // When one of the two fails, the other one must not go on.
    attempt.abort();
  } finally {
    clearTimeout(timer);
  }
}

onMounted(() => {
  darkMode = matchMedia('(prefers-color-scheme: dark)');
  darkMode.addEventListener('change', reset);
  window.addEventListener('themechange', reset);
  observer = new ResizeObserver(reset);
  observer.observe(canvas.value);
  load();
});
onBeforeUnmount(() => {
  stop();
  request?.abort();
  darkMode?.removeEventListener('change', reset);
  window.removeEventListener('themechange', reset);
  observer?.disconnect();
});
</script>

<template>
  <div class="timelapse">
    <div class="timelapse-map" :style="{ aspectRatio: ASPECT }">
      <canvas
        ref="canvas"
        role="img"
        :aria-label="labels.map"
        @pointermove="hover"
        @click="point"
        @pointerleave="leave"
      ></canvas>
      <p v-if="hasFailed" class="timelapse-failed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="load">{{ labels.retry }}</button>
      </p>
      <p
        v-if="tip"
        class="timelapse-tip"
        :style="{
          left: `${tip.x}px`,
          top: `${tip.y}px`,
          transform: `translate(${(-100 * tip.x) / width}%, ${tip.y > width / ASPECT / 2 ? 'calc(-100% - 12px)' : '12px'})`,
        }"
      >
        <strong>{{ textOf(tip.quake).title }}</strong>
        <span>{{ textOf(tip.quake).rest }}</span>
        <span>{{ labels.depth }} {{ tip.quake.depth }} km</span>
      </p>
    </div>
    <div class="timelapse-bar">
      <button class="btn btn-primary" type="button" :disabled="!isReady" @click="toggle">
        <span class="timelapse-icon" v-html="icon(isPlaying ? 'pause' : 'play', { size: 14 })"></span>
        {{ isPlaying ? labels.pause : labels.play }}
      </button>
      <strong class="timelapse-month">{{ shownMonth }}</strong>
      <dl>
        <div>
          <dt>{{ labels.count }}</dt>
          <dd>{{ isReady ? formatNumber(count, locale) : '–' }}</dd>
        </div>
        <div>
          <dt>{{ labels.strongest }}</dt>
          <dd v-if="strongest">{{ textOf(strongest).title }} <span>{{ textOf(strongest).rest }}</span></dd>
          <dd v-else>–</dd>
        </div>
      </dl>
    </div>
    <div class="timelapse-years">
      <svg v-if="isReady" :viewBox="`0 0 ${counts.length} 1`" preserveAspectRatio="none" aria-hidden="true">
        <path :d="bars" />
        <path class="is-past" :d="bars" :style="{ clipPath: `inset(0 ${100 - (month / length) * 100}% 0 0)` }" />
      </svg>
      <input
        type="range"
        min="1"
        :max="end"
        :value="Math.ceil(month)"
        :disabled="!isReady"
        :style="{ left: `${100 / (length || 1)}%`, width: `${((end - 1) / (length || 1)) * 100}%` }"
        :aria-label="labels.month"
        :aria-valuetext="shownMonth"
        @input="moveTo"
      />
    </div>
    <div class="timelapse-axis" aria-hidden="true">
      <span
        v-for="year in decades"
        :key="year"
        :style="{ left: `${((year - firstYear + 0.5) / counts.length) * 100}%` }"
        >{{ year }}</span
      >
    </div>
    <div class="timelapse-legend">
      <p><template v-if="isReady">{{ barsText }}</template></p>
      <p>
        <span>{{ labels.magnitude }}</span>
        <span v-for="size in MAGNITUDES" :key="size"
          ><i
            class="is-size"
            :style="{ width: `${radiusOf(size, width) * 2}px`, height: `${radiusOf(size, width) * 2}px` }"
          ></i
          >{{ size }}</span
        >
      </p>
      <p>
        <span>{{ labels.depth }}</span>
        <span v-for="(text, index) in DEPTH_TEXTS" :key="text"
          ><i :style="{ background: DEPTH_COLORS[theme][index] }"></i>{{ text }}</span
        >
      </p>
    </div>
  </div>
</template>

<style scoped>
.timelapse {
  border: 1px solid var(--rule);
  border-radius: var(--r-2);
  background: var(--surface);
}
.timelapse-map {
  position: relative;
  border-bottom: 1px solid var(--rule);
}
canvas {
  --land: var(--rule);

  display: block;
  width: 100%;
  height: 100%;
  touch-action: manipulation;
}
.timelapse-failed {
  position: absolute;
  inset: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-3);
  align-content: center;
  align-items: center;
  justify-content: center;
}
/* It moves left by the part of the map that is left of the point, so it never sticks out. */
.timelapse-tip {
  position: absolute;
  z-index: 1;
  display: grid;
  width: max-content;
  max-width: 220px;
  padding: var(--s-3) 10px;
  border: 1px solid var(--rule-strong);
  border-radius: var(--r-2);
  background: var(--surface);
  box-shadow: var(--shadow-pop);
  color: var(--ink-2);
  font-size: var(--fs-xs);
  pointer-events: none;
}
.timelapse-tip strong {
  color: var(--ink);
  font-size: var(--fs-base);
}
.timelapse-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-3) var(--s-5);
  align-items: center;
  padding: var(--s-4) var(--s-4) var(--s-3);
}
.timelapse-bar .btn {
  min-width: 88px;
}
.timelapse-icon {
  display: inline-flex;
}
.timelapse-month {
  min-width: 5.2em;
  font-size: var(--fs-lg);
  line-height: var(--lh-title);
}
dl {
  display: flex;
  flex: 1;
  gap: var(--s-5);
  margin: 0;
}
dl > div:first-child {
  min-width: 8em;
}
dt {
  color: var(--muted);
  font-size: var(--fs-xs);
}
dd {
  margin: 0;
  font-weight: var(--fw-strong);
}
dd span {
  margin-left: var(--s-2);
  font-weight: var(--fw-body);
}
.timelapse-years {
  position: relative;
  height: 56px;
  margin: 0 var(--s-4);
  border-bottom: 1px solid var(--rule-strong);
}
.timelapse-years svg {
  display: block;
  width: 100%;
  height: 100%;
  fill: var(--rule-strong);
}
.timelapse-years .is-past {
  fill: var(--accent);
}
/* The bars are the track. Only the thumb is visible: a line at the month. */
input {
  position: absolute;
  top: 0;
  height: 100%;
  margin: 0;
  background: none;
  appearance: none;
  cursor: pointer;
  touch-action: pan-y;
}
input::-webkit-slider-thumb {
  width: 3px;
  height: 56px;
  border-radius: var(--r-1);
  background: var(--ink);
  appearance: none;
}
input::-moz-range-thumb {
  width: 3px;
  height: 56px;
  border: 0;
  border-radius: var(--r-1);
  background: var(--ink);
}
.timelapse-axis {
  position: relative;
  height: 1.5em;
  margin: 0 var(--s-4);
  color: var(--muted);
  font-size: var(--fs-xs);
}
.timelapse-axis span {
  position: absolute;
  transform: translateX(-50%);
}
.timelapse-legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2) var(--s-6);
  align-items: center;
  padding: var(--s-3) var(--s-4);
  border-top: 1px solid var(--rule);
  color: var(--muted);
  font-size: var(--fs-xs);
}
.timelapse-legend p:first-child {
  flex: 1 1 auto;
}
.timelapse-legend p {
  display: flex;
  gap: var(--s-3);
  align-items: center;
}
.timelapse-legend p span {
  display: inline-flex;
  gap: var(--s-2);
  align-items: center;
}
i {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
i.is-size {
  border: 1px solid var(--muted);
}
@media (max-width: 719px) {
  .timelapse-bar dl {
    flex-basis: 100%;
  }
  /* Two lines, so that the bars below do not jump. */
  dl > div:last-child {
    min-height: 5em;
  }
  dd span {
    display: block;
    margin-left: 0;
  }
}
</style>
