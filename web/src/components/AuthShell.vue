<script setup lang="ts">
import { API_ROUTES, type Exhibition } from '@nest-vue/shared';
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { apiFetch } from '@/composables/useApi';

const { t } = useI18n();
const posters = ref<Exhibition[]>([]);

const shown = computed(() => posters.value.filter((item) => item.imageUrl).slice(0, 3));

onMounted(async () => {
  try {
    posters.value = await apiFetch<Exhibition[]>(`/${API_ROUTES.EXHIBITIONS}`);
  } catch {
    posters.value = [];
  }
});
</script>

<template>
  <div class="grid lg:min-h-[calc(100vh-4rem)] lg:grid-cols-2">
    <aside class="stripe-dark text-paper hidden flex-col justify-center px-12 py-16 lg:flex">
      <p class="text-gold text-xs tracking-[0.18em] uppercase">{{ t('app.tagline') }}</p>
      <h2 class="mt-6 max-w-sm text-3xl leading-snug font-semibold">{{ t('auth.panelTitle') }}</h2>
      <p class="text-paper/75 mt-4 max-w-sm text-sm leading-relaxed">{{ t('auth.panelBody') }}</p>
      <div class="mt-10 flex h-72 max-w-sm items-end gap-3">
        <template v-if="shown.length > 0">
          <img
            v-for="item in shown"
            :key="item.id"
            :src="item.imageUrl!"
            :alt="item.title"
            class="h-full w-0 flex-1 object-contain object-bottom"
          />
        </template>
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
