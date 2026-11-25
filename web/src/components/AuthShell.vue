<script setup lang="ts">
import { API_ROUTES, type Exhibition } from '@nest-vue/shared';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { apiFetch } from '@/composables/useApi';
import { motionReduced, VIEW_EVENT } from '@/lib/viewPrefs';

const POSTER_MS = 6_000;

const { t } = useI18n();
const posters = ref<Exhibition[]>([]);
const index = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;

const slides = computed(() =>
  posters.value.filter((item) => item.status === 'ongoing' && item.imageUrl),
);
const current = computed(() => slides.value[index.value] ?? null);

onMounted(async () => {
  window.addEventListener(VIEW_EVENT, onViewChange);
  try {
    posters.value = await apiFetch<Exhibition[]>(`/${API_ROUTES.EXHIBITIONS}`);
  } catch {
    posters.value = [];
  }
});

onUnmounted(() => {
  window.removeEventListener(VIEW_EVENT, onViewChange);
  clearTimer();
});

watch(slides, (list) => {
  if (index.value >= list.length) index.value = 0;
  armTimer();
});

function onViewChange(): void {
  if (motionReduced()) clearTimer();
  else armTimer();
}

function prefersStill(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function clearTimer(): void {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
}

function armTimer(): void {
  clearTimer();
  if (slides.value.length < 2 || prefersStill() || motionReduced()) return;
  timer = setInterval(() => {
    index.value = (index.value + 1) % slides.value.length;
  }, POSTER_MS);
}
</script>

<template>
  <div class="grid lg:min-h-[calc(100vh-4rem)] lg:grid-cols-2">
    <aside class="stripe-dark text-paper hidden flex-col justify-center px-12 py-16 lg:flex">
      <p class="text-gold text-xs tracking-[0.18em] uppercase">{{ t('app.tagline') }}</p>
      <h2 class="mt-6 max-w-md text-3xl leading-snug font-semibold">{{ t('auth.panelTitle') }}</h2>
      <div class="mt-8 h-[32rem] w-full max-w-sm">
        <img
          v-if="current?.imageUrl"
          :key="current.id"
          :src="current.imageUrl"
          :alt="current.title"
          class="h-full w-full object-contain object-left-top"
        />
        <div v-else class="h-full w-full rounded-md border border-white/10 bg-black/25"></div>
      </div>
    </aside>
    <div class="flex items-center px-6 py-16">
      <div class="mx-auto w-full max-w-md">
        <slot />
      </div>
    </div>
  </div>
</template>
