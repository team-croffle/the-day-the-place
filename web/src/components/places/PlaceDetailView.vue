<script setup lang="ts">
import {
  API_ROUTES,
  PLACE_KIND_LABELS,
  type Exhibition,
  type PlaceDetail,
  type ReviewItem,
  type ReviewList,
  type VisitItem,
  type Paginated,
  type PlaceKind,
  type RelicDetail,
  type RelicSummary,
} from '@nest-vue/shared';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';

import ExhibitionCard from '@/components/exhibitions/ExhibitionCard.vue';
import PageNav from '@/components/PageNav.vue';
import FavoriteControl from '@/components/places/FavoriteControl.vue';
import ReviewStars from '@/components/places/ReviewStars.vue';
import Skeleton from '@/components/Skeleton.vue';
import { ApiError, apiFetch, apiUrl } from '@/composables/useApi';
import { useFavoriteMarks } from '@/composables/useFavoriteMarks';
import { reviewReasonKey } from '@/lib/checkIn';

const props = defineProps<{
  kind: PlaceKind;
  id: string;
  listPath: string;
  listTitleKey: string;
}>();

const { t, locale } = useI18n();

const place = ref<PlaceDetail | null>(null);
const favoriteTargets = computed(() => {
  const current = place.value;
  if (!current) return [];
  return [
    {
      source: current.source,
      id: current.id,
      name: current.name,
      kind: current.kind,
    },
  ];
});
const favorites = useFavoriteMarks(favoriteTargets);

function toggleFavorite(): void {
  const target = favoriteTargets.value[0];
  if (target) void favorites.toggle(target);
}
const exhibitions = ref<Exhibition[]>([]);
const exhibitionsError = ref<string | null>(null);
const relics = ref<Paginated<RelicSummary> | null>(null);
const relicPage = ref(1);
const relicPageInput = ref('1');
const relicQueryInput = ref('');
const relicQuery = ref('');
const relicsError = ref<string | null>(null);
const relicsPending = ref(false);
const relicDetail = ref<RelicDetail | null>(null);
const relicOpen = ref<RelicSummary | null>(null);
const relicDetailError = ref<string | null>(null);
const error = ref<string | null>(null);
const pending = ref(false);
const tab = ref<
  'intro' | 'gallery' | 'visit' | 'directions' | 'exhibitions' | 'relics' | 'reviews'
>('intro');
const openIndex = ref<number | null>(null);
const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

const gallery = computed(() => {
  const current = place.value;
  if (!current) {
    return [];
  }
  const listed = current.images?.filter((src) => src.length > 0) ?? [];
  if (listed.length > 0) {
    return listed;
  }
  return current.image ? [current.image] : [];
});

const ongoingExhibitions = computed(() =>
  exhibitions.value.filter((item) => item.status === 'ongoing'),
);

const openSrc = computed(() =>
  openIndex.value === null ? null : (gallery.value[openIndex.value] ?? null),
);

const kindText = computed(() =>
  place.value ? PLACE_KIND_LABELS[place.value.kind][locale.value === 'en' ? 'en' : 'ko'] : '',
);

const directionsUrl = computed(() => {
  if (!place.value) {
    return '';
  }
  return `https://map.kakao.com/link/to/${encodeURIComponent(place.value.name)},${place.value.lat},${place.value.lng}`;
});

const tabs = computed(() =>
  props.kind === 'museum'
    ? (['intro', 'exhibitions', 'relics', 'visit', 'directions', 'reviews'] as const)
    : (['intro', 'gallery', 'visit', 'directions', 'reviews'] as const),
);
const reviews = ref<ReviewItem[]>([]);
const myVisits = ref<VisitItem[]>([]);
const reviewsPending = ref(false);
const reviewsError = ref<string | null>(null);
const reviewBody = ref('');
const reviewRating = ref(0);
const reviewVisitId = ref('');
const reviewBusy = ref(false);
const writingOpen = ref(false);
const editingId = ref<string | null>(null);
const reviewPage = ref(1);
const reviewTotal = ref(0);
const reviewTotalPages = ref(0);
const ratingAverage = ref<number | null>(null);
const mineUnverified = ref(false);
const openVisits = computed(() => myVisits.value.filter((item) => !item.reviewId));
const hasUnverified = computed(() => mineUnverified.value);
let applyingReviewPage = false;
const loggedIn = computed(() => Boolean(favorites.session.value.data));
const sessionPending = computed(() => favorites.session.value.isPending);

const designationLine = computed(() => {
  const items = place.value?.designations;
  if (!items || items.length === 0) {
    return '';
  }
  return [...new Set(items.map((item) => item.kind).filter((kind) => kind.length > 0))].join(' · ');
});

