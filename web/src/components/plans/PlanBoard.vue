<script setup lang="ts">
import {
  API_ROUTES,
  MAX_STOPS_PER_DAY,
  type PlaceKind,
  type PlaceSearchResult,
  type PlaceSource,
  type PlaceSummary,
  type PlaceHours,
  type PlanDetail,
  type PlanMapBox,
  type PlanStop,
  type PlanTransport,
  type PlanVisibility,
  haversineMeters,
  nearbyPlanPlaces,
  parsePlanDate,
  planDays,
  planVisitOnDate,
} from '@nest-vue/shared';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRouter } from 'vue-router';

import { ApiError, apiFetch } from '@/composables/useApi';
import { SEOUL_CENTER, resolveMapCenter } from '@/composables/useGeolocation';
import { useMapPlaces } from '@/composables/useMapPlaces';
import { placeDetailPath } from '@/lib/placePath';

import PlanRouteMap from './PlanRouteMap.vue';

interface PlanPreview {
  source: PlaceSource;
  placeId: string;
  name: string;
  kind: PlaceKind;
  image?: string;
  candidate?: PlaceSummary;
}

const props = defineProps<{ plan: PlanDetail }>();
const emit = defineEmits<{ saved: [plan: PlanDetail]; deleted: [] }>();

const { t, locale } = useI18n();
const router = useRouter();
const catalog = useMapPlaces();

const title = ref(props.plan.title);
const startsOn = ref(props.plan.startsOn);
const endsOn = ref(props.plan.endsOn);
const visibility = ref<PlanVisibility>(props.plan.visibility);
const days = ref(props.plan.days.map((day) => ({ date: day.date, stops: [...day.stops] })));
const dayIndex = ref(0);
const focus = ref(SEOUL_CENTER);
const view = ref<PlanMapBox | null>(null);
const mapFailed = ref(false);
const query = ref('');
const results = ref<PlaceSummary[]>([]);
const searching = ref(false);
const kindFilter = ref<'all' | 'museum' | 'site'>('all');
const kindOptions = [
  { id: 'all', label: 'plans.kindAll' },
  { id: 'museum', label: 'map.kindMuseum' },
  { id: 'site', label: 'map.kindSite' },
] as const;
const transport = ref<PlanTransport>(props.plan.transport);
const transportOptions = [
  { id: 'car', label: 'plans.transportCar' },
  { id: 'transit', label: 'plans.transportTransit' },
  { id: 'walk', label: 'plans.transportWalk' },
] as const;
const titleEditing = ref(false);
const hoursByPlace = ref<Record<string, PlaceHours>>({});
const hoursFailed = ref<Record<string, true>>({});
let hoursTicket = 0;
const preview = ref<PlanPreview | null>(null);
const saving = ref(false);
const message = ref('');
const error = ref('');
let searchTimer: ReturnType<typeof setTimeout> | null = null;

