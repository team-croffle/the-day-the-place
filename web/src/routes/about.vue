<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
</script>

<template>
  <section class="bg-ink text-paper">
    <div class="mx-auto max-w-[1200px] px-6 py-14">
      <h1 class="text-3xl font-semibold">{{ t('about.heading') }}</h1>
      <p class="text-paper/80 mt-3 max-w-xl text-sm">{{ t('about.body') }}</p>
    </div>
  </section>
</template>