async function sharePlace(): Promise<void> {
  const url = window.location.href;
  const title = place.value?.name ?? document.title;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, url });
    } catch {
      // 공유 시트를 닫은 경우다.
    }
    return;
  }
  await navigator.clipboard.writeText(url);
  copied.value = true;
  if (copiedTimer !== undefined) {
    clearTimeout(copiedTimer);
  }
  copiedTimer = setTimeout(() => {
    copied.value = false;
  }, 2000);
}

async function load(id: string): Promise<void> {
  pending.value = true;
  error.value = null;
  place.value = null;
  exhibitions.value = [];
  exhibitionsError.value = null;
  relics.value = null;
  relicPage.value = 1;
  relicPageInput.value = '1';
  relicQueryInput.value = '';
  relicQuery.value = '';
  relicsError.value = null;
  relicDetail.value = null;
  relicOpen.value = null;
  relicDetailError.value = null;
  tab.value = 'intro';
  openIndex.value = null;
  reviews.value = [];
  myVisits.value = [];
  reviewsError.value = null;
  reviewBody.value = '';
  reviewRating.value = 0;
  reviewVisitId.value = '';
  editingId.value = null;
  writingOpen.value = false;
  reviewPage.value = 1;
  reviewTotal.value = 0;
  reviewTotalPages.value = 0;
  ratingAverage.value = null;
  mineUnverified.value = false;
  copied.value = false;
  try {
    const detail = await apiFetch<PlaceDetail>(`/${API_ROUTES.PLACES}/tour/${id}`);
    if (detail.kind !== props.kind) {
      error.value = t('places.notFound');
      return;
    }
    place.value = detail;
    if (props.kind === 'museum') {
      void loadExhibitions(detail.source, detail.id);
    }
  } catch (cause) {
    error.value =
      cause instanceof ApiError && cause.status === 404
        ? t('places.notFound')
        : cause instanceof Error
          ? cause.message
          : String(cause);
  } finally {
    pending.value = false;
  }
}

async function loadRelics(id: string, page = 1): Promise<void> {
  relicsPending.value = true;
  relicsError.value = null;
  relicDetail.value = null;
  relicOpen.value = null;
  relicDetailError.value = null;
  try {
    const params = new URLSearchParams({ page: String(page) });
    if (relicQuery.value) {
      params.set('q', relicQuery.value);
    }
    relics.value = await apiFetch<Paginated<RelicSummary>>(
      `/${API_ROUTES.PLACES}/tour/${id}/relics?${params}`,
    );
    relicPage.value = relics.value.page;
    relicPageInput.value = String(relics.value.page);
  } catch (cause) {
    relics.value = null;
    relicsError.value = cause instanceof Error ? cause.message : t('places.relicsError');
  } finally {
    relicsPending.value = false;
  }
}

function showRelicPage(page: number): void {
  if (!place.value || relicsPending.value) {
    return;
  }
  void loadRelics(place.value.id, page);
}

function submitRelicSearch(): void {
  if (!place.value || relicsPending.value) {
    return;
  }
  relicQuery.value = relicQueryInput.value.trim();
  void loadRelics(place.value.id, 1);
}

function submitRelicPage(): void {
  const raw = Number(relicPageInput.value);
  if (!Number.isInteger(raw)) {
    relicPageInput.value = String(relicPage.value);
    return;
  }
  const last = relics.value?.totalPages ?? raw;
  const page = last > 0 ? Math.min(Math.max(1, raw), last) : Math.max(1, raw);
  relicPageInput.value = String(page);
  showRelicPage(page);
}

async function openRelic(relic: RelicSummary): Promise<void> {
  relicOpen.value = relic;
  relicDetail.value = null;
  relicDetailError.value = null;
  try {
    relicDetail.value = await apiFetch<RelicDetail>(
      `/${API_ROUTES.PLACES}/tour/${props.id}/relics/${relic.id}`,
    );
  } catch (cause) {
    relicDetail.value = null;
    relicDetailError.value = cause instanceof Error ? cause.message : t('places.relicsError');
  }
}

function closeRelic(): void {
  relicOpen.value = null;
  relicDetail.value = null;
  relicDetailError.value = null;
}

function onRelicKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') closeRelic();
}

function relicImage(id: string): string {
  return apiUrl(`/${API_ROUTES.PLACES}/tour/${props.id}/relics/${id}/image`);
}

async function loadExhibitions(source: string, id: string): Promise<void> {
  exhibitions.value = [];
  exhibitionsError.value = null;
  try {
    const params = new URLSearchParams({ placeSource: source, placeId: id });
    exhibitions.value = await apiFetch<Exhibition[]>(`/${API_ROUTES.EXHIBITIONS}?${params}`);
  } catch (cause) {
    exhibitionsError.value = cause instanceof Error ? cause.message : t('places.exhibitionsError');
  }
}

