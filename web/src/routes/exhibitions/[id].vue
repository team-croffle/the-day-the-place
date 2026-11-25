<script setup lang="ts">
import { API_ROUTES, type Exhibition } from '@nest-vue/shared';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRoute } from 'vue-router';

import BrandMark from '@/components/BrandMark.vue';
import Skeleton from '@/components/Skeleton.vue';
import { ApiError, apiFetch } from '@/composables/useApi';
import { exhibitionPeriod } from '@/lib/exhibitionPeriod';

const route = useRoute();
const { t } = useI18n();

const exhibition = ref<Exhibition | null>(null);
const error = ref<string | null>(null);
const pending = ref(false);
const imageBroken = ref(false);

const id = computed(() => {
  const value = 'id' in route.params ? route.params.id : '';
  return typeof value === 'string' ? value : '';
});

async function load(exhibitionId: string): Promise<void> {
  pending.value = true;
  error.value = null;
  exhibition.value = null;
  imageBroken.value = false;
  try {
    exhibition.value = await apiFetch<Exhibition>(`/${API_ROUTES.EXHIBITIONS}/${exhibitionId}`);
  } catch (cause) {
    error.value =
      cause instanceof ApiError && cause.status === 404
        ? t('exhibitions.notFound')
        : cause instanceof Error
          ? cause.message
          : String(cause);
  } finally {
    pending.value = false;
  }
}

watch(
  id,
  (exhibitionId) => {
    if (exhibitionId) {
      void load(exhibitionId);
    }
  },
  { immediate: true },
);
</script>

<template>
  <div>
    <div v-if="pending" aria-busy="true">
      <p class="sr-only">{{ t('exhibitions.loading') }}</p>
      <Skeleton class="h-72" />
      <div class="mx-auto max-w-[1200px] space-y-3 px-6 py-10">
        <Skeleton class="h-4 w-2/3" />
        <Skeleton class="h-4 w-1/2" />
      </div>
    </div>
    <div v-else-if="error" class="mx-auto max-w-[1200px] px-6 py-16">
      <p role="alert">{{ error }}</p>
      <RouterLink to="/exhibitions" class="text-gold mt-4 inline-block text-sm">
        {{ t('places.backToList') }}
      </RouterLink>
    </div>
    <template v-else-if="exhibition">
      <div
        class="mx-auto grid max-w-[1200px] items-start gap-10 px-6 py-10 lg:grid-cols-[20rem_minmax(0,1fr)]"
      >
        <div class="stripe-light flex min-h-80 items-center justify-center rounded-lg p-4">
          <img
            v-if="exhibition.imageUrl && !imageBroken"
            :src="exhibition.imageUrl"
            :alt="exhibition.title"
            class="max-h-[32rem] w-full object-contain"
            @error="imageBroken = true"
          />
          <BrandMark v-else class="h-80 w-full rounded-md" />
        </div>
        <div>
          <p class="text-muted text-xs">
            <RouterLink to="/" class="hover:text-ink">{{ t('places.home') }}</RouterLink>
            <span aria-hidden="true"> / </span>
            <RouterLink to="/exhibitions" class="hover:text-ink">{{
              t('nav.exhibitions')
            }}</RouterLink>
          </p>
          <p class="text-gold mt-6 text-xs">{{ t(`exhibitions.status.${exhibition.status}`) }}</p>
          <h1 class="mt-2 text-3xl font-semibold sm:text-4xl">{{ exhibition.title }}</h1>
          <p class="text-muted mt-3 text-sm">
            {{ exhibition.placeName }}
            <span aria-hidden="true"> · </span>
            {{ exhibitionPeriod(exhibition.startsOn, exhibition.endsOn) }}
          </p>
          <p class="mt-6 max-w-2xl text-sm leading-6">{{ exhibition.summary }}</p>
          <a
            v-if="exhibition.sourceUrl"
            :href="exhibition.sourceUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="bg-ink text-paper hover:bg-ink/90 mt-8 inline-flex rounded-md px-4 py-2 text-sm"
          >
            {{ t('exhibitions.source') }}
          </a>
        </div>
      </div>
    </template>
  </div>
</template>
