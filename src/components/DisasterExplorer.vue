<script setup>
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { ALL_YEARS, MEASURES, ranksOf, sumOf } from '../lib/disasters.js';
import { formatNumber, formatShort } from '../lib/format.js';
import { rampColor, rampColors } from '../lib/map-colors.js';
import { tipSides, useMap } from '../lib/use-map.js';
import { useUrlState } from '../lib/use-url-state.js';
import SegFilter from './SegFilter.vue';
import SelectBox from './SelectBox.vue';
import '../styles/explorer.css';

const { regions, years, provinceYears, lastHomesYear, numbers, corrections, doubts, labels } = defineProps({
  // { code, name, province, href }
  regions: { type: Array, required: true },
  // Newest first.
  years: { type: Array, required: true },
  // Those of them that have numbers only for the provinces.
  provinceYears: { type: Array, required: true },
  // The years after it have no number of homes that can be compared.
  lastHomesYear: { type: Number, required: true },
  // By region, a list for each year with something: [year, victims, injured, homes].
  numbers: { type: Object, required: true },
  // The numbers that are not those of the source: { code, year, fields }.
  corrections: { type: Array, required: true },
  // The numbers of injured that may be wrong: { code, year }.
  doubts: { type: Array, required: true },
  labels: { type: Object, required: true },
});

const { locale } = labels;
const BORDERS = { kota: 'regencies', provinsi: 'provinces' };
const level = ref('kota');
const measure = ref('victims');
const year = ref(ALL_YEARS);
const selected = ref('');
const search = ref('');
const borders = shallowRef({});
// The levels whose borders did not load.
const failures = ref([]);
const hovered = ref(null);
const canvas = ref(null);
const list = ref(null);

const { theme, noMap } = useMap({
  canvas,
  scene: computed(() => scene.value),
  labels,
  onHover: hoverMap,
  onPick: pick,
});
const optionsOf = (names, texts) => names.map((value) => ({ value, label: texts[value] }));
const limits = computed(() => MEASURES[measure.value].limits[level.value][year.value === ALL_YEARS ? 'all' : 'one']);
const format = (value) => (value === null ? '–' : formatNumber(value, locale));
const shownYears = computed(() => years.filter((item) => measure.value !== 'homes' || item <= lastHomesYear));
const yearOptions = computed(() => [
  { value: ALL_YEARS, label: labels.allYears },
  ...shownYears.value.map((item) => ({ value: String(item), label: String(item) })),
]);
const isProvinceYear = computed(() => provinceYears.includes(Number(year.value)));
// The last year of the victims in "All": cities and regencies can end before the provinces.
const lastYear = computed(() => years.find((item) => level.value === 'provinsi' || !provinceYears.includes(item)));
const period = computed(() => {
  const end = measure.value === 'homes' ? lastHomesYear : lastYear.value;

  return year.value === ALL_YEARS ? `${years.at(-1)}–${end}` : year.value;
});
const failed = computed(() => !borders.value[level.value] && failures.value.includes(level.value));

const inPeriod = (of) => year.value === ALL_YEARS || String(of) === year.value;
const hasHomes = computed(() => year.value === ALL_YEARS || Number(year.value) <= lastHomesYear);

function factsOf(code) {
  const facts = sumOf(
    numbers[code].filter(([of]) => inPeriod(of)).map(([, victims, injured, homes]) => ({ victims, injured, homes })),
  );

  return hasHomes.value ? facts : { ...facts, homes: null };
}

// The homes of all years end before the victims.
const factLabel = (field) =>
  year.value === ALL_YEARS
    ? `${labels.facts[field]}, ${years.at(-1)}–${field === 'homes' ? lastHomesYear : lastYear.value}`
    : labels.facts[field];
const isDoubtful = (code) => doubts.some((item) => item.code.startsWith(code) && inPeriod(item.year));
const correctedOf = (code) =>
  corrections
    .filter((item) => item.code.startsWith(code) && item.fields.includes(measure.value) && inPeriod(item.year))
    .map((item) => item.year);

const isOfLevel = (code, name) => code.includes('.') === (name === 'kota');