const editable = computed(() => props.plan.mine);
const selected = computed(() => days.value[dayIndex.value] ?? days.value[0]);
const mapStops = computed(() => selected.value?.stops ?? []);
const dayFull = computed(() => (selected.value?.stops.length ?? 0) >= MAX_STOPS_PER_DAY);
const nearby = computed(() => {
  if (!editable.value || !view.value || dayFull.value) return [];
  const taken = new Set(
    (selected.value?.stops ?? []).map((stop) => `${stop.source}:${stop.placeId}`),
  );
  return nearbyPlanPlaces(catalog.places.value, view.value, taken);
});
const mapCandidates = computed(() =>
  kindFilter.value === 'all'
    ? nearby.value
    : nearby.value.filter((place) => place.kind === kindFilter.value),
);
const listedPlaces = computed(() => {
  const source = query.value.trim() ? results.value : mapCandidates.value;
  if (kindFilter.value === 'all' || query.value.trim()) {
    return kindFilter.value === 'all'
      ? source
      : source.filter((place) => place.kind === kindFilter.value);
  }
  return source;
});
const dayHeading = computed(() => {
  const day = selected.value;
  if (!day) return '';
  const utc = parsePlanDate(day.date);
  const weekday =
    utc === null
      ? ''
      : new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(
          new Date(utc),
        );
  return t('plans.dayHeading', {
    n: dayIndex.value + 1,
    date: day.date.slice(5).replace('-', '.'),
    weekday,
  });
});
const previewKey = computed(() =>
  preview.value ? `${preview.value.source}:${preview.value.placeId}` : '',
);
const previewInDay = computed(() => {
  const current = preview.value;
  if (!current) return false;
  return (selected.value?.stops ?? []).some(
    (stop) => stop.source === current.source && stop.placeId === current.placeId,
  );
});
const previewHours = computed(() => {
  if (!preview.value) return '';
  if (hoursFailed.value[previewKey.value]) return t('plans.hoursFailed');
  const stored = hoursByPlace.value[previewKey.value];
  if (stored === undefined) return t('plans.hoursLoading');
  if (!stored.stored) return t('plans.hoursUnread');
  const hours = stored.hours?.trim() || '';
  if (!hours) return t('plans.hoursMissing');
  const visit = planVisitOnDate(hours, selected.value?.date ?? '');
  const open = hours.split('\n')[0] ?? hours;
  if (visit.closed === true) return `${open} · ${t('plans.closedDay')}`;
  if (visit.closed === false) return `${open} · ${t('plans.openDay')}`;
  return open;
});

onMounted(async () => {
  if (!props.plan.mine) return;
  void catalog.fetchAll();
  focus.value = await resolveMapCenter();
});

watch(
  () => props.plan,
  (plan) => {
    title.value = plan.title;
    startsOn.value = plan.startsOn;
    endsOn.value = plan.endsOn;
    visibility.value = plan.visibility;
    transport.value = plan.transport;
    days.value = plan.days.map((day) => ({ date: day.date, stops: [...day.stops] }));
    if (dayIndex.value >= days.value.length) dayIndex.value = 0;
  },
);

watch(
  () => (selected.value?.stops ?? []).map((stop) => `${stop.source}:${stop.placeId}`).join(','),
  () => {
    void loadStopHours();
  },
  { immediate: true },
);

watch(previewKey, (key) => {
  if (!key || !preview.value) return;
  void ensureHours(preview.value.source, preview.value.placeId);
});

watch(dayIndex, () => {
  preview.value = null;
});

watch(kindFilter, () => {
  const q = query.value.trim();
  if (q) void search(q);
});

watch(query, (value) => {
  if (searchTimer) clearTimeout(searchTimer);
  const q = value.trim();
  if (q.length < 1) {
    results.value = [];
    return;
  }
  searchTimer = setTimeout(() => {
    void search(q);
  }, 200);
});

function applyDates(): void {
  const next = planDays(startsOn.value, endsOn.value);
  if (!next) {
    error.value = t('plans.badDates');
    return;
  }
  error.value = '';
  const kept = new Map(days.value.map((day) => [day.date, day.stops]));
  days.value = next.map((date) => ({ date, stops: kept.get(date) ?? [] }));
  if (dayIndex.value >= days.value.length) dayIndex.value = 0;
}

async function search(q: string): Promise<void> {
  searching.value = true;
  try {
    const [museums, sites] = await Promise.all([
      apiFetch<PlaceSearchResult>(
        `/${API_ROUTES.PLACES}/search?kind=museum&size=8&q=${encodeURIComponent(q)}`,
      ),
      apiFetch<PlaceSearchResult>(
        `/${API_ROUTES.PLACES}/search?kind=site&size=8&q=${encodeURIComponent(q)}`,
      ),
    ]);
    const items = [...(museums.ok ? museums.items : []), ...(sites.ok ? sites.items : [])];
    const taken = new Set(
      (selected.value?.stops ?? []).map((stop) => `${stop.source}:${stop.placeId}`),
    );
    results.value = items
      .filter((item) => !taken.has(`${item.source}:${item.id}`))
      .filter((item) => kindFilter.value === 'all' || item.kind === kindFilter.value)
      .slice(0, 8);
  } catch {
    results.value = [];
  } finally {
    searching.value = false;
  }
}

