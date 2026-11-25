<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
</script>

<template>
  <div class="grid lg:min-h-[calc(100vh-4rem)] lg:grid-cols-2">
    <aside class="stripe-dark text-paper hidden flex-col justify-center px-12 py-16 lg:flex">
      <p class="text-gold text-xs tracking-[0.18em] uppercase">{{ t('app.tagline') }}</p>
      <h2 class="mt-6 max-w-sm text-3xl leading-snug font-semibold">{{ t('auth.panelTitle') }}</h2>
      <p class="text-paper/75 mt-4 max-w-sm text-sm leading-relaxed">{{ t('auth.panelBody') }}</p>
      <div
        class="mt-10 h-40 max-w-sm rounded-md border border-white/10 bg-black/25"
        aria-hidden="true"
      ></div>
    </aside>
    <div class="flex items-center px-6 py-16">
      <div class="mx-auto w-full max-w-md">
        <slot />
      </div>
    </div>
  </div>
</template>