// All regions of the level with their rank, the most first.
const ranked = computed(() => {
  const all = regions
    .filter(({ code }) => isOfLevel(code, level.value))
    .map((region) => {
      const facts = factsOf(region.code);

      return { ...region, facts, value: facts[measure.value], corrected: correctedOf(region.code) };
    })
    .sort((a, b) => b.value - a.value);
  const ranks = ranksOf(all.map(({ value }) => value));

  return all.map((region, index) => ({ ...region, rank: region.value ? ranks[index] : null }));
});
const total = computed(() => sumOf(ranked.value.map(({ facts }) => facts))[measure.value]);
const rows = computed(() => {
  const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);

  return ranked.value.filter(({ name, province }) => {
    const text = `${name} ${province}`.toLowerCase();

    return words.every((word) => text.includes(word));
  });
});
const scene = computed(() => ({
  hasDots: false,
  shapes: borders.value[level.value] ?? [],
  colors: Object.fromEntries(
    ranked.value.map(({ code, value }) => [code, rampColor(value, limits.value, theme.value)]),
  ),
  cities: [],
  selected: selected.value,
}));
const legend = computed(() =>
  rampColors(limits.value, theme.value).map((color, index) => ({
    color,
    text: index ? formatShort(limits.value[index - 1], locale) : '',
  })),
);

const loading = new Set();

async function loadBorders() {
  const wanted = level.value;

  if (borders.value[wanted] || loading.has(wanted)) {
    return;
  }

  loading.add(wanted);
  failures.value = failures.value.filter((name) => name !== wanted);

  try {
    const { loadBorders: load } = await import('../lib/borders.js');
    const shapes = await load(BORDERS[wanted]);

    borders.value = { ...borders.value, [wanted]: shapes };
  } catch (error) {
    console.warn(error);
    failures.value = [...failures.value, wanted];
  } finally {
    loading.delete(wanted);
  }
}

const target = computed(() => ranked.value.find(({ code }) => code === hovered.value?.code));

function hoverMap(code, point) {
  if (!code) {
    hovered.value = null;

    return;
  }

  hovered.value = { code, sides: tipSides(point, canvas.value), x: point.x, y: point.y };
}

function pick(code) {
  hovered.value = null;

  const isKnown = ranked.value.some((region) => region.code === code);

  selected.value = isKnown ? code : '';

  if (isKnown && !rows.value.some((region) => region.code === code)) {
    search.value = '';
  }

  showSelected();
}

function toggle(code) {
  selected.value = code === selected.value ? '' : code;
  showSelected();
}

const inLevel = () => ranked.value.map(({ code }) => code);
// A link is read before the watchers run, so its region must be one of the level that they will set.
function allowedSelection() {
  const isForced = isProvinceYear.value && shownYears.value.includes(Number(year.value));
  const name = isForced ? 'provinsi' : level.value;

  return regions.map(({ code }) => code).filter((code) => isOfLevel(code, name));
}

useUrlState({
  tahun: { state: year, allowed: () => years.map(String), initial: () => ALL_YEARS },
  tingkat: { state: level, allowed: () => Object.keys(BORDERS), initial: () => 'kota' },
  lihat: { state: measure, allowed: () => Object.keys(MEASURES), initial: () => 'victims' },
  daerah: { state: selected, allowed: allowedSelection, initial: () => '' },
});
watch([measure, year], () => {
  if (year.value !== ALL_YEARS && !shownYears.value.includes(Number(year.value))) {
    year.value = ALL_YEARS;
  }
});
// A year with numbers only for the provinces shows the provinces.
watch(year, () => {
  if (isProvinceYear.value) {
    level.value = 'provinsi';
  }
});
watch(level, () => {
  if (level.value === 'kota' && isProvinceYear.value) {
    year.value = ALL_YEARS;
  }

  if (!inLevel().includes(selected.value)) {
    selected.value = '';
  }

  loadBorders();
});
// A region that the reader chose on the map can be far down in the list.
async function showSelected() {
  await nextTick();
  list.value?.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
}

// On a phone the list is below the map, so this would hide the map that the reader opened.
watch([selected, year, measure], () => {
  if (!window.matchMedia('(max-width: 759px)').matches) {
    showSelected();
  }
});
onMounted(loadBorders);
</script>

