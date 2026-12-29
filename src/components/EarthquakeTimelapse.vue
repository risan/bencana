<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { formatNumber } from '../lib/format.js';
import { intlLocale } from '../lib/i18n.js';
import { icon } from '../lib/icons.js';
import { ASPECT, createQuakeCanvas, DEPTH_COLORS, radiusOf } from '../lib/quake-canvas.js';
import { countAt, strongestOfYear, unpackQuakes } from '../lib/timelapse.js';

const { firstYear, counts, names, labels } = defineProps({
  firstYear: { type: Number, required: true },
  // The number of earthquakes of each year.
  counts: { type: Array, required: true },
  // The names of the regions by code.
  names: { type: Object, required: true },
  labels: { type: Object, required: true },
});

const MONTHS_PER_SECOND = 10;
// The map waits here for a moment, because these are the ones that people remember.
const GREAT = 8;
const GREAT_MS = 1500;
const DEPTH_TEXTS = ['< 70 km', '70–300 km', '> 300 km'];
const MAGNITUDES = [5, 6, 7, 8, 9];

const { locale } = labels;
const dateOf = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeZone: 'UTC' });
const monthYear = new Intl.DateTimeFormat(intlLocale(locale), { month: 'short', year: 'numeric', timeZone: 'UTC' });
const magnitudeOf = new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const length = counts.length * 12;
const most = Math.max(...counts);
const bars = counts.map((count, index) => `M${index + 0.1} 1V${(1 - count / most).toFixed(3)}h.8V1z`).join('');
const decades = counts.map((_, index) => firstYear + index).filter((year) => year % 10 === 0);
const barsText = labels.bars
  .replace('{year}', firstYear + counts.indexOf(most))
  .replace('{count}', formatNumber(most, locale));

const canvas = ref(null);
const quakes = shallowRef([]);
const month = ref(length);
const isPlaying = ref(false);
const hasFailed = ref(false);
const theme = ref('light');
const width = ref(1200);
const tip = shallowRef(null);

// The last month with an earthquake. The rest of this year is still to come.
const end = computed(() => (quakes.value.length ? Math.floor(quakes.value.at(-1).month) + 1 : length));
const count = computed(() => countAt(quakes.value, month.value));
const strongest = computed(() => strongestOfYear(quakes.value, month.value));
const shownMonth = computed(() => monthYear.format(Date.UTC(firstYear, Math.max(0, Math.ceil(month.value) - 1), 1)));
const textOf = ({ magnitude, date, code }) => ({
  title: `M ${magnitudeOf.format(magnitude)}`,
  rest: `${dateOf.format(date)}, ${labels.near.replace('{name}', names[code])}`,
});

let map;
let observer;
let darkMode;
let frame;
let last = 0;
let heldUntil = 0;
let flashes = [];

const draw = (now) => map?.draw({ month: month.value, flashes, marked: strongest.value, now });

function reset() {
  theme.value = document.documentElement.dataset.theme ?? (darkMode.matches ? 'dark' : 'light');
  width.value = canvas.value.clientWidth;
  tip.value = null;
  map?.reset(theme.value);
  draw(performance.now());
}

function step(now) {
  // A tab in the background gets no frames, and goes on where it stopped.
  const passed = Math.min(100, now - last);

  last = now;

  if (isPlaying.value && now >= heldUntil) {
    const before = count.value;
    let next = Math.min(end.value, month.value + (passed / 1000) * MONTHS_PER_SECOND);
    const fresh = quakes.value.slice(before, countAt(quakes.value, next));
    const great = fresh.findIndex(({ magnitude }) => magnitude >= GREAT);

    if (great >= 0) {
      fresh.length = great + 1;
      next = fresh[great].month + 0.001;
      heldUntil = now + GREAT_MS;
    }

    month.value = next;

    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      flashes.push(...fresh.map((quake) => ({ quake, start: now })));
    }

    if (next === end.value) {
      isPlaying.value = false;
    }
  }

  flashes = flashes.filter((flash) => !map.isOver(flash, now));
  draw(now);
  frame = isPlaying.value || flashes.length ? requestAnimationFrame(step) : undefined;
}