function onView(box: PlanMapBox): void {
  view.value = box;
}

async function ensureHours(source: string, placeId: string): Promise<void> {
  const key = `${source}:${placeId}`;
  if (key in hoursByPlace.value) return;
  if (hoursFailed.value[key]) {
    const nextFailed = { ...hoursFailed.value };
    delete nextFailed[key];
    hoursFailed.value = nextFailed;
  }
  try {
    const stored = await apiFetch<PlaceHours>(`/${API_ROUTES.PLACES}/${source}/${placeId}/hours`);
    hoursByPlace.value = {
      ...hoursByPlace.value,
      [key]: stored,
    };
  } catch {
    hoursFailed.value = { ...hoursFailed.value, [key]: true };
  }
}

async function loadStopHours(): Promise<void> {
  const ticket = ++hoursTicket;
  const stops = selected.value?.stops ?? [];
  await Promise.all(
    stops.map(async (stop) => {
      await ensureHours(stop.source, stop.placeId);
      if (ticket !== hoursTicket) return;
    }),
  );
}

function stopMeta(stop: PlanStop): string {
  const kind = t(stop.kind === 'site' ? 'map.kindSite' : 'map.kindMuseum');
  const stored = hoursByPlace.value[`${stop.source}:${stop.placeId}`];
  const hours = stored?.hours?.trim() || '';
  if (!hours) return kind;
  const visit = planVisitOnDate(hours, selected.value?.date ?? '');
  const open = hours.split('\n')[0] ?? hours;
  if (visit.closed === true) return `${open} · ${t('plans.closedShort')}`;
  return open;
}

function distanceLabel(place: PlaceSummary): string {
  if (!view.value) return '';
  const meters = haversineMeters(
    {
      lat: (view.value.swLat + view.value.neLat) / 2,
      lng: (view.value.swLng + view.value.neLng) / 2,
    },
    place,
  );
  if (!Number.isFinite(meters)) return '';
  if (meters < 1000) return `${Math.round(meters)}m`;
  return `${(meters / 1000).toFixed(1)}km`;
}

function makePrivate(): void {
  visibility.value = 'private';
}

function openPlace(place: PlaceSummary): void {
  preview.value = {
    source: place.source,
    placeId: place.id,
    name: place.name,
    kind: place.kind,
    ...(place.thumbnail || place.image ? { image: place.thumbnail || place.image } : {}),
    candidate: place,
  };
}

function openStop(stop: PlanStop): void {
  preview.value = {
    source: stop.source,
    placeId: stop.placeId,
    name: stop.name,
    kind: stop.kind,
    ...(stop.image ? { image: stop.image } : {}),
  };
}

function onMapSelect(target: { source: string; id: string }): void {
  const place =
    listedPlaces.value.find((item) => item.source === target.source && item.id === target.id) ??
    mapCandidates.value.find((item) => item.source === target.source && item.id === target.id) ??
    catalog.places.value.find((item) => item.source === target.source && item.id === target.id);
  if (place) {
    openPlace(place);
    return;
  }
  const stop = (selected.value?.stops ?? []).find(
    (item) => item.source === target.source && item.placeId === target.id,
  );
  if (stop) openStop(stop);
}

function addPlace(place: PlaceSummary): void {
  const day = selected.value;
  if (!day || day.stops.length >= MAX_STOPS_PER_DAY) return;
  if (day.stops.some((stop) => stop.source === place.source && stop.placeId === place.id)) return;
  const stop: PlanStop = {
    source: place.source,
    placeId: place.id,
    name: place.name,
    kind: place.kind,
    lat: place.lat,
    lng: place.lng,
    ...(place.thumbnail || place.image ? { image: place.thumbnail || place.image } : {}),
  };
  day.stops.push(stop);
  query.value = '';
  results.value = [];
}

function addPreview(): void {
  const place = preview.value?.candidate;
  if (!place) return;
  addPlace(place);
}

