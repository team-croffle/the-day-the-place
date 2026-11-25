<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRoute } from 'vue-router';

const { t } = useI18n();
const route = useRoute();
const tab = computed(() => (route.query.tab === 'shared' ? 'shared' : 'mine'));
</script>

<template>
  <div>
    <section class="bg-ink text-paper">
      <div class="mx-auto max-w-[1200px] px-6 py-12">
        <p class="text-paper/60 text-xs">
          <RouterLink to="/" class="hover:text-paper">{{ t('places.home') }}</RouterLink>
          <span aria-hidden="true"> / </span>
          <span>{{ t('plans.heading') }}</span>
        </p>
        <div class="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 class="text-3xl font-semibold">{{ t('plans.heading') }}</h1>
            <p class="text-paper/80 mt-3 max-w-xl text-sm">{{ t('plans.lead') }}</p>
          </div>
          <RouterLink
            to="/plans/new"
            class="bg-gold text-ink hover:bg-gold-hover rounded-md px-4 py-2 text-sm font-medium"
          >
            {{ t('plans.create') }}
          </RouterLink>
        </div>
      </div>
    </section>

    <div class="mx-auto max-w-[1200px] px-6 py-10">
      <div class="flex gap-6 border-b border-[#e6dfd2] text-sm" role="tablist">
        <RouterLink
          to="/plans"
          class="-mb-px border-b-2 pb-2"
          :class="tab === 'mine' ? 'border-ink font-medium' : 'text-muted border-transparent'"
          aria-current-value="false"
          role="tab"
          :aria-selected="tab === 'mine'"
        >
          {{ t('plans.mine') }}
        </RouterLink>
        <RouterLink
          to="/plans?tab=shared"
          class="-mb-px border-b-2 pb-2"
          :class="tab === 'shared' ? 'border-ink font-medium' : 'text-muted border-transparent'"
          aria-current-value="false"
          role="tab"
          :aria-selected="tab === 'shared'"
        >
          {{ t('plans.shared') }}
        </RouterLink>
      </div>
      <p class="text-muted mt-8 rounded-lg bg-white px-6 py-16 text-center text-sm shadow-sm">
        {{ tab === 'mine' ? t('plans.emptyMine') : t('plans.emptyShared') }}
      </p>
    </div>
  </div>
</template>