function toggle() {
  isPlaying.value = !isPlaying.value;
  tip.value = null;

  if (isPlaying.value && month.value >= end.value) {
    month.value = 0;
  }

  if (isPlaying.value && frame === undefined) {
    last = performance.now();
    frame = requestAnimationFrame(step);
  }
}

function moveTo(event) {
  isPlaying.value = false;
  flashes = [];
  tip.value = null;
  month.value = Math.min(end.value, Number(event.target.value));
  // The months that are still to come cannot be chosen.
  event.target.value = month.value;
  draw(performance.now());
}

function point(event) {
  const box = canvas.value.getBoundingClientRect();

  tip.value = map?.find({ x: event.clientX - box.left, y: event.clientY - box.top }, month.value) ?? null;
}

async function load() {
  hasFailed.value = false;

  try {
    const [{ loadBorders }, response] = await Promise.all([
      import('../lib/borders.js'),
      fetch('/gempa/timelapse.json'),
    ]);

    if (!response.ok) {
      throw new Error(`Earthquakes: ${response.status}`);
    }

    const [shapes, packed] = await Promise.all([loadBorders('provinces'), response.json()]);

    // The reader can leave the page before this.
    if (!canvas.value) {
      return;
    }

    quakes.value = unpackQuakes(packed);
    month.value = end.value;
    map = createQuakeCanvas(canvas.value, { shapes, quakes: quakes.value });
    reset();
  } catch (error) {
    console.warn(error);
    hasFailed.value = true;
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
  cancelAnimationFrame(frame);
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
        @pointermove="point"
        @pointerdown="point"
        @pointerleave="tip = null"
      ></canvas>
      <p v-if="hasFailed" class="timelapse-failed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="load">{{ labels.retry }}</button>
      </p>
      <p
        v-if="tip"
        :class="['timelapse-tip', { 'is-left': tip.x > width / 2, 'is-above': tip.y > width / ASPECT / 2 }]"
        :style="{ left: `${tip.x}px`, top: `${tip.y}px` }"
      >
        <strong>{{ textOf(tip.quake).title }}</strong>
        <span>{{ textOf(tip.quake).rest }}</span>
        <span>{{ labels.depth }} {{ tip.quake.depth }} km</span>
      </p>
    </div>
    <div class="timelapse-bar">
      <button class="btn btn-primary" type="button" :disabled="!quakes.length" @click="toggle">
        <span class="timelapse-icon" v-html="icon(isPlaying ? 'pause' : 'play', { size: 14 })"></span>
        {{ isPlaying ? labels.pause : labels.play }}
      </button>
      <strong class="timelapse-month">{{ shownMonth }}</strong>
      <dl>
        <div>
          <dt>{{ labels.count }}</dt>
          <dd>{{ quakes.length ? formatNumber(count, locale) : '–' }}</dd>
        </div>
        <div>
          <dt>{{ labels.strongest }}</dt>
          <dd v-if="strongest">{{ textOf(strongest).title }} <span>{{ textOf(strongest).rest }}</span></dd>
          <dd v-else>–</dd>
        </div>
      </dl>
    </div>
    <div class="timelapse-years">
      <svg :viewBox="`0 0 ${counts.length} 1`" preserveAspectRatio="none" aria-hidden="true">
        <path :d="bars" />
        <path class="is-past" :d="bars" :style="{ clipPath: `inset(0 ${100 - (month / length) * 100}% 0 0)` }" />
      </svg>
      <input
        type="range"
        min="0"
        :max="length"
        :value="Math.ceil(month)"
        :disabled="!quakes.length"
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
      <p>{{ barsText }}</p>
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
.timelapse-tip {
  position: absolute;
  z-index: 1;
  display: grid;
  width: max-content;
  max-width: 220px;
  margin: 10px;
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
.timelapse-tip.is-left {
  transform: translateX(calc(-100% - 20px));
}
.timelapse-tip.is-above {
  transform: translateY(calc(-100% - 20px));
}
.timelapse-tip.is-left.is-above {
  transform: translate(calc(-100% - 20px), calc(-100% - 20px));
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
  inset: 0;
  width: 100%;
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
