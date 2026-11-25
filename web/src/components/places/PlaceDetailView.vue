<script setup lang="ts">
import {
  API_ROUTES,
  PLACE_KIND_LABELS,
  type Exhibition,
  type PlaceDetail,
  type Paginated,
  type PlaceKind,
  type RelicDetail,
  type RelicSummary,
} from '@nest-vue/shared';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';

import ExhibitionCard from '@/components/exhibitions/ExhibitionCard.vue';
import FavoriteControl from '@/components/places/FavoriteControl.vue';
import Skeleton from '@/components/Skeleton.vue';
import { ApiError, apiFetch, apiUrl } from '@/composables/useApi';
import { useFavoriteMarks } from '@/composables/useFavoriteMarks';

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
const relicDetailError = ref<string | null>(null);
const error = ref<string | null>(null);
const pending = ref(false);
const tab = ref<'intro' | 'visit' | 'directions' | 'exhibitions' | 'relics'>('intro');
const openIndex = ref<number | null>(null);

const photos = computed(() =>
  place.value?.images && place.value.images.length > 1 ? place.value.images : [],
);

const openSrc = computed(() =>
  openIndex.value === null ? null : (photos.value[openIndex.value] ?? null),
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

const tabs = computed(() => {
  const base = ['intro', 'visit', 'directions'] as const;
  return props.kind === 'museum' ? ([...base, 'exhibitions', 'relics'] as const) : base;
});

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
  relicDetailError.value = null;
  tab.value = 'intro';
  openIndex.value = null;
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
  if (relicDetail.value?.id === relic.id) {
    relicDetail.value = null;
    return;
  }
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
  if (openIndex.value === null || photos.value.length === 0) {
    return;
  }
  const count = photos.value.length;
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

onUnmounted(() => {
  window.removeEventListener('keydown', onPhotoKeydown);
});

watch(tab, (value) => {
  if (value === 'relics' && place.value && relics.value === null && !relicsPending.value) {
    void loadRelics(place.value.id);
  }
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
      <section class="text-paper relative min-h-72" :class="place.image ? 'bg-ink' : 'stripe-dark'">
        <img
          v-if="place.image"
          :src="place.image"
          :alt="place.name"
          class="absolute inset-0 h-full w-full object-cover opacity-60"
        />
        <div class="from-ink absolute inset-0 bg-linear-to-t to-transparent" />
        <div class="relative mx-auto flex min-h-72 max-w-[1200px] flex-col justify-end px-6 py-8">
          <p class="text-paper/70 text-xs">
            <RouterLink to="/" class="hover:text-paper">{{ t('places.home') }}</RouterLink>
            <span aria-hidden="true"> / </span>
            <RouterLink :to="listPath" class="hover:text-paper">{{ t(listTitleKey) }}</RouterLink>
          </p>
          <p class="text-gold mt-4 text-[11px]">
            {{ kindText }}
            <span v-if="place.category && place.category !== kindText">
              · {{ place.category }}</span
            >
          </p>
          <h1 class="mt-1 text-3xl font-semibold sm:text-4xl">{{ place.name }}</h1>
          <p v-if="place.address" class="text-paper/80 mt-2 text-sm">{{ place.address }}</p>
        </div>
      </section>

      <div class="border-line bg-paper border-b">
        <div
          class="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-6 py-3"
        >
          <div class="flex gap-4 text-sm">
            <button
              v-for="item in tabs"
              :key="item"
              type="button"
              class="border-b-2 pb-1"
              :class="tab === item ? 'border-gold text-ink' : 'text-muted border-transparent'"
              @click="tab = item"
            >
              {{ t(`places.tab.${item}`) }}
            </button>
          </div>
          <div class="flex gap-2 text-sm">
            <FavoriteControl
              v-if="place"
              :count="favorites.countOf(place.source, place.id)"
              :saved="favorites.isSaved(place.source, place.id)"
              :logged-in="Boolean(favorites.session.value.data)"
              :session-pending="favorites.session.value.isPending"
              :busy="favorites.isBusy(place.source, place.id)"
              @toggle="toggleFavorite"
            />
            <a
              :href="directionsUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="bg-gold text-ink hover:bg-gold-hover rounded-sm px-3 py-1.5"
            >
              {{ t('places.directionsCta') }}
            </a>
          </div>
        </div>
      </div>

      <div class="mx-auto grid max-w-[1200px] gap-8 px-6 py-10 lg:grid-cols-[1fr_18rem]">
        <div class="min-w-0">
          <template v-if="tab === 'intro'">
            <h2 class="text-lg font-semibold">{{ t('places.tab.intro') }}</h2>
            <p class="text-muted mt-3 text-sm leading-relaxed whitespace-pre-line">
              {{ place.description || place.summary || t('places.noIntro') }}
            </p>
            <div v-if="photos.length > 0" class="mt-8">
              <h3 class="text-lg font-semibold">{{ t('places.photos') }}</h3>
              <div class="mt-3 flex gap-3 overflow-x-auto">
                <button
                  v-for="(src, index) in photos"
                  :key="src"
                  type="button"
                  class="h-44 w-64 shrink-0"
                  :aria-label="t('places.openPhoto')"
                  @click="openIndex = index"
                >
                  <img :src="src" alt="" class="h-full w-full object-cover" />
                </button>
              </div>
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
              <div v-if="relicDetail" class="border-line mt-4 rounded-sm border p-4 text-sm">
                <img
                  v-if="relicDetail.hasImage"
                  :src="relicImage(relicDetail.id)"
                  alt=""
                  class="bg-line mx-auto h-64 w-full object-contain"
                />
                <p class="mt-3 font-semibold">{{ relicDetail.name }}</p>
                <p v-if="relicDetail.era" class="text-muted mt-2">
                  {{ t('places.relicEra') }} {{ relicDetail.era }}
                </p>
                <p v-if="relicDetail.material" class="text-muted mt-1">
                  {{ t('places.relicMaterial') }} {{ relicDetail.material }}
                </p>
              </div>
              <p v-if="relicDetailError" class="mt-3 text-sm" role="alert">
                {{ t('places.relicsError') }}
              </p>
              <ul class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                <li v-for="item in relics.items" :key="item.id">
                  <button type="button" class="w-full text-left" @click="openRelic(item)">
                    <img
                      v-if="item.hasImage"
                      :src="relicImage(item.id)"
                      alt=""
                      class="bg-line h-44 w-full object-contain"
                    />
                    <p class="mt-2 text-sm">{{ item.name }}</p>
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

        <aside class="border-line h-fit rounded-sm border p-4 text-sm">
          <h2 class="font-semibold">{{ t('places.facts') }}</h2>
          <p v-if="place.tel" class="mt-3">{{ place.tel }}</p>
          <p v-if="place.address" class="text-muted mt-2">{{ place.address }}</p>
          <div
            v-if="kind === 'site' || (place.designations && place.designations.length > 0)"
            class="mt-4"
          >
            <h3 class="text-xs font-semibold">{{ t('places.designations') }}</h3>
            <p v-if="!place.designations" class="text-muted mt-2 text-xs">
              {{ t('places.designationsError') }}
            </p>
            <p v-else-if="place.designations.length === 0" class="text-muted mt-2 text-xs">
              {{ t('places.noDesignations') }}
            </p>
            <ul v-else class="mt-2 space-y-1">
              <li v-for="item in place.designations" :key="item.id">
                <span class="text-gold">{{ item.kind }}</span>
                {{ item.name }}
              </li>
            </ul>
          </div>
        </aside>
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
          v-if="photos.length > 1"
          type="button"
          class="text-paper shrink-0 px-2 text-sm"
          @click="stepPhoto(-1)"
        >
          {{ t('places.prev') }}
        </button>
        <img :src="openSrc" :alt="place.name" class="max-h-[85vh] max-w-full object-contain" />
        <button
          v-if="photos.length > 1"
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