function moveStop(index: number, delta: number): void {
  const day = selected.value;
  if (!day) return;
  const next = index + delta;
  if (next < 0 || next >= day.stops.length) return;
  const [stop] = day.stops.splice(index, 1);
  if (stop) day.stops.splice(next, 0, stop);
}

function removeStop(index: number): void {
  const stop = selected.value?.stops[index];
  selected.value?.stops.splice(index, 1);
  if (
    stop &&
    preview.value &&
    preview.value.source === stop.source &&
    preview.value.placeId === stop.placeId
  ) {
    preview.value = null;
  }
}

async function save(): Promise<void> {
  if (!title.value.trim()) {
    error.value = t('plans.saveFailed');
    return;
  }
  applyDates();
  if (error.value) return;
  saving.value = true;
  message.value = '';
  try {
    await apiFetch<PlanDetail>(`/${API_ROUTES.PLANS}/${props.plan.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: title.value,
        startsOn: startsOn.value,
        endsOn: endsOn.value,
        visibility: visibility.value,
        transport: transport.value,
      }),
    });
    const stops = days.value.flatMap((day) =>
      day.stops.map((stop) => ({ date: day.date, source: stop.source, placeId: stop.placeId })),
    );
    const saved = await apiFetch<PlanDetail>(`/${API_ROUTES.PLANS}/${props.plan.id}/stops`, {
      method: 'PUT',
      body: JSON.stringify({ stops }),
    });
    message.value = t('plans.saved');
    emit('saved', saved);
  } catch (cause) {
    error.value = cause instanceof ApiError ? t('plans.saveFailed') : t('plans.saveFailed');
  } finally {
    saving.value = false;
  }
}

async function removePlan(): Promise<void> {
  if (!window.confirm(t('plans.confirmDelete'))) return;
  await apiFetch<void>(`/${API_ROUTES.PLANS}/${props.plan.id}`, { method: 'DELETE' });
  emit('deleted');
  await router.push('/plans');
}

async function copyShare(): Promise<void> {
  const token = props.plan.shareToken;
  const path =
    props.plan.visibility === 'link' && token ? `/plans/link/${token}` : `/plans/${props.plan.id}`;
  try {
    await navigator.clipboard.writeText(`${window.location.origin}${path}`);
    message.value = t('plans.copied');
  } catch {
    message.value = path;
  }
}
</script>

<template>
  <div class="bg-cream flex h-full min-h-0 flex-col">
    <div class="mx-auto flex h-full min-h-0 w-full max-w-[1200px] flex-col px-4 md:px-6">
      <div
        class="border-line flex shrink-0 flex-wrap items-center gap-3 border-b bg-white py-3 lg:flex-nowrap"
      >
        <RouterLink
          to="/plans"
          class="border-line text-ink hover:bg-cream grid h-9 w-9 shrink-0 place-items-center rounded-full border"
          :aria-label="t('plans.leave')"
        >
          <svg
            class="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </RouterLink>
        <button
          v-if="editable"
          type="button"
          class="text-muted hover:text-ink grid h-8 w-8 shrink-0 place-items-center"
          :aria-label="t('plans.editTitle')"
          @click="titleEditing = !titleEditing"
        >
          <svg
            class="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M4 20h4l10.5-10.5-4-4L4 16v4z" />
            <path d="M13 7l4 4" />
          </svg>
        </button>
        <h1 v-if="!editable || !titleEditing" class="min-w-0 truncate text-xl font-semibold">
          {{ editable ? title : plan.title }}
        </h1>
        <input
          v-else
          v-model="title"
          class="border-line min-w-40 flex-1 rounded-md border px-3 py-1.5 text-lg font-semibold"
          :aria-label="t('plans.title')"
          maxlength="80"
          @keydown.enter="titleEditing = false"
        />
        <p v-if="!editable" class="text-muted text-xs">{{ plan.authorName }}</p>
        <span v-if="message" class="text-muted text-xs">{{ message }}</span>

        <div
          v-if="editable"
          class="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 lg:flex-nowrap"
        >
          <label
            class="border-line inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-sm"
          >
            <span class="sr-only">{{ t('plans.startsOn') }}</span>
            <input v-model="startsOn" type="date" class="bg-transparent" @change="applyDates" />
          </label>
          <span class="text-muted text-sm" aria-hidden="true">~</span>
          <label
            class="border-line inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-sm"
          >
            <span class="sr-only">{{ t('plans.endsOn') }}</span>
            <input v-model="endsOn" type="date" class="bg-transparent" @change="applyDates" />
          </label>
          <select
            v-model="visibility"
            class="border-line rounded-md border px-2 py-1.5 text-sm"
            :aria-label="t('plans.visibility')"
          >
            <option value="private">{{ t('plans.private') }}</option>
            <option value="link">{{ t('plans.link') }}</option>
            <option value="public">{{ t('plans.public') }}</option>
          </select>
          <button
            v-if="visibility !== 'private'"
            type="button"
            class="border-line rounded-md border px-3 py-1.5 text-sm"
            @click="makePrivate"
          >
            {{ t('plans.onlyMe') }}
          </button>
          <button
            v-if="plan.visibility === 'link' || plan.visibility === 'public'"
            type="button"
            class="border-line rounded-md border px-3 py-1.5 text-sm"
            @click="copyShare"
          >
            {{ t('plans.share') }}
          </button>
          <button
            type="button"
            class="grid h-9 w-9 place-items-center rounded-md text-red-700 hover:bg-red-50 hover:text-red-800"
            :aria-label="t('plans.delete')"
            @click="removePlan"
          >
            <svg
              class="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 7h14" />
              <path d="M10 7V5h4v2" />
              <path d="M8 7l1 13h6l1-13" />
            </svg>
          </button>
          <button
            type="button"
            class="bg-ink text-paper inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-sm font-medium"
            :disabled="saving"
            @click="save"
          >
            <svg
              class="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              aria-hidden="true"
            >
              <path d="M7 4h10v16l-5-3-5 3V4z" />
            </svg>
            {{ saving ? t('plans.saving') : t('plans.save') }}
          </button>
        </div>
        <p v-else class="text-muted ml-auto text-sm">{{ startsOn }} ~ {{ endsOn }}</p>
      </div>

      <p v-if="error" class="shrink-0 py-2 text-sm text-red-700">{{ error }}</p>

      <div
        class="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(18rem,42vh)] lg:grid-cols-[26rem_minmax(0,1fr)] lg:grid-rows-1"
      >
        <section class="border-line bg-paper min-h-0 overflow-y-auto border-r px-4 py-4">
          <div
            v-if="days.length > 1"
            class="mb-3 flex gap-3 overflow-x-auto text-sm"
            role="tablist"
          >
            <button
              v-for="(day, index) in days"
              :key="day.date"
              type="button"
              role="tab"
              class="-mb-px border-b-2 pb-2"
              :class="
                index === dayIndex ? 'border-ink font-medium' : 'text-muted border-transparent'
              "
              :aria-selected="index === dayIndex"
              @click="dayIndex = index"
            >
              {{ t('plans.dayLabel', { n: index + 1, date: day.date.slice(5) }) }}
            </button>
          </div>

          <div class="flex items-baseline justify-between gap-3">
            <h2 class="text-lg font-semibold">{{ dayHeading }}</h2>
            <p class="text-muted text-sm">
              {{ t('plans.courseCount', { count: selected?.stops.length ?? 0 }) }}
            </p>
          </div>

          <div class="mt-5">
            <h3 class="text-sm font-semibold">{{ t('plans.transport') }}</h3>
            <div class="mt-3 flex flex-wrap gap-2">
              <button
                v-for="mode in transportOptions"
                :key="mode.id"
                type="button"
                class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm"
                :class="transport === mode.id ? 'bg-ink text-paper' : 'border-line border bg-white'"
                :aria-pressed="transport === mode.id"
                :disabled="!editable"
                @click="transport = mode.id"
              >
                <svg
                  class="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <template v-if="mode.id === 'car'">
                    <path d="M5 16h14v3H5z" />
                    <path d="M6 16l1.5-6h9L18 16" />
                    <circle cx="8" cy="19" r="1.2" />
                    <circle cx="16" cy="19" r="1.2" />
                  </template>
                  <template v-else-if="mode.id === 'transit'">
                    <rect x="6" y="4" width="12" height="13" rx="2" />
                    <path d="M6 11h12" />
                    <path d="M9 20l1.5-3" />
                    <path d="M15 20l-1.5-3" />
                    <circle cx="9" cy="14.5" r="0.8" />
                    <circle cx="15" cy="14.5" r="0.8" />
                  </template>
                  <template v-else>
                    <circle cx="13" cy="5" r="1.6" />
                    <path d="M10 21l2-6 3 2 2 4" />
                    <path d="M8 12l4-1 3 3" />
                    <path d="M12 11l-1 4" />
                  </template>
                </svg>
                {{ t(mode.label) }}
              </button>
            </div>
          </div>

          <h3 class="mt-5 text-sm font-semibold">
            {{ t('plans.dayCourse', { n: dayIndex + 1 }) }}
          </h3>
          <p v-if="!selected || selected.stops.length === 0" class="text-muted mt-3 text-sm">
            {{ editable ? t('plans.dayEmptyEdit') : t('plans.dayEmpty') }}
          </p>
          <ol v-else class="mt-3 space-y-2">
            <li
              v-for="(stop, index) in selected.stops"
              :key="`${stop.source}:${stop.placeId}`"
              class="border-line flex items-center gap-3 rounded-xl border bg-white px-3 py-3"
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-3 text-left"
                @click="openStop(stop)"
              >
                <img
                  v-if="stop.image"
                  :src="stop.image"
                  alt=""
                  class="h-12 w-12 shrink-0 rounded-lg object-cover"
                />
                <span
                  v-else
                  class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm text-white"
                  :class="stop.kind === 'site' ? 'bg-site' : 'bg-ink'"
                >
                  {{ index + 1 }}
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-semibold">
                    <span v-if="stop.image" class="text-muted mr-1 font-medium"
                      >{{ index + 1 }}.</span
                    >
                    {{ stop.name }}
                  </span>
                  <span class="text-muted mt-0.5 block truncate text-xs">{{ stopMeta(stop) }}</span>
                </span>
              </button>
              <div v-if="editable" class="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  class="text-muted hover:text-ink px-1 text-sm"
                  :aria-label="t('plans.up')"
                  @click="moveStop(index, -1)"
                >
                  ↑
                </button>
                <button
                  type="button"
                  class="text-muted hover:text-ink px-1 text-sm"
                  :aria-label="t('plans.down')"
                  @click="moveStop(index, 1)"
                >
                  ↓
                </button>
                <button
                  type="button"
                  class="text-muted hover:text-ink px-1 text-base"
                  :aria-label="t('plans.remove')"
                  @click="removeStop(index)"
                >
                  ×
                </button>
              </div>
            </li>
          </ol>

          <div v-if="editable" class="mt-6">
            <h3 class="text-sm font-semibold">{{ t('plans.nearby') }}</h3>
            <form class="relative mt-3" @submit.prevent>
              <input
                v-model="query"
                class="border-line w-full rounded-full border bg-white px-4 py-2 text-sm"
                :placeholder="t('plans.searchPlaceholder')"
                :aria-label="t('plans.addPlace')"
              />
            </form>
            <div class="mt-3 flex flex-wrap gap-2">
              <button
                v-for="kind in kindOptions"
                :key="kind.id"
                type="button"
                class="rounded-full px-3 py-1 text-sm"
                :class="
                  kindFilter === kind.id ? 'bg-ink text-paper' : 'border-line border bg-white'
                "
                @click="kindFilter = kind.id"
              >
                {{ t(kind.label) }}
              </button>
            </div>

            <p v-if="dayFull" class="text-muted mt-3 text-xs">{{ t('plans.dayFull') }}</p>
            <p v-else-if="mapFailed" class="mt-3 text-xs text-red-700">
              {{ t('plans.mapFailed') }}
            </p>
            <p
              v-else-if="!query.trim() && (!view || catalog.pending.value)"
              class="text-muted mt-3 text-xs"
            >
              {{ t('plans.nearbyLoading') }}
            </p>
            <p v-else-if="!query.trim() && catalog.error.value" class="mt-3 text-xs text-red-700">
              {{ t('plans.nearbyFailed') }}
            </p>
            <p v-else-if="query.trim() && searching" class="text-muted mt-3 text-xs">
              {{ t('plans.nearbyLoading') }}
            </p>
            <ul v-else-if="listedPlaces.length > 0" class="mt-3 space-y-2">
              <li v-for="place in listedPlaces" :key="place.globalId">
                <div
                  class="border-line hover:bg-cream flex w-full items-center gap-3 rounded-xl border bg-white px-3 py-3"
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-center gap-3 text-left"
                    @click="openPlace(place)"
                  >
                    <span
                      class="h-2.5 w-2.5 shrink-0 rounded-full"
                      :class="place.kind === 'site' ? 'bg-site' : 'bg-ink'"
                    />
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-sm font-medium">{{ place.name }}</span>
                      <span class="text-muted text-xs">
                        {{ t(place.kind === 'site' ? 'map.kindSite' : 'map.kindMuseum') }}
                        <template v-if="!query.trim()"> · {{ distanceLabel(place) }}</template>
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    class="border-line text-ink grid h-8 w-8 shrink-0 place-items-center rounded-full border text-lg leading-none"
                    :aria-label="t('plans.addToDay')"
                    @click="openPlace(place)"
                  >
                    +
                  </button>
                </div>
              </li>
            </ul>
            <p v-else-if="query.trim()" class="text-muted mt-3 text-xs">
              {{ t('plans.noResults') }}
            </p>
            <p v-else class="text-muted mt-3 text-xs">{{ t('plans.nearbyEmpty') }}</p>
          </div>
        </section>
        <section class="stripe-light relative min-h-0">
          <PlanRouteMap
            :stops="mapStops"
            :candidates="mapCandidates"
            :focus="focus"
            :on-date="selected?.date ?? ''"
            :pickable="editable"
            @view="onView"
            @select="onMapSelect"
            @failed="mapFailed = true"
          />
          <aside
            v-if="preview"
            class="border-line absolute inset-y-0 right-0 z-20 flex w-[min(20rem,100%)] flex-col border-l bg-white shadow-lg"
          >
            <div class="flex items-center justify-between gap-2 px-4 py-3">
              <p class="text-muted text-xs">
                {{ t(preview.kind === 'site' ? 'map.kindSite' : 'map.kindMuseum') }}
              </p>
              <button
                type="button"
                class="text-muted hover:text-ink text-sm"
                @click="preview = null"
              >
                {{ t('plans.previewClose') }}
              </button>
            </div>
            <img
              v-if="preview.image"
              :src="preview.image"
              alt=""
              class="h-40 w-full object-cover"
            />
            <div
              v-else
              class="stripe-light text-muted flex h-40 items-center justify-center text-sm"
            >
              {{ t('exhibitions.noImage') }}
            </div>
            <div class="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <h2 class="text-lg font-semibold">{{ preview.name }}</h2>
              <p class="text-muted mt-2 text-sm">{{ previewHours }}</p>
              <p v-if="previewInDay" class="text-muted mt-3 text-sm">
                {{ t('plans.alreadyAdded') }}
              </p>
              <p v-else-if="dayFull && editable" class="text-muted mt-3 text-sm">
                {{ t('plans.dayFull') }}
              </p>
              <button
                v-else-if="editable && preview.candidate"
                type="button"
                class="bg-ink text-paper mt-4 inline-flex min-h-10 items-center rounded-md px-4 text-sm font-medium"
                @click="addPreview"
              >
                {{ t('plans.addToDay') }}
              </button>
              <RouterLink
                :to="placeDetailPath(preview.kind, preview.placeId)"
                class="text-ink mt-4 block text-sm underline underline-offset-4"
              >
                {{ t('plans.openDetail') }}
              </RouterLink>
            </div>
          </aside>
        </section>
      </div>
    </div>
  </div>
</template>