function closePhoto(): void {
  openIndex.value = null;
}

function stepPhoto(delta: number): void {
  if (openIndex.value === null || gallery.value.length === 0) {
    return;
  }
  const count = gallery.value.length;
  openIndex.value = (openIndex.value + delta + count) % count;
}

function onPhotoKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    closePhoto();
  }
}

watch(openSrc, (src) => {
  if (src) {
    window.addEventListener('keydown', onPhotoKeydown);
  } else {
    window.removeEventListener('keydown', onPhotoKeydown);
  }
});

watch(relicOpen, (relic) => {
  if (relic) {
    window.addEventListener('keydown', onRelicKeydown);
  } else {
    window.removeEventListener('keydown', onRelicKeydown);
  }
});

onUnmounted(() => {
  window.removeEventListener('keydown', onPhotoKeydown);
  window.removeEventListener('keydown', onRelicKeydown);
  if (copiedTimer !== undefined) {
    clearTimeout(copiedTimer);
  }
});

function draftKey(): string {
  const current = place.value;
  return current ? `dayplace-review:${current.source}:${current.id}` : '';
}

async function loadReviews(): Promise<void> {
  const current = place.value;
  if (!current || sessionPending.value) return;
  reviewsPending.value = true;
  reviewsError.value = null;
  try {
    const params = new URLSearchParams({
      source: current.source,
      placeId: current.id,
      page: String(reviewPage.value),
    });
    const list = await apiFetch<ReviewList>(`/${API_ROUTES.REVIEWS}?${params}`);
    const visits = loggedIn.value ? await apiFetch<VisitItem[]>(`/${API_ROUTES.VISITS}`) : [];
    reviews.value = list.items;
    reviewTotal.value = list.total;
    reviewTotalPages.value = list.totalPages;
    ratingAverage.value = list.average;
    mineUnverified.value = list.mineUnverified;
    if (list.page !== reviewPage.value) {
      applyingReviewPage = true;
      reviewPage.value = list.page;
      applyingReviewPage = false;
    }
    myVisits.value = visits.filter(
      (item) => item.source === current.source && item.placeId === current.id,
    );
  } catch (cause) {
    reviews.value = [];
    reviewTotal.value = 0;
    reviewTotalPages.value = 0;
    ratingAverage.value = null;
    mineUnverified.value = false;
    reviewsError.value =
      cause instanceof ApiError
        ? t(reviewReasonKey(cause.message))
        : t('places.reviewError.unknown');
  } finally {
    reviewsPending.value = false;
  }
}

function starPointLabel(star: number): string {
  return t('places.reviewRatingValue', { n: star });
}

function toggleWrite(): void {
  writingOpen.value = !writingOpen.value;
  if (writingOpen.value) return;
  editingId.value = null;
  reviewRating.value = 0;
  reviewVisitId.value = '';
}

