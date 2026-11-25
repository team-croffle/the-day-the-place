<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';

const { t } = useI18n();
</script>

<template>
  <div class="bg-cream min-h-[calc(100vh-4rem)]">
    <div class="border-line flex flex-wrap items-center gap-3 border-b bg-white px-6 py-4">
      <RouterLink to="/plans" class="text-muted hover:text-ink text-sm">
        {{ t('plans.back') }}
      </RouterLink>
      <h1 class="text-lg font-semibold">{{ t('plans.draftTitle') }}</h1>
      <span class="text-muted text-xs">{{ t('plans.draftNote') }}</span>
    </div>
    <div class="grid lg:grid-cols-[22rem_minmax(0,1fr)]">
      <section class="border-line border-r bg-white px-4 py-4">
        <p class="text-sm font-medium">{{ t('plans.day') }}</p>
        <p class="text-muted mt-6 rounded-lg border border-dashed px-4 py-10 text-center text-sm">
          {{ t('plans.dayEmpty') }}
        </p>
      </section>
      <section class="stripe-light relative min-h-[28rem]">
        <p
          class="text-muted absolute right-4 bottom-4 rounded-md bg-white px-3 py-2 text-xs shadow-sm"
        >
          {{ t('plans.mapLater') }}
        </p>
      </section>
    </div>
  </div>
</template>
