<script setup lang="ts">
import {
  API_ROUTES,
  MAX_STOPS_PER_DAY,
  type PlaceSearchResult,
  type PlaceSummary,
  type PlaceDetail,
  type PlanDetail,
  type PlanMapBox,
  type PlanStop,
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
const titleEditing = ref(false);
const hoursByPlace = ref<Record<string, string | null>>({});
let hoursTicket = 0;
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

async function loadStopHours(): Promise<void> {
  const ticket = ++hoursTicket;
  const stops = selected.value?.stops ?? [];
  await Promise.all(
    stops.map(async (stop) => {
      const key = `${stop.source}:${stop.placeId}`;
      if (key in hoursByPlace.value) return;
      try {
        const detail = await apiFetch<PlaceDetail>(
          `/${API_ROUTES.PLACES}/${stop.source}/${stop.placeId}`,
        );
        if (ticket !== hoursTicket) return;
        hoursByPlace.value = {
          ...hoursByPlace.value,
          [key]: detail.hours?.trim() || null,
        };
      } catch {
        if (ticket !== hoursTicket) return;
        hoursByPlace.value = { ...hoursByPlace.value, [key]: null };
      }
    }),
  );
}

function stopMeta(stop: PlanStop): string {
  const kind = t(stop.kind === 'site' ? 'map.kindSite' : 'map.kindMuseum');
  const hours = hoursByPlace.value[`${stop.source}:${stop.placeId}`];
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

function moveStop(index: number, delta: number): void {
  const day = selected.value;
  if (!day) return;
  const next = index + delta;
  if (next < 0 || next >= day.stops.length) return;
  const [stop] = day.stops.splice(index, 1);
  if (stop) day.stops.splice(next, 0, stop);
}

function removeStop(index: number): void {
  selected.value?.stops.splice(index, 1);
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
    <div class="border-line flex shrink-0 flex-wrap items-center gap-3 border-b bg-white px-5 py-3">
      <RouterLink
        to="/plans"
        class="text-ink hover:text-bronze inline-flex h-10 w-10 items-center justify-center text-2xl leading-none"
        :aria-label="t('plans.back')"
      >
        ‹
      </RouterLink>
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
      <button
        v-if="editable"
        type="button"
        class="text-muted hover:text-ink text-sm"
        :aria-label="t('plans.editTitle')"
        @click="titleEditing = !titleEditing"
      >
        {{ t('plans.editTitle') }}
      </button>
      <p v-if="!editable" class="text-muted text-xs">{{ plan.authorName }}</p>
      <span v-if="message" class="text-muted text-xs">{{ message }}</span>

      <div v-if="editable" class="ml-auto flex flex-wrap items-center gap-2">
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
          class="text-muted hover:text-ink px-2 py-1.5 text-sm"
          :aria-label="t('plans.delete')"
          @click="removePlan"
        >
          {{ t('plans.delete') }}
        </button>
        <button
          type="button"
          class="bg-ink text-paper rounded-md px-4 py-1.5 text-sm font-medium"
          :disabled="saving"
          @click="save"
        >
          {{ saving ? t('plans.saving') : t('plans.save') }}
        </button>
      </div>
      <p v-else class="text-muted ml-auto text-sm">{{ startsOn }} ~ {{ endsOn }}</p>
    </div>

    <p v-if="error" class="shrink-0 px-6 py-2 text-sm text-red-700">{{ error }}</p>

    <div
      class="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(18rem,42vh)] lg:grid-cols-[26rem_minmax(0,1fr)] lg:grid-rows-1"
    >
      <section class="border-line bg-paper min-h-0 overflow-y-auto border-r px-4 py-4">
        <div v-if="days.length > 1" class="mb-3 flex gap-3 overflow-x-auto text-sm" role="tablist">
          <button
            v-for="(day, index) in days"
            :key="day.date"
            type="button"
            role="tab"
            class="-mb-px border-b-2 pb-2"
            :class="index === dayIndex ? 'border-ink font-medium' : 'text-muted border-transparent'"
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

        <h3 class="mt-5 text-sm font-semibold">{{ t('plans.dayCourse', { n: dayIndex + 1 }) }}</h3>
        <p v-if="!selected || selected.stops.length === 0" class="text-muted mt-3 text-sm">
          {{ editable ? t('plans.dayEmptyEdit') : t('plans.dayEmpty') }}
        </p>
        <ol v-else class="mt-3 space-y-2">
          <li
            v-for="(stop, index) in selected.stops"
            :key="`${stop.source}:${stop.placeId}`"
            class="border-line flex items-center gap-3 rounded-xl border bg-white px-3 py-3"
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
            <RouterLink :to="placeDetailPath(stop.kind, stop.placeId)" class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold">
                <span v-if="stop.image" class="text-muted mr-1 font-medium">{{ index + 1 }}.</span>
                {{ stop.name }}
              </p>
              <p class="text-muted mt-0.5 truncate text-xs">{{ stopMeta(stop) }}</p>
            </RouterLink>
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
              :class="kindFilter === kind.id ? 'bg-ink text-paper' : 'border-line border bg-white'"
              @click="kindFilter = kind.id"
            >
              {{ t(kind.label) }}
            </button>
          </div>

          <p v-if="dayFull" class="text-muted mt-3 text-xs">{{ t('plans.dayFull') }}</p>
          <p v-else-if="mapFailed" class="mt-3 text-xs text-red-700">{{ t('plans.mapFailed') }}</p>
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
              <button
                type="button"
                class="border-line hover:bg-cream flex w-full items-center gap-3 rounded-xl border bg-white px-3 py-3 text-left"
                @click="addPlace(place)"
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
                <span
                  class="border-line text-ink grid h-8 w-8 shrink-0 place-items-center rounded-full border text-lg leading-none"
                  aria-hidden="true"
                >
                  +
                </span>
              </button>
            </li>
          </ul>
          <p v-else-if="query.trim()" class="text-muted mt-3 text-xs">{{ t('plans.noResults') }}</p>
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
          @pick="addPlace"
          @failed="mapFailed = true"
        />
      </section>
    </div>
  </div>
</template>
