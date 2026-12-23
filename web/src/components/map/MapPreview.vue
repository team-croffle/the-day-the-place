<script setup lang="ts">
import {
  PLACE_KIND_LABELS,
  placeListImage,
  type PlaceKind,
  type PlaceSummary,
} from '@nest-vue/shared';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRouter } from 'vue-router';

import FavoriteControl from '@/components/places/FavoriteControl.vue';
import { ApiError } from '@/composables/useApi';
import { reviewReasonKey, submitCheckIn } from '@/lib/checkIn';
import { placeDetailPath } from '@/lib/placePath';
import { startPlanAtPlace } from '@/lib/startPlan';

const props = defineProps<{
  place: PlaceSummary;
  nearby: PlaceSummary[];
  count: number | null;
  saved: boolean;
  loggedIn: boolean;
  sessionPending: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{
  close: [];
  select: [place: PlaceSummary];
  toggleFavorite: [];
}>();

const { t, locale } = useI18n();
const router = useRouter();
const arrivalBusy = ref(false);
const planBusy = ref(false);
const arrivalMessage = ref<string | null>(null);
const planError = ref(false);

watch(
  () => props.place.globalId,
  () => {
    arrivalMessage.value = null;
    planError.value = false;
  },
);

async function planHere(): Promise<void> {
  if (planBusy.value) return;
  planBusy.value = true;
  planError.value = false;
  try {
    const id = await startPlanAtPlace(props.place);
    await router.push(`/plans/${id}`);
  } catch {
    planError.value = true;
  } finally {
    planBusy.value = false;
  }
}

async function checkIn(): Promise<void> {
  if (arrivalBusy.value) return;
  arrivalBusy.value = true;
  arrivalMessage.value = null;
  const placeId = props.place.globalId;
  try {
    await submitCheckIn(props.place);
    if (props.place.globalId !== placeId) return;
    arrivalMessage.value = t('places.arrivalOk');
  } catch (cause) {
    if (props.place.globalId !== placeId) return;
    arrivalMessage.value =
      cause instanceof ApiError
        ? t(reviewReasonKey(cause.message))
        : t('places.reviewError.location');
  } finally {
    if (props.place.globalId === placeId) arrivalBusy.value = false;
  }
}

function kindLabel(kind: PlaceKind): string {
  return PLACE_KIND_LABELS[kind][locale.value === 'en' ? 'en' : 'ko'];
}

const kindText = computed(() => kindLabel(props.place.kind));
</script>

<template>
  <aside class="border-line bg-paper flex h-full w-80 min-w-80 shrink-0 flex-col border-l">
    <div class="stripe-light relative h-48 shrink-0 overflow-hidden">
      <img
        v-if="placeListImage(place)"
        :src="placeListImage(place)"
        :alt="place.name"
        class="h-full w-full object-cover"
      />
      <button
        type="button"
        class="bg-ink/70 text-paper hover:bg-ink absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full text-lg leading-none"
        :aria-label="t('map.previewClose')"
        @click="emit('close')"
      >
        ×
      </button>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-4 py-4">
      <p class="text-gold text-[0.6875rem]">
        {{ kindText }}
        <span v-if="place.category !== kindText"> · {{ place.category }}</span>
      </p>
      <h2 class="mt-1 text-lg font-semibold tracking-tight">{{ place.name }}</h2>
      <p v-if="place.address" class="text-muted mt-2 text-sm">{{ place.address }}</p>
      <p v-if="place.summary" class="text-muted mt-3 text-sm leading-relaxed">
        {{ place.summary }}
      </p>
      <div class="mt-4 flex flex-wrap items-center gap-2">
        <FavoriteControl
          :count="count"
          :saved="saved"
          :logged-in="loggedIn"
          :session-pending="sessionPending"
          :busy="busy"
          @toggle="emit('toggleFavorite')"
        />
        <RouterLink
          :to="placeDetailPath(place.kind, place.id)"
          class="bg-ink text-paper hover:bg-ink/90 inline-flex rounded-md px-3 py-1.5 text-sm"
        >
          {{ t('places.detailCta') }}
        </RouterLink>
      </div>

      <section v-if="nearby.length > 0" class="mt-6">
        <h3 class="text-sm font-semibold">{{ t('map.nearby') }}</h3>
        <ul class="mt-2">
          <li v-for="item in nearby" :key="item.globalId">
            <button
              type="button"
              class="hover:bg-cream flex w-full items-center gap-3 rounded-sm py-2 text-left"
              @click="emit('select', item)"
            >
              <span
                class="bg-line h-12 w-12 shrink-0 overflow-hidden rounded-sm"
                aria-hidden="true"
              >
                <img
                  v-if="placeListImage(item)"
                  :src="placeListImage(item)"
                  :alt="''"
                  loading="lazy"
                  decoding="async"
                  class="h-full w-full object-cover"
                />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{{ item.name }}</span>
                <span v-if="item.address" class="text-muted mt-0.5 block truncate text-xs">{{
                  item.address
                }}</span>
              </span>
            </button>
          </li>
        </ul>
      </section>

      <section class="mt-6">
        <p v-if="!loggedIn && !sessionPending" class="text-muted text-sm">
          {{ t('places.arrivalLogin') }}
          <RouterLink to="/login" class="text-ink font-semibold underline underline-offset-4">
            {{ t('nav.login') }}
          </RouterLink>
        </p>
        <template v-else-if="loggedIn">
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class="bg-ink text-paper hover:bg-ink/90 inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold disabled:opacity-40"
              :disabled="arrivalBusy"
              @click="checkIn"
            >
              {{ t('places.arrival') }}
            </button>
            <button
              type="button"
              class="border-line inline-flex min-h-11 items-center rounded-md border bg-white px-4 text-sm font-semibold disabled:opacity-40"
              :disabled="planBusy"
              @click="planHere"
            >
              {{ t('plans.startHere') }}
            </button>
          </div>
          <p v-if="arrivalMessage" class="mt-3 text-sm" role="status">{{ arrivalMessage }}</p>
          <p v-if="planError" class="mt-3 text-sm text-red-700">{{ t('plans.saveFailed') }}</p>
        </template>
      </section>
    </div>
  </aside>
</template>
