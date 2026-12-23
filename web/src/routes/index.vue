<script setup lang="ts">
import { API_ROUTES, type Exhibition } from '@nest-vue/shared';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';

import BrandMark from '@/components/BrandMark.vue';
import ExhibitionCard from '@/components/exhibitions/ExhibitionCard.vue';
import HomeSearch from '@/components/home/HomeSearch.vue';
import Skeleton from '@/components/Skeleton.vue';
import { apiFetch } from '@/composables/useApi';
import { motionReduced, VIEW_EVENT } from '@/lib/viewPrefs';

const HERO_LIMIT = 5;
const HERO_MS = 6_000;

const { t } = useI18n();

const exhibitions = ref<Exhibition[]>([]);
const exhibitionsPending = ref(true);
const slideIndex = ref(0);
const paused = ref(false);
let timer: ReturnType<typeof setInterval> | undefined;

onMounted(async () => {
  window.addEventListener(VIEW_EVENT, onViewChange);
  try {
    exhibitions.value = await apiFetch<Exhibition[]>(`/${API_ROUTES.EXHIBITIONS}`);
  } catch {
    exhibitions.value = [];
  } finally {
    exhibitionsPending.value = false;
  }
});

onUnmounted(() => {
  window.removeEventListener(VIEW_EVENT, onViewChange);
  clearHeroTimer();
});

function onViewChange(): void {
  if (motionReduced()) clearHeroTimer();
  else armHeroTimer();
}

const ongoing = computed(() =>
  exhibitions.value.filter((item) => item.status === 'ongoing').slice(0, 4),
);
const slides = computed(() =>
  exhibitions.value
    .filter((item) => item.status === 'ongoing' && item.imageUrl)
    .slice(0, HERO_LIMIT),
);
const featured = computed(() => slides.value[slideIndex.value] ?? null);
const expanded = ref(false);
const titleEl = ref<HTMLElement | null>(null);
const summaryEl = ref<HTMLElement | null>(null);
const overflow = ref(false);

watch(featured, () => {
  expanded.value = false;
  void measureClamp();
});

async function measureClamp(): Promise<void> {
  await nextTick();
  overflow.value = isClamped(titleEl.value) || isClamped(summaryEl.value);
}

function isClamped(node: HTMLElement | null): boolean {
  return !!node && node.scrollHeight > node.clientHeight + 1;
}

watch(slides, (list) => {
  if (slideIndex.value >= list.length) slideIndex.value = 0;
  armHeroTimer();
});

