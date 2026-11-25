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
const siteSlots = 6;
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
  { id: 'three', key: 'home.eraThree', years: 'BC 57 – 668', tone: 'bg-ink text-paper' },
  { id: 'goryeo', key: 'home.eraGoryeo', years: '918 – 1392', tone: 'bg-bronze text-paper' },
  { id: 'joseon', key: 'home.eraJoseon', years: '1392 – 1897', tone: 'bg-gold text-ink' },
  { id: 'modern', key: 'home.eraModern', years: '1897 –', tone: 'bg-[#2a241e] text-paper' },
] as const;
</script>

<template>
  <div>
    <section
      class="stripe-dark text-paper relative overflow-hidden"
      :class="expanded ? 'min-h-[calc(100svh-4rem)]' : 'h-[calc(100svh-4rem)]'"
      @pointerenter="holdHero"
      @pointerleave="releaseHero"
      @focusin="holdHero"
      @focusout="releaseHero"
    >
      <div
        class="relative mx-auto grid h-full max-w-7xl items-end gap-8 px-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,46%)]"
        :class="expanded ? 'min-h-[calc(100svh-4rem)]' : ''"
      >
        <div class="pt-10 pb-20">
          <p class="text-gold text-xs tracking-widest uppercase">
            {{ featured ? t(`exhibitions.status.${featured.status}`) : t('home.heroEyebrow') }}
          </p>
          <h1
            ref="titleEl"
            class="mt-3 max-w-xl text-3xl font-semibold sm:text-4xl"
            :class="expanded ? '' : 'line-clamp-2'"
          >
            {{ featured ? featured.title : t('home.heroTitle') }}
          </h1>
          <p
            ref="summaryEl"
            class="text-paper/80 mt-3 max-w-lg text-sm"
            :class="expanded ? '' : 'line-clamp-3'"
          >
            {{ featured ? featured.summary : t('home.heroBody') }}
          </p>
          <button
            v-if="overflow || expanded"
            type="button"
            class="text-paper/80 hover:text-paper mt-3 w-fit text-sm"
            :aria-expanded="expanded"
            @click="expanded = !expanded"
          >
            {{ expanded ? t('home.heroLess') : t('home.heroMore') }}
          </button>
          <div class="mt-6 flex flex-wrap items-center gap-3">
            <RouterLink
              :to="featured ? `/exhibitions/${featured.id}` : '/exhibitions'"
              class="bg-gold text-ink hover:bg-gold-hover inline-flex w-fit rounded-md px-4 py-2 text-sm font-medium"
            >
              {{ featured ? t('exhibitions.readMore') : t('home.heroCta') }}
            </RouterLink>
            <template v-if="slides.length > 1">
              <button
                type="button"
                class="border-paper/40 hover:border-paper inline-flex h-9 w-9 items-center justify-center rounded-full border text-lg"
                :aria-label="t('home.heroPrev')"
                @click="showSlide(slideIndex - 1)"
              >
                ‹
              </button>
              <button
                type="button"
                class="border-paper/40 hover:border-paper inline-flex h-9 w-9 items-center justify-center rounded-full border text-lg"
                :aria-label="t('home.heroNext')"
                @click="showSlide(slideIndex + 1)"
              >
                ›
              </button>
              <div
                class="flex items-center gap-2"
                role="tablist"
                :aria-label="t('home.heroSlides')"
              >
                <button
                  v-for="(slide, index) in slides"
                  :key="slide.id"
                  type="button"
                  role="tab"
                  class="h-2 rounded-full"
                  :class="index === slideIndex ? 'bg-gold w-6' : 'bg-paper/45 w-2'"
                  :aria-selected="index === slideIndex"
                  :aria-label="t('home.heroSlide', { title: slide.title })"
                  @click="showSlide(index)"
                />
              </div>
            </template>
          </div>
        </div>
        <div class="hidden h-full pb-14 lg:block">
          <img
            v-if="featured?.imageUrl"
            :src="featured.imageUrl"
            alt=""
            class="h-full w-full object-contain object-bottom"
          />
          <BrandMark v-else-if="!exhibitionsPending" class="h-full rounded-md" />
        </div>
      </div>
    </section>

    <HomeSearch />

    <section class="mx-auto max-w-7xl px-6 pb-16">
      <div class="mb-6 flex items-end justify-between">
        <div>
          <p class="text-muted text-xs tracking-widest uppercase">
            {{ t('home.exhibitionsEyebrow') }}
          </p>
          <h2 class="mt-1 text-2xl font-semibold">{{ t('home.exhibitionsTitle') }}</h2>
        </div>
        <RouterLink to="/exhibitions" class="text-muted hover:text-ink text-sm">
          {{ t('home.seeAll') }}
        </RouterLink>
      </div>
      <div v-if="exhibitionsPending" aria-busy="true">
        <p class="sr-only">{{ t('home.exhibitionsLoading') }}</p>
        <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <li v-for="n in 4" :key="n" class="bg-paper overflow-hidden rounded-md shadow-sm">
            <Skeleton class="h-40" />
            <div class="space-y-2 p-4">
              <Skeleton class="h-4 w-3/4" />
              <Skeleton class="h-3 w-1/2" />
            </div>
          </li>
        </ul>
      </div>
      <p v-else-if="ongoing.length === 0" class="text-muted text-sm">
        {{ t('exhibitions.empty') }}
      </p>
      <ul v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <li v-for="item in ongoing" :key="item.id">
          <ExhibitionCard :exhibition="item" />
        </li>
      </ul>
    </section>

    <section class="mx-auto max-w-7xl px-6 pb-16">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 class="text-2xl font-semibold">{{ t('home.courseTitle') }}</h2>
          <p class="text-muted mt-2 max-w-xl text-sm">{{ t('home.courseLead') }}</p>
        </div>
        <RouterLink
          to="/plans/new"
          class="bg-gold text-ink hover:bg-gold-hover rounded-md px-4 py-2 text-sm font-medium"
        >
          {{ t('home.courseCta') }}
        </RouterLink>
      </div>
      <div class="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <article class="rounded-lg bg-white p-5 shadow-sm">
          <p class="text-muted text-xs">
            {{ t('home.courseExample') }}
            <span aria-hidden="true"> · </span>
            {{ t('home.courseExamplePlace') }}
          </p>
          <h3 class="mt-1 font-semibold">{{ t('home.courseExampleTitle') }}</h3>
          <ol class="mt-4 space-y-3">
            <li
              v-for="(stop, index) in courseStops"
              :key="stop.name"
              class="flex items-center gap-3"
            >
              <span
                class="bg-ink text-paper grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs"
              >
                {{ index + 1 }}
              </span>
              <span class="min-w-0 flex-1 text-sm">{{ t(stop.name) }}</span>
              <span class="text-muted text-xs">{{ stop.time }}</span>
            </li>
          </ol>
        </article>
        <div>
          <p class="text-sm font-medium">{{ t('home.courseOthers') }}</p>
          <ul class="mt-3 space-y-3">
            <li v-for="item in courseOthers" :key="item.title">
              <div class="flex items-center gap-3 rounded-lg bg-white p-3 shadow-sm">
                <div class="stripe-light h-14 w-16 shrink-0 rounded-md"></div>
                <div class="min-w-0">
                  <p class="text-gold text-[11px]">{{ t('home.courseExample') }}</p>
                  <p class="truncate text-sm font-medium">{{ t(item.title) }}</p>
                  <p class="text-muted text-xs">{{ t(item.meta) }}</p>
                </div>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="bg-ink text-paper py-16">
      <div class="mx-auto max-w-7xl px-6">
        <div class="mb-6 flex items-end justify-between">
          <div>
            <p class="text-gold text-xs tracking-widest uppercase">{{ t('home.sitesEyebrow') }}</p>
            <h2 class="mt-1 text-2xl font-semibold">{{ t('home.sitesTitle') }}</h2>
          </div>
          <RouterLink to="/sites" class="text-paper/70 hover:text-paper text-sm">
            {{ t('home.seeAll') }}
          </RouterLink>
        </div>
        <div class="mb-6 flex flex-wrap gap-2 text-xs">
          <span
            v-for="tab in eraTabs"
            :key="tab"
            class="border-paper/20 text-paper/70 rounded-full border px-3 py-1"
          >
            {{ t(tab) }}
          </span>
        </div>
        <ul class="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <li v-for="n in siteSlots" :key="n" class="overflow-hidden rounded-md">
            <div class="stripe-dark h-36 border border-white/10" />
            <p class="text-paper/80 p-3 text-sm">{{ t('home.placeholderTitle') }}</p>
          </li>
        </ul>
      </div>
    </section>

    <section id="eras" class="mx-auto max-w-7xl scroll-mt-20 px-6 py-16">
      <p class="text-muted text-xs tracking-widest uppercase">{{ t('home.erasEyebrow') }}</p>
      <h2 class="mt-1 text-2xl font-semibold">{{ t('home.erasTitle') }}</h2>
      <ul class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <li v-for="era in eras" :key="era.id" class="overflow-hidden rounded-md" :class="era.tone">
          <div class="flex h-52 flex-col justify-end p-5">
            <p class="text-xs opacity-80">{{ era.years }}</p>
            <p class="text-lg font-semibold">{{ t(era.key) }}</p>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