<template>
  <div class="map-page" :style="{ '--map-icon-filter': theme === 'dark' ? 'invert(1)' : 'none' }">
    <div class="map-view">
      <div ref="canvas" class="map-canvas"></div>
      <p v-if="noMap" class="map-message">{{ labels.noMap }}</p>
      <div class="map-card">
        <SegFilter
          v-model="measure"
          :options="optionsOf(Object.keys(MEASURES), labels.measures)"
          :label="labels.measuresLabel"
        />
        <SelectBox id="year" v-model="year" :label="labels.year" :options="yearOptions" is-inline />
      </div>
      <div
        v-if="hovered && target"
        :class="['map-tip', hovered.sides]"
        :style="{ left: `${hovered.x}px`, top: `${hovered.y}px` }"
      >
        <span>{{ target.name }}</span>
        <strong>{{ format(target.value) }}</strong>
        <span>{{ labels.measures[measure] }}</span>
      </div>
      <div v-if="!noMap" class="map-legend">
        <p>{{ labels.legends[measure] }}, {{ period }}</p>
        <ol>
          <li v-for="step in legend" :key="step.color">
            <span class="swatch" :style="{ background: step.color }"></span><span>{{ step.text }}</span>
          </li>
        </ol>
      </div>
    </div>
    <section class="map-panel" :aria-label="labels.title">
      <div>
        <h1 class="page-title">{{ labels.title }}</h1>
        <p class="lede">{{ labels.lede }}</p>
      </div>
      <p v-if="failed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="loadBorders">{{ labels.retry }}</button>
      </p>
      <SegFilter v-model="level" :options="optionsOf(Object.keys(BORDERS), labels.levels)" :label="labels.levelLabel" />
      <p v-if="isProvinceYear" role="status">{{ labels.provincesOnly.replace('{year}', year) }}</p>
      <p class="explain">
        <strong>{{ labels.totals[measure].replace('{count}', format(total)).replace('{period}', period) }}</strong>
        {{ labels.explain[measure] }}
      </p>
      <input v-model="search" type="search" :placeholder="labels.search" :aria-label="labels.search" />
      <p v-if="!rows.length" role="status">{{ labels.noMatches }}</p>
      <ol v-else ref="list" class="food-list region-list">
        <li v-for="region in rows" :key="region.code" :class="{ 'is-selected': region.code === selected }">
          <button type="button" :aria-expanded="region.code === selected" @click="toggle(region.code)">
            <span class="rank">{{ region.rank ?? '–' }}</span>
            <span
              >{{ region.name }}<small v-if="level === 'kota'">{{ region.province }}</small
              ><small v-if="region.corrected.length"
                >{{ labels.corrected }} {{ [...new Set(region.corrected)].join(', ') }}</small
              ></span
            >
            <strong class="food-price">{{ format(region.value) }}</strong>
          </button>
          <div v-if="region.code === selected" class="region-facts">
            <dl>
              <div v-for="(_, field) in labels.facts" :key="field">
                <dt>{{ factLabel(field) }}</dt>
                <dd>
                  {{ format(region.facts[field]) }}
                  <small v-if="field === 'injured' && isDoubtful(region.code)">{{ labels.doubtful }}</small>
                </dd>
              </div>
            </dl>
            <a class="btn" :href="region.href">{{ labels.open }} {{ region.name }}</a>
          </div>
        </li>
      </ol>
    </section>
  </div>
</template>

<style scoped>
.swatch {
  display: block;
}
.explain strong {
  display: block;
  color: var(--ink);
}
.region-list > li {
  flex-wrap: wrap;
  /* On a phone, the header and the menu cover the ends of the screen. */
  scroll-margin: calc(var(--header-h) + var(--s-2)) 0 80px;
}
.region-list button {
  grid-template-columns: 30px minmax(0, 1fr) auto;
}
.region-list small {
  display: block;
  color: var(--muted);
  font-size: var(--fs-xs);
}
/* With digits of one width, a comma gets that width too. */
.region-list .food-price {
  font-variant-numeric: normal;
}
.rank {
  color: var(--muted);
  font-size: var(--fs-xs);
  font-variant-numeric: tabular-nums;
}
.region-facts {
  flex: 0 0 100%;
  padding: var(--s-2) 12px var(--s-4) 50px;
  font-size: var(--fs-sm);
}
.region-facts dl {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--s-3) var(--s-4);
  margin: 0 0 var(--s-4);
}
.region-facts dt {
  color: var(--muted);
  font-size: var(--fs-xs);
}
.region-facts dd {
  margin: 0;
  font-weight: var(--fw-strong);
}
/* The links of the other lists are icons. */
.region-facts a {
  display: inline-flex;
  width: auto;
  height: auto;
  min-height: var(--control-h);
  margin: 0;
  color: var(--ink);
  white-space: normal;
}
</style>
