<script setup lang="ts">
import {
  API_ROUTES,
  DEFAULT_PAGE_SIZE,
  type PlaceSearchResult,
  type PlaceSummary,
} from '@nest-vue/shared';
import { computed, onMounted, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';

import Skeleton from '@/components/Skeleton.vue';
import { apiFetch } from '@/composables/useApi';
import {
  findHomeCoursePlace,
  homeCourseImage,
  type HomeCourseLookup,
  uniqueHomeCourseLookups,
} from '@/lib/homeCoursePlaces';

const { t } = useI18n();
const places = shallowRef<PlaceSummary[]>([]);
const pending = ref(true);
const broken = ref<Record<string, true>>({});

const courseStops = [
  {
    name: 'home.courseStop1',
    time: '10:30',
    lookup: { query: '국립경주박물관', kind: 'museum', regionHint: '경주' },
  },
  {
    name: 'home.courseStop2',
    time: '12:00',
    lookup: { query: '동궁과 월지', kind: 'site', regionHint: '경주' },
  },
  {
    name: 'home.courseStop3',
    time: '14:00',
    lookup: { query: '첨성대', kind: 'site', regionHint: '경주' },
  },
  {
    name: 'home.courseStop4',
    time: '16:30',
    lookup: { query: '불국사', kind: 'site', regionHint: '경주' },
  },
] as const satisfies ReadonlyArray<{
  name: string;
  time: string;
  lookup: HomeCourseLookup;
}>;

const courseOthers = [
  {
    title: 'home.courseOther1',
    meta: 'home.courseOther1Meta',
    lookup: { query: '동궁과 월지', kind: 'site', regionHint: '경주' },
  },
  {
    title: 'home.courseOther2',
    meta: 'home.courseOther2Meta',
    lookup: { query: '국립부여박물관', kind: 'museum', regionHint: '부여' },
  },
  {
    title: 'home.courseOther3',
    meta: 'home.courseOther3Meta',
    lookup: { query: '경복궁', kind: 'site', regionHint: '서울' },
  },
] as const satisfies ReadonlyArray<{
  title: string;
  meta: string;
  lookup: HomeCourseLookup;
}>;

onMounted(() => {
  void loadCoursePlaces();
});

async function loadCoursePlaces(): Promise<void> {
  const lookups = uniqueHomeCourseLookups([
    ...courseStops.map((stop) => stop.lookup),
    ...courseOthers.map((item) => item.lookup),
  ]);
  const batches = await Promise.all(lookups.map((lookup) => searchCoursePlaces(lookup)));
  places.value = batches.flat();
  pending.value = false;
}

async function searchCoursePlaces(lookup: HomeCourseLookup): Promise<PlaceSummary[]> {
  const params = new URLSearchParams({
    kind: lookup.kind,
    q: lookup.query,
    size: String(DEFAULT_PAGE_SIZE),
  });
  try {
    const data = await apiFetch<PlaceSearchResult>(`/${API_ROUTES.PLACES_SEARCH}?${params}`);
    return data.ok ? data.items : [];
  } catch {
    return [];
  }
}

const stops = computed(() =>
  courseStops.map((stop) => {
    const place = findHomeCoursePlace(places.value, stop.lookup);
    return {
      name: stop.name,
      time: stop.time,
      lookup: stop.lookup,
      image: photoOf(place ? homeCourseImage(place) : undefined),
    };
  }),
);

const others = computed(() =>
  courseOthers.map((item) => {
    const place = findHomeCoursePlace(places.value, item.lookup);
    return {
      title: item.title,
      meta: item.meta,
      lookup: item.lookup,
      image: photoOf(place ? homeCourseImage(place) : undefined),
    };
  }),
);

function photoOf(url: string | undefined): string | undefined {
  if (!url || broken.value[url]) {
    return undefined;
  }
  return url;
}

function markBroken(url: string | undefined): void {
  if (!url) {
    return;
  }
  broken.value = { ...broken.value, [url]: true };
}
</script>

<template>
  <section class="border-line bg-paper border-y">
    <div class="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 py-20">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div class="flex max-w-[620px] flex-col gap-2">
          <h2 class="text-[1.875rem] font-semibold tracking-tight">
            {{ t('home.courseTitle') }}
          </h2>
          <p class="text-muted text-[1.0625rem]">{{ t('home.courseLead') }}</p>
        </div>
        <RouterLink
          to="/plans/new"
          class="bg-gold text-ink hover:bg-gold-hover inline-flex min-h-[52px] items-center rounded-md px-5 text-[1.0625rem] font-semibold"
        >
          {{ t('home.courseCta') }}
        </RouterLink>
      </div>
      <div class="flex flex-wrap gap-6">
        <article
          class="border-line flex min-w-0 flex-[1_1_460px] flex-col overflow-hidden rounded-lg border bg-white shadow-sm"
        >
          <div class="grid grid-cols-4 gap-0.5 bg-white">
            <div
              v-for="(stop, index) in stops"
              :key="stop.name"
              class="stripe-light relative aspect-[4/3] overflow-hidden"
            >
              <Skeleton v-if="pending" class="absolute inset-0" />
              <img
                v-else-if="stop.image"
                :src="stop.image"
                :alt="t(stop.name)"
                loading="lazy"
                decoding="async"
                class="absolute inset-0 h-full w-full object-cover"
                @error="markBroken(stop.image)"
              />
              <span
                class="absolute bottom-2 left-2 grid size-7 place-items-center rounded-full text-xs font-semibold shadow-sm"
                :class="index === 0 ? 'bg-ink text-paper' : 'bg-site text-white'"
              >
                {{ index + 1 }}
              </span>
            </div>
          </div>
          <div class="flex flex-col gap-5 p-7">
            <div>
              <p class="text-bronze text-sm font-semibold">
                {{ t('home.courseExample') }}
                <span aria-hidden="true"> · </span>
                {{ t('home.courseExamplePlace') }}
              </p>
              <h3 class="mt-1 text-[1.375rem] font-semibold">{{ t('home.courseExampleTitle') }}</h3>
            </div>
            <ol class="relative flex flex-col gap-4">
              <li
                v-for="(stop, index) in stops"
                :key="`${stop.name}-row`"
                class="relative flex items-center gap-3.5"
              >
                <span
                  v-if="index < stops.length - 1"
                  class="bg-line absolute top-12 left-[1.375rem] h-[calc(100%-1.25rem)] w-px"
                  aria-hidden="true"
                />
                <span class="stripe-light relative size-11 shrink-0 overflow-hidden rounded-md">
                  <img
                    v-if="stop.image"
                    :src="stop.image"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    class="h-full w-full object-cover"
                    @error="markBroken(stop.image)"
                  />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block text-[1.0625rem] font-semibold">{{ t(stop.name) }}</span>
                  <span class="text-muted text-sm">{{ stop.time }}</span>
                </span>
                <span
                  class="grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold"
                  :class="index === 0 ? 'bg-ink text-paper' : 'bg-site text-white'"
                >
                  {{ index + 1 }}
                </span>
              </li>
            </ol>
          </div>
        </article>
        <div class="flex min-w-0 flex-[1_1_400px] flex-col gap-3.5">
          <h3 class="text-xl font-semibold">{{ t('home.courseOthers') }}</h3>
          <ul class="flex flex-col gap-3.5">
            <li v-for="item in others" :key="item.title">
              <div
                class="border-line flex items-stretch overflow-hidden rounded-lg border bg-white shadow-sm"
              >
                <div class="stripe-light relative w-[132px] shrink-0 overflow-hidden">
                  <Skeleton v-if="pending" class="absolute inset-0" />
                  <img
                    v-else-if="item.image"
                    :src="item.image"
                    :alt="t(item.title)"
                    loading="lazy"
                    decoding="async"
                    class="absolute inset-0 h-full w-full object-cover"
                    @error="markBroken(item.image)"
                  />
                </div>
                <div class="flex min-w-0 flex-1 flex-col justify-center gap-1 px-4 py-4">
                  <p class="text-gold text-[0.6875rem] font-semibold tracking-wide">
                    {{ t('home.courseExample') }}
                  </p>
                  <p class="text-[1.0625rem] leading-snug font-semibold">{{ t(item.title) }}</p>
                  <p class="text-muted text-sm">{{ t(item.meta) }}</p>
                </div>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>