function prefersStill(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function clearHeroTimer(): void {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
}

function armHeroTimer(): void {
  clearHeroTimer();
  if (paused.value || slides.value.length < 2 || prefersStill() || motionReduced()) return;
  timer = setInterval(() => {
    slideIndex.value = (slideIndex.value + 1) % slides.value.length;
  }, HERO_MS);
}

function showSlide(next: number): void {
  const count = slides.value.length;
  if (count === 0) return;
  slideIndex.value = (next + count) % count;
  armHeroTimer();
}

function holdHero(): void {
  paused.value = true;
  clearHeroTimer();
}

function releaseHero(event: MouseEvent | FocusEvent): void {
  const next = event.relatedTarget;
  const current = event.currentTarget;
  if (next instanceof Node && current instanceof Node && current.contains(next)) return;
  paused.value = false;
  armHeroTimer();
}
const siteSlots = 4;
const courseStops = [
  { name: 'home.courseStop1', time: '10:30' },
  { name: 'home.courseStop2', time: '12:00' },
  { name: 'home.courseStop3', time: '14:00' },
  { name: 'home.courseStop4', time: '16:30' },
] as const;
const courseOthers = [
  { title: 'home.courseOther1', meta: 'home.courseOther1Meta' },
  { title: 'home.courseOther2', meta: 'home.courseOther2Meta' },
  { title: 'home.courseOther3', meta: 'home.courseOther3Meta' },
] as const;
const eraTabs = [
  'home.eraAll',
  'home.eraThree',
  'home.eraGoryeo',
  'home.eraJoseon',
  'home.eraModern',
] as const;
const eras = [
  {
    id: 'three',
    key: 'home.eraThree',
    years: 'BC 57 – 668',
    tone: 'bg-ink text-paper',
    yearsTone: 'text-gold',
  },
  {
    id: 'goryeo',
    key: 'home.eraGoryeo',
    years: '918 – 1392',
    tone: 'bg-gold text-ink',
    yearsTone: '',
  },
  {
    id: 'joseon',
    key: 'home.eraJoseon',
    years: '1392 – 1897',
    tone: 'bg-bronze text-white',
    yearsTone: '',
  },
  {
    id: 'modern',
    key: 'home.eraModern',
    years: '1897 –',
    tone: 'border-ink bg-paper text-ink border',
    yearsTone: 'text-muted',
  },
] as const;
</script>

<template>
  <div>
    <section
      class="bg-ink text-paper"
      @pointerenter="holdHero"
      @pointerleave="releaseHero"
      @focusin="holdHero"
      @focusout="releaseHero"
    >
      <div class="mx-auto max-w-[1200px] px-6 pt-14 pb-24">
        <div
          class="grid grid-cols-1 gap-x-12 gap-y-4 lg:items-stretch lg:gap-y-0"
          :class="
            expanded
              ? 'lg:min-h-[340px] lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:grid-rows-[auto_auto_auto_auto_auto]'
              : 'lg:h-[340px] lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:grid-rows-[auto_auto_minmax(0,1fr)_auto_auto]'
          "
        >
          <p
            class="text-gold text-sm font-semibold tracking-[0.12em] lg:col-start-1 lg:row-start-1"
          >
            {{ featured ? t(`exhibitions.status.${featured.status}`) : t('home.heroEyebrow') }}
          </p>
          <h1
            ref="titleEl"
            class="max-w-[480px] text-[clamp(2rem,4.2vw,2.875rem)] leading-snug font-semibold tracking-tight lg:col-start-1 lg:row-start-2"
            :class="expanded ? '' : 'line-clamp-2'"
          >
            {{ featured ? featured.title : t('home.heroTitle') }}
          </h1>
          <div
            class="h-[260px] min-w-0 lg:col-start-2 lg:row-span-5 lg:row-start-1 lg:h-[340px] lg:self-center"
          >
            <img
              v-if="featured?.imageUrl"
              :src="featured.imageUrl"
              alt=""
              class="h-full w-full object-contain lg:object-right"
            />
            <BrandMark v-else-if="!exhibitionsPending" class="h-full rounded-md" />
          </div>
          <p
            ref="summaryEl"
            class="text-paper/80 max-w-[480px] text-base lg:col-start-1 lg:row-start-3 lg:min-h-0"
            :class="expanded ? '' : 'line-clamp-3 lg:overflow-hidden'"
          >
            {{ featured ? featured.summary : t('home.heroBody') }}
          </p>
          <div class="h-5 lg:col-start-1 lg:row-start-4 lg:mt-2">
            <button
              v-if="overflow || expanded"
              type="button"
              class="text-paper/80 hover:text-paper text-sm"
              :aria-expanded="expanded"
              @click="expanded = !expanded"
            >
              {{ expanded ? t('home.heroLess') : t('home.heroMore') }}
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-3 lg:col-start-1 lg:row-start-5 lg:mt-3">
            <RouterLink
              :to="featured ? `/exhibitions/${featured.id}` : '/exhibitions'"
              class="bg-gold text-ink hover:bg-gold-hover inline-flex min-h-12 items-center rounded-md px-5 text-base font-semibold"
            >
              {{ featured ? t('exhibitions.readMore') : t('home.heroCta') }}
            </RouterLink>
            <template v-if="slides.length > 1">
              <button
                type="button"
                class="border-paper/40 hover:border-paper inline-flex size-12 items-center justify-center rounded-md border text-lg"
                :aria-label="t('home.heroPrev')"
                @click="showSlide(slideIndex - 1)"
              >
                ‹
              </button>
              <span class="text-paper/80 text-[0.9375rem]"
                >{{ slideIndex + 1 }} / {{ slides.length }}</span
              >
              <button
                type="button"
                class="border-paper/40 hover:border-paper inline-flex size-12 items-center justify-center rounded-md border text-lg"
                :aria-label="t('home.heroNext')"
                @click="showSlide(slideIndex + 1)"
              >
                ›
              </button>
            </template>
          </div>
        </div>
      </div>
    </section>

    <HomeSearch />

    <section class="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 pt-[72px] pb-20">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <h2 class="text-[1.875rem] font-semibold tracking-tight">
          {{ t('home.exhibitionsTitle') }}
        </h2>
        <RouterLink
          to="/exhibitions"
          class="hover:text-ink inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-4"
        >
          {{ t('home.seeAll') }}
        </RouterLink>
      </div>
      <div v-if="exhibitionsPending" aria-busy="true">
        <p class="sr-only">{{ t('home.exhibitionsLoading') }}</p>
        <ul class="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-5">
          <li
            v-for="n in 4"
            :key="n"
            class="bg-paper border-line overflow-hidden rounded-lg border"
          >
            <Skeleton class="aspect-[250/190]" />
            <div class="space-y-2 p-[18px]">
              <Skeleton class="h-4 w-3/4" />
              <Skeleton class="h-3 w-1/2" />
            </div>
          </li>
        </ul>
      </div>
      <p v-else-if="ongoing.length === 0" class="text-muted text-sm">
        {{ t('exhibitions.empty') }}
      </p>
      <ul v-else class="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-5">
        <li v-for="item in ongoing" :key="item.id">
          <ExhibitionCard :exhibition="item" />
        </li>
      </ul>
    </section>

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
            class="border-line flex min-w-0 flex-[1_1_460px] flex-col gap-5 rounded-lg border bg-white p-7 shadow-sm"
          >
            <div>
              <p class="text-bronze text-sm font-semibold">
                {{ t('home.courseExample') }}
                <span aria-hidden="true"> · </span>
                {{ t('home.courseExamplePlace') }}
              </p>
              <h3 class="mt-1 text-[1.375rem] font-semibold">{{ t('home.courseExampleTitle') }}</h3>
            </div>
            <ol class="flex flex-col gap-3">
              <li
                v-for="(stop, index) in courseStops"
                :key="stop.name"
                class="flex items-center gap-3.5"
              >
                <span
                  class="grid size-9 shrink-0 place-items-center rounded-full text-base font-semibold"
                  :class="index === 0 ? 'bg-ink text-paper' : 'bg-site text-white'"
                >
                  {{ index + 1 }}
                </span>
                <span class="min-w-0 flex-1 text-[1.0625rem] font-semibold">{{
                  t(stop.name)
                }}</span>
                <span class="text-muted text-[0.9375rem]">{{ stop.time }}</span>
              </li>
            </ol>
          </article>
          <div class="flex min-w-0 flex-[1_1_400px] flex-col gap-3.5">
            <h3 class="text-xl font-semibold">{{ t('home.courseOthers') }}</h3>
            <ul class="flex flex-col gap-3.5">
              <li v-for="item in courseOthers" :key="item.title">
                <div class="bg-cream flex items-center gap-4 rounded-lg p-3.5">
                  <div class="stripe-light size-[88px] shrink-0 rounded-md"></div>
                  <div class="min-w-0">
                    <p class="text-gold text-[0.6875rem]">{{ t('home.courseExample') }}</p>
                    <p class="truncate text-[1.0625rem] font-semibold">{{ t(item.title) }}</p>
                    <p class="text-muted text-sm">{{ t(item.meta) }}</p>
                  </div>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>

    <section class="bg-ink text-paper mb-20">
      <div class="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-20">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <h2 class="text-[1.875rem] font-semibold tracking-tight">{{ t('home.sitesTitle') }}</h2>
          <RouterLink
            to="/sites"
            class="hover:text-paper inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-4"
          >
            {{ t('home.seeAll') }}
          </RouterLink>
        </div>
        <div class="flex flex-wrap gap-2" role="group" :aria-label="t('home.erasTitle')">
          <span
            v-for="(tab, index) in eraTabs"
            :key="tab"
            class="inline-flex min-h-11 items-center rounded-md border-[1.5px] px-[18px] text-[0.9375rem] font-semibold"
            :class="index === 0 ? 'border-gold bg-gold text-ink' : 'border-paper text-paper'"
          >
            {{ t(tab) }}
          </span>
        </div>
        <ul class="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-5">
          <li v-for="n in siteSlots" :key="n" class="flex flex-col gap-3">
            <div class="stripe-dark aspect-[5/4] rounded-lg" />
            <p class="text-paper/80 text-lg font-semibold">{{ t('home.placeholderTitle') }}</p>
          </li>
        </ul>
      </div>
    </section>

    <section id="eras" class="mx-auto flex max-w-[1200px] scroll-mt-20 flex-col gap-6 px-6 pb-20">
      <h2 class="text-[1.875rem] font-semibold tracking-tight">{{ t('home.erasTitle') }}</h2>
      <ul class="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-5">
        <li v-for="era in eras" :key="era.id" class="overflow-hidden rounded-lg" :class="era.tone">
          <div class="flex min-h-[168px] flex-col justify-between p-6">
            <p class="text-[0.9375rem] font-semibold" :class="era.yearsTone">{{ era.years }}</p>
            <p class="text-2xl font-semibold">{{ t(era.key) }}</p>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