async function submitReview(): Promise<void> {
  const current = place.value;
  if (!current || reviewBusy.value || reviewRating.value < 1) return;
  reviewBusy.value = true;
  reviewsError.value = null;
  try {
    if (editingId.value) {
      await apiFetch<ReviewItem>(`/${API_ROUTES.REVIEWS}/${editingId.value}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: reviewBody.value, rating: reviewRating.value }),
      });
    } else {
      await apiFetch<ReviewItem>(`/${API_ROUTES.REVIEWS}`, {
        method: 'POST',
        body: JSON.stringify({
          source: current.source,
          placeId: current.id,
          name: current.name,
          kind: current.kind,
          body: reviewBody.value,
          rating: reviewRating.value,
          visitId: reviewVisitId.value || null,
        }),
      });
      const key = draftKey();
      if (key) localStorage.removeItem(key);
    }
    reviewBody.value = '';
    reviewRating.value = 0;
    reviewVisitId.value = '';
    editingId.value = null;
    writingOpen.value = false;
    if (reviewPage.value !== 1) reviewPage.value = 1;
    else await loadReviews();
  } catch (cause) {
    reviewsError.value =
      cause instanceof ApiError
        ? t(reviewReasonKey(cause.message))
        : t('places.reviewError.unknown');
  } finally {
    reviewBusy.value = false;
  }
}

function editReview(item: ReviewItem): void {
  editingId.value = item.id;
  reviewBody.value = item.body;
  reviewRating.value = item.rating;
  reviewVisitId.value = '';
  writingOpen.value = true;
}

async function deleteReview(id: string): Promise<void> {
  reviewsError.value = null;
  try {
    await apiFetch<void>(`/${API_ROUTES.REVIEWS}/${id}`, { method: 'DELETE' });
    if (editingId.value === id) {
      editingId.value = null;
      reviewBody.value = '';
      reviewRating.value = 0;
      writingOpen.value = false;
    }
    await loadReviews();
  } catch (cause) {
    reviewsError.value =
      cause instanceof ApiError
        ? t(reviewReasonKey(cause.message))
        : t('places.reviewError.unknown');
  }
}

watch(tab, (value) => {
  if (value === 'relics' && place.value && relics.value === null && !relicsPending.value) {
    void loadRelics(place.value.id);
  }
  if (value === 'reviews') {
    const key = draftKey();
    if (loggedIn.value && key && !editingId.value && reviewBody.value === '') {
      reviewBody.value = localStorage.getItem(key) ?? '';
    }
    void loadReviews();
  }
});

watch(
  () => `${sessionPending.value}:${favorites.session.value.data?.user.id ?? ''}`,
  () => {
    if (sessionPending.value || tab.value !== 'reviews') return;
    void loadReviews();
  },
);

watch(reviewPage, (page, previous) => {
  if (applyingReviewPage || page === previous || tab.value !== 'reviews') return;
  void loadReviews();
});

watch(reviewBody, (value) => {
  const key = draftKey();
  if (!key || editingId.value) return;
  if (value) localStorage.setItem(key, value);
  else localStorage.removeItem(key);
});

watch(
  () => props.id,
  (id) => {
    if (id) {
      void load(id);
    }
  },
  { immediate: true },
);
</script>

<template>
  <div>
    <div v-if="pending" aria-busy="true">
      <p class="sr-only">{{ t('places.loading') }}</p>
      <Skeleton class="h-72" />
      <div class="mx-auto max-w-[1200px] space-y-3 px-6 py-10">
        <Skeleton class="h-4 w-2/3" />
        <Skeleton class="h-4 w-1/2" />
      </div>
    </div>
    <div v-else-if="error" class="mx-auto max-w-[1200px] px-6 py-16">
      <p role="alert">{{ error }}</p>
      <RouterLink :to="listPath" class="text-gold mt-4 inline-block text-sm">
        {{ t('places.backToList') }}
      </RouterLink>
    </div>
    <template v-else-if="place">
      <section class="bg-ink text-paper">
        <div class="mx-auto max-w-[1200px] px-6 pt-8 pb-10">
          <p class="text-paper/70 text-sm">
            <RouterLink to="/" class="hover:text-paper">{{ t('places.home') }}</RouterLink>
            <span aria-hidden="true"> / </span>
            <RouterLink :to="listPath" class="hover:text-paper">{{ t(listTitleKey) }}</RouterLink>
            <span aria-hidden="true"> / </span>
            <span>{{ place.name }}</span>
          </p>
          <div class="mt-8 flex flex-wrap items-start gap-10">
            <div class="min-w-0 flex-[999_1_440px]">
              <div class="flex flex-wrap gap-2">
                <span
                  class="bg-gold text-ink inline-flex min-h-8 items-center rounded-md px-2.5 text-sm font-semibold"
                >
                  {{ kindText }}
                </span>
                <span
                  v-if="place.category && place.category !== kindText"
                  class="border-paper/40 inline-flex min-h-8 items-center rounded-md border px-2.5 text-sm"
                >
                  {{ place.category }}
                </span>
              </div>
              <h1
                class="mt-4 max-w-[480px] text-[clamp(2rem,4vw,2.75rem)] leading-snug font-semibold tracking-tight"
              >
                {{ place.name }}
              </h1>
              <p v-if="place.address" class="text-paper/80 mt-3 flex items-start gap-2 text-base">
                <span aria-hidden="true">⌖</span>
                {{ place.address }}
              </p>
              <p class="text-paper/80 mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span v-if="favorites.countOf(place.source, place.id) !== null">
                  {{ t('places.favoriteCount', { n: favorites.countOf(place.source, place.id) }) }}
                </span>
                <span v-if="kind === 'museum' && ongoingExhibitions.length > 0">
                  {{ t('places.exhibitionLive', { n: ongoingExhibitions.length }) }}
                </span>
                <span v-if="kind === 'site' && designationLine">{{ designationLine }}</span>
              </p>
            </div>
            <div class="relative h-[220px] min-w-0 flex-[1_1_420px] overflow-hidden rounded-lg">
              <img
                v-if="gallery[0]"
                :src="gallery[0]"
                :alt="place.name"
                class="absolute inset-0 h-full w-full object-cover"
              />
              <div v-else class="stripe-dark absolute inset-0 flex items-center justify-center">
                <p class="text-paper/80 text-sm">{{ t('exhibitions.noImage') }}</p>
              </div>
              <button
                v-if="gallery.length > 0"
                type="button"
                class="bg-ink/80 text-paper absolute right-3 bottom-3 inline-flex min-h-11 items-center rounded-md px-3 text-sm"
                @click="openIndex = 0"
              >
                {{ t('places.photoAll', { n: gallery.length }) }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <div class="border-line border-b bg-white">
        <div class="mx-auto flex max-w-[1200px] flex-wrap items-end justify-between gap-3 px-6">
          <div class="flex gap-1 overflow-x-auto">
            <button
              v-for="item in tabs"
              :key="item"
              type="button"
              class="inline-flex min-h-[52px] shrink-0 items-center border-b-[3px] px-4 text-base font-semibold"
              :class="tab === item ? 'border-gold text-ink' : 'text-muted border-transparent'"
              @click="tab = item"
            >
              {{ t(`places.tab.${item}`) }}
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-2 py-2">
            <FavoriteControl
              bar
              :count="favorites.countOf(place.source, place.id)"
              :saved="favorites.isSaved(place.source, place.id)"
              :logged-in="Boolean(favorites.session.value.data)"
              :session-pending="favorites.session.value.isPending"
              :busy="favorites.isBusy(place.source, place.id)"
              @toggle="toggleFavorite"
            />
            <button
              type="button"
              class="border-line inline-flex min-h-11 items-center rounded-md border bg-white px-4 text-sm font-semibold"
              @click="sharePlace"
            >
              {{ t('places.share') }}
            </button>
            <RouterLink
              to="/plans/new"
              class="bg-gold text-ink hover:bg-gold-hover inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold"
            >
              {{ t('places.planStart') }}
            </RouterLink>
            <a
              :href="directionsUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="bg-ink text-paper hover:bg-ink/90 inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold"
            >
              {{ t('places.directionsCta') }}
            </a>
          </div>
        </div>
        <p v-if="copied" class="text-muted mx-auto max-w-[1200px] px-6 pb-2 text-sm" role="status">
          {{ t('places.linkCopied') }}
        </p>
      </div>

      <div class="mx-auto max-w-[1200px] px-6 py-10">
        <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div class="min-w-0">
            <template v-if="tab === 'intro'">
              <h2 class="text-2xl font-semibold">{{ t('places.tab.intro') }}</h2>
              <p class="mt-4 max-w-[620px] text-base leading-relaxed whitespace-pre-line">
                {{ place.description || place.summary || t('places.noIntro') }}
              </p>
              <div v-if="gallery.length > 0" class="mt-10">
                <h2 class="text-2xl font-semibold">{{ t('places.photos') }}</h2>
                <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <button
                    v-for="(src, index) in gallery"
                    :key="src"
                    type="button"
                    class="bg-line aspect-[4/3] overflow-hidden rounded-md"
                    :aria-label="t('places.openPhoto')"
                    @click="openIndex = index"
                  >
                    <img
                      :src="src"
                      alt=""
                      loading="lazy"
                      decoding="async"
                      class="h-full w-full object-cover"
                    />
                  </button>
                </div>
              </div>
            </template>
            <template v-else-if="tab === 'gallery'">
              <h2 class="text-2xl font-semibold">{{ t('places.tab.gallery') }}</h2>
              <p v-if="gallery.length === 0" class="text-muted mt-4 text-sm">
                {{ t('places.noPhotos') }}
              </p>
              <div v-else class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <button
                  v-for="(src, index) in gallery"
                  :key="src"
                  type="button"
                  class="bg-line aspect-[4/3] overflow-hidden rounded-md"
                  :aria-label="t('places.openPhoto')"
                  @click="openIndex = index"
                >
                  <img
                    :src="src"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    class="h-full w-full object-cover"
                  />
                </button>
              </div>
            </template>
            <template v-else-if="tab === 'visit'">
              <h2 class="text-lg font-semibold">{{ t('places.tab.visit') }}</h2>
              <dl class="mt-3 space-y-2 text-sm">
                <div v-if="place.hours">
                  <dt class="text-muted">{{ t('places.hours') }}</dt>
                  <dd class="whitespace-pre-line">{{ place.hours }}</dd>
                </div>
                <div v-if="place.fee">
                  <dt class="text-muted">{{ t('places.fee') }}</dt>
                  <dd>{{ place.fee }}</dd>
                </div>
                <div v-if="place.tel">
                  <dt class="text-muted">{{ t('places.tel') }}</dt>
                  <dd>{{ place.tel }}</dd>
                </div>
              </dl>
              <p v-if="!place.hours && !place.fee && !place.tel" class="text-muted mt-3 text-sm">
                {{ t('places.noVisit') }}
              </p>
            </template>
            <template v-else-if="tab === 'directions'">
              <h2 class="text-lg font-semibold">{{ t('places.tab.directions') }}</h2>
              <p class="mt-3 text-sm">{{ place.address }}</p>
              <a
                :href="directionsUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="text-gold mt-3 inline-block text-sm"
              >
                {{ t('places.directionsCta') }}
              </a>
            </template>
            <template v-else-if="tab === 'reviews'">
              <h2 class="text-2xl font-semibold">{{ t('places.tab.reviews') }}</h2>
              <p
                v-if="sessionPending || (reviewsPending && reviews.length === 0)"
                class="text-muted mt-4 text-sm"
              >
                {{ t('places.loading') }}
              </p>
              <p v-else-if="reviewsError && reviews.length === 0" class="mt-4 text-sm" role="alert">
                {{ reviewsError }}
              </p>
              <template v-else>
                <p v-if="ratingAverage !== null" class="text-ink mt-4 text-base font-semibold">
                  {{
                    t('places.reviewSummary', {
                      score: ratingAverage.toFixed(1),
                      count: reviewTotal,
                    })
                  }}
                </p>
                <p v-if="reviews.length === 0" class="text-muted mt-4 text-sm">
                  {{ t('places.reviewEmpty') }}
                </p>
                <ul v-else class="mt-4 space-y-4" :aria-busy="reviewsPending">
                  <li
                    v-for="item in reviews"
                    :key="item.id"
                    class="border-line rounded-lg border bg-white p-4"
                  >
                    <p class="flex flex-wrap items-center gap-2 text-sm">
                      <ReviewStars :model-value="item.rating" decorative />
                      <span class="text-ink font-semibold">{{
                        t('places.reviewRatingValue', { n: item.rating })
                      }}</span>
                      <span class="font-semibold">{{ item.authorName }}</span>
                      <span
                        v-if="item.visitId"
                        class="bg-gold text-ink inline-flex min-h-6 items-center rounded px-2 text-xs font-semibold"
                      >
                        {{ t('places.reviewVerified') }}
                      </span>
                      <span class="text-muted">{{ item.createdAt.slice(0, 10) }}</span>
                    </p>
                    <p class="mt-2 text-sm whitespace-pre-line">{{ item.body }}</p>
                    <div v-if="item.mine" class="mt-3 flex gap-3 text-sm">
                      <button
                        type="button"
                        class="font-semibold underline"
                        @click="editReview(item)"
                      >
                        {{ t('places.reviewEdit') }}
                      </button>
                      <button
                        type="button"
                        class="text-muted underline"
                        @click="deleteReview(item.id)"
                      >
                        {{ t('places.reviewDelete') }}
                      </button>
                    </div>
                  </li>
                </ul>
                <PageNav
                  v-model="reviewPage"
                  :total-pages="reviewTotalPages"
                  :pending="reviewsPending"
                />
                <p v-if="reviewsError" class="mt-4 text-sm" role="alert">{{ reviewsError }}</p>
              </template>
              <button
                v-if="loggedIn"
                type="button"
                class="border-line mt-6 inline-flex min-h-11 items-center rounded-md border bg-white px-4 text-sm font-semibold"
                :aria-expanded="writingOpen"
                @click="toggleWrite"
              >
                {{ writingOpen ? t('places.reviewComposeClose') : t('places.reviewCompose') }}
              </button>
              <p v-else-if="!sessionPending" class="text-muted mt-6 text-sm">
                {{ t('places.reviewLogin') }}
                <RouterLink to="/login" class="text-ink font-semibold underline underline-offset-4">
                  {{ t('nav.login') }}
                </RouterLink>
              </p>
              <form
                v-if="loggedIn && writingOpen"
                class="mt-4 max-w-[620px]"
                @submit.prevent="submitReview"
              >
                <p class="text-sm font-semibold">{{ t('places.reviewRating') }}</p>
                <ReviewStars
                  v-model="reviewRating"
                  class="mt-1"
                  interactive
                  size="lg"
                  :label="t('places.reviewRating')"
                  :point-label="starPointLabel"
                />
                <label class="mt-4 block text-sm font-semibold" for="review-body">
                  {{ editingId ? t('places.reviewEdit') : t('places.reviewWrite') }}
                </label>
                <textarea
                  id="review-body"
                  v-model="reviewBody"
                  rows="4"
                  maxlength="1000"
                  class="border-line mt-2 w-full rounded-md border bg-white px-3 py-2 text-sm"
                />
                <label v-if="!editingId" class="mt-3 block text-sm" for="review-visit">
                  {{ t('places.reviewVisit') }}
                  <select
                    id="review-visit"
                    v-model="reviewVisitId"
                    class="border-line mt-1 w-full rounded-md border bg-white px-3 py-2"
                  >
                    <option v-if="!hasUnverified" value="">
                      {{ t('places.reviewUnverified') }}
                    </option>
                    <option v-for="item in openVisits" :key="item.id" :value="item.id">
                      {{ t('places.reviewForVisit', { date: item.visitedAt.slice(0, 10) }) }}
                    </option>
                  </select>
                </label>
                <button
                  type="submit"
                  class="bg-gold text-ink hover:bg-gold-hover mt-3 inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold disabled:opacity-40"
                  :disabled="reviewBusy || reviewRating < 1 || reviewBody.trim().length === 0"
                >
                  {{ t('places.reviewSave') }}
                </button>
              </form>
            </template>
            <template v-else-if="tab === 'exhibitions'">
              <h2 class="text-lg font-semibold">{{ t('places.tab.exhibitions') }}</h2>
              <p v-if="exhibitionsError" class="mt-3 text-sm" role="alert">
                {{ t('places.exhibitionsError') }}
              </p>
              <p v-else-if="exhibitions.length === 0" class="text-muted mt-3 text-sm">
                {{ t('places.exhibitionsEmpty') }}
              </p>
              <ul v-else class="mt-4 space-y-4">
                <li v-for="item in exhibitions" :key="item.id">
                  <ExhibitionCard :exhibition="item" />
                </li>
              </ul>
            </template>
            <template v-else-if="tab === 'relics'">
              <h2 class="text-lg font-semibold">{{ t('places.tab.relics') }}</h2>
              <form class="mt-3 flex gap-2" @submit.prevent="submitRelicSearch">
                <label class="sr-only" for="relic-search">{{ t('places.relicsSearch') }}</label>
                <input
                  id="relic-search"
                  v-model="relicQueryInput"
                  type="search"
                  maxlength="40"
                  class="border-line placeholder:text-muted focus:border-ink w-full rounded-sm border bg-white px-3 py-2 text-sm outline-none"
                  :placeholder="t('places.relicsSearchPlaceholder')"
                />
                <button
                  type="submit"
                  class="border-line shrink-0 rounded-sm border px-3 py-2 text-sm disabled:opacity-40"
                  :disabled="relicsPending"
                >
                  {{ t('places.search') }}
                </button>
              </form>
              <p v-if="relics" class="text-muted mt-2 text-sm">
                {{
                  t('places.relicsCount', {
                    count: relics.total.toLocaleString(locale === 'en' ? 'en' : 'ko'),
                  })
                }}
              </p>
              <p v-if="relicsPending && !relics" class="text-muted mt-3 text-sm">
                {{ t('places.relicsLoading') }}
              </p>
              <p v-else-if="relicsError" class="mt-3 text-sm" role="alert">
                {{ t('places.relicsError') }}
              </p>
              <p v-else-if="!relics || relics.items.length === 0" class="text-muted mt-3 text-sm">
                {{ t('places.relicsEmpty') }}
              </p>
              <template v-else>
                <ul class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <li v-for="item in relics.items" :key="item.id">
                    <button
                      type="button"
                      class="border-line hover:border-ink w-full rounded-lg border bg-white p-3 text-left shadow-sm"
                      @click="openRelic(item)"
                    >
                      <img
                        v-if="item.hasImage"
                        :src="relicImage(item.id)"
                        alt=""
                        loading="lazy"
                        decoding="async"
                        class="bg-line h-44 w-full rounded-md object-contain"
                      />
                      <div
                        v-else
                        class="stripe-light text-muted flex h-44 items-center justify-center rounded-md text-xs"
                      >
                        {{ t('exhibitions.noImage') }}
                      </div>
                      <p class="mt-2 text-sm font-medium">{{ item.name }}</p>
                    </button>
                  </li>
                </ul>
                <div
                  v-if="relics.totalPages > 1"
                  class="mt-6 flex items-center justify-center gap-3 text-sm"
                >
                  <button
                    type="button"
                    class="border-line rounded-sm border px-3 py-1 disabled:opacity-40"
                    :disabled="relicPage <= 1 || relicsPending"
                    @click="showRelicPage(relicPage - 1)"
                  >
                    {{ t('places.prev') }}
                  </button>
                  <form class="flex items-center gap-2" @submit.prevent="submitRelicPage">
                    <label class="sr-only" for="relic-page">{{ t('places.relicsPage') }}</label>
                    <input
                      id="relic-page"
                      v-model="relicPageInput"
                      inputmode="numeric"
                      class="border-line focus:border-ink w-16 rounded-sm border bg-white px-2 py-1 text-center text-sm outline-none"
                    />
                    <span class="text-muted">/ {{ relics.totalPages }}</span>
                    <button
                      type="submit"
                      class="border-line rounded-sm border px-3 py-1 disabled:opacity-40"
                      :disabled="relicsPending"
                    >
                      {{ t('places.relicsGo') }}
                    </button>
                  </form>
                  <button
                    type="button"
                    class="border-line rounded-sm border px-3 py-1 disabled:opacity-40"
                    :disabled="relicPage >= relics.totalPages || relicsPending"
                    @click="showRelicPage(relicPage + 1)"
                  >
                    {{ t('places.next') }}
                  </button>
                </div>
              </template>
            </template>
          </div>

          <aside class="flex flex-col gap-4">
            <section
              v-if="place.hours || place.fee || place.tel"
              class="border-line rounded-lg border bg-white p-5"
            >
              <h2 class="font-semibold">{{ t('places.hours') }}</h2>
              <p v-if="place.hours" class="mt-3 text-sm whitespace-pre-line">{{ place.hours }}</p>
              <p v-if="place.fee" class="text-muted mt-3 text-sm">
                {{ t('places.fee') }} {{ place.fee }}
              </p>
              <p v-if="place.tel" class="text-muted mt-2 text-sm">
                {{ t('places.tel') }} {{ place.tel }}
              </p>
              <button
                type="button"
                class="mt-4 text-sm font-semibold underline underline-offset-4"
                @click="tab = 'visit'"
              >
                {{ t('places.hoursDetail') }}
              </button>
            </section>
            <section
              v-if="kind === 'site' || place.designations !== undefined"
              class="border-line rounded-lg border bg-white p-5 text-sm"
            >
              <h2 class="font-semibold">{{ t('places.designations') }}</h2>
              <p v-if="place.designations === undefined" class="text-muted mt-3">
                {{ t('places.designationsPending') }}
              </p>
              <p v-else-if="place.designations === null" class="text-muted mt-3">
                {{ t('places.designationsError') }}
              </p>
              <p v-else-if="place.designations.length === 0" class="text-muted mt-3">
                {{ t('places.noDesignations') }}
              </p>
              <ul v-else class="mt-3 space-y-2">
                <li v-for="item in place.designations" :key="item.id">
                  <span class="text-bronze font-semibold">{{ item.kind }}</span>
                  {{ item.name }}
                </li>
              </ul>
            </section>
          </aside>
        </div>
      </div>

      <div
        v-if="relicOpen"
        class="bg-ink/80 fixed inset-0 z-50 flex items-center justify-center p-4"
        @click.self="closeRelic"
      >
        <div class="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-5">
          <button
            type="button"
            class="text-muted hover:text-ink absolute top-3 right-4 text-sm"
            @click="closeRelic"
          >
            {{ t('places.closePhoto') }}
          </button>
          <img
            v-if="relicDetail?.hasImage"
            :src="relicImage(relicDetail.id)"
            alt=""
            class="bg-line mx-auto mt-6 h-64 w-full object-contain"
          />
          <div
            v-else-if="relicDetail && !relicDetail.hasImage"
            class="stripe-light text-muted mt-6 flex h-40 items-center justify-center text-sm"
          >
            {{ t('exhibitions.noImage') }}
          </div>
          <p v-if="relicDetailError" class="mt-6 text-sm" role="alert">
            {{ t('places.relicsError') }}
          </p>
          <p v-else-if="!relicDetail" class="text-muted mt-6 text-sm">
            {{ t('places.relicsLoading') }}
          </p>
          <template v-else>
            <p class="mt-4 font-semibold">{{ relicDetail.name }}</p>
            <p v-if="relicDetail.era" class="text-muted mt-2 text-sm">
              {{ t('places.relicEra') }} {{ relicDetail.era }}
            </p>
            <p v-if="relicDetail.material" class="text-muted mt-1 text-sm">
              {{ t('places.relicMaterial') }} {{ relicDetail.material }}
            </p>
          </template>
        </div>
      </div>

      <div
        v-if="openSrc"
        class="bg-ink/80 fixed inset-0 z-50 flex items-center justify-center gap-3 p-4"
        @click.self="closePhoto"
      >
        <button type="button" class="text-paper absolute top-4 right-6 text-sm" @click="closePhoto">
          {{ t('places.closePhoto') }}
        </button>
        <button
          v-if="gallery.length > 1"
          type="button"
          class="text-paper shrink-0 px-2 text-sm"
          @click="stepPhoto(-1)"
        >
          {{ t('places.prev') }}
        </button>
        <img :src="openSrc" :alt="place.name" class="max-h-[85vh] max-w-full object-contain" />
        <button
          v-if="gallery.length > 1"
          type="button"
          class="text-paper shrink-0 px-2 text-sm"
          @click="stepPhoto(1)"
        >
          {{ t('places.next') }}
        </button>
      </div>
    </template>
  </div>
</template>
