<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

import FontSizeControl from '@/components/FontSizeControl.vue';
import LocaleSwitcher from '@/components/LocaleSwitcher.vue';

const { t } = useI18n();
const open = ref(false);
const root = ref<HTMLElement | null>(null);

function onFocusOut(event: FocusEvent): void {
  const next = event.relatedTarget;
  if (next instanceof Node && root.value?.contains(next)) return;
  open.value = false;
}
</script>

<template>
  <div ref="root" class="relative" @focusout="onFocusOut">
    <button
      type="button"
      class="border-paper/35 text-paper hover:border-gold inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm"
      :aria-expanded="open"
      :aria-label="t('nav.viewSettings')"
      @click="open = !open"
    >
      <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.7"
          d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"
        />
        <circle cx="12" cy="12" r="2.5" stroke-width="1.7" />
      </svg>
      <span class="hidden sm:inline">{{ t('nav.viewSettings') }}</span>
    </button>
    <div
      v-if="open"
      class="border-line bg-paper text-ink absolute right-0 z-50 mt-2 w-56 rounded-md border p-3 shadow-lg"
    >
      <p class="text-muted text-xs">{{ t('font.label') }}</p>
      <FontSizeControl class="mt-2" />
      <p class="text-muted mt-3 text-xs">{{ t('locale.label') }}</p>
      <LocaleSwitcher class="mt-2" />
    </div>
  </div>
</template>
