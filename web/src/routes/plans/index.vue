<script setup lang="ts">
import { API_ROUTES, type PlanCard, type PlanTransport } from '@nest-vue/shared';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRoute } from 'vue-router';

import Skeleton from '@/components/Skeleton.vue';
import { apiFetch } from '@/composables/useApi';
import { authClient } from '@/lib/authClient';

const { t } = useI18n();
const route = useRoute();
const session = authClient.useSession();
const tab = computed(() => (route.query.tab === 'shared' ? 'shared' : 'mine'));
const plans = ref<PlanCard[]>([]);
const pending = ref(false);
const failed = ref(false);
const transportLabel: Record<PlanTransport, string> = {
  car: 'plans.transportCar',
  transit: 'plans.transportTransit',
  walk: 'plans.transportWalk',
};

async function load(): Promise<void> {
  pending.value = true;
  failed.value = false;
  plans.value = [];
  if (tab.value === 'mine' && !session.value.data) {
    pending.value = false;
    return;
  }
  try {
    const path =
      tab.value === 'shared' ? `/${API_ROUTES.PLANS}/shared` : `/${API_ROUTES.PLANS}/mine`;
    plans.value = await apiFetch<PlanCard[]>(path);
  } catch {
    failed.value = true;
  } finally {
    pending.value = false;
  }
}

watch(
  () => [tab.value, session.value.isPending, session.value.data] as const,
  ([, isPending]) => {
    if (isPending) return;
    void load();
  },
  { immediate: true },
);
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
          role="tab"
          :aria-selected="tab === 'mine'"
        >
          {{ t('plans.mine') }}
        </RouterLink>
        <RouterLink
          to="/plans?tab=shared"
          class="-mb-px border-b-2 pb-2"
          :class="tab === 'shared' ? 'border-ink font-medium' : 'text-muted border-transparent'"
          role="tab"
          :aria-selected="tab === 'shared'"
        >
          {{ t('plans.shared') }}
        </RouterLink>
      </div>

      <div
        v-if="pending || (tab === 'mine' && session.isPending)"
        class="mt-8 space-y-3"
        aria-busy="true"
      >
        <Skeleton class="h-24" />
        <Skeleton class="h-24" />
      </div>
      <p
        v-else-if="tab === 'mine' && !session.data"
        class="text-muted mt-8 rounded-lg bg-white px-6 py-16 text-center text-sm shadow-sm"
      >
        <RouterLink to="/login" class="text-ink underline">{{ t('plans.login') }}</RouterLink>
      </p>
      <p
        v-else-if="failed"
        class="text-muted mt-8 rounded-lg bg-white px-6 py-16 text-center text-sm shadow-sm"
      >
        {{ t('plans.loadFailed') }}
      </p>
      <p
        v-else-if="plans.length === 0"
        class="text-muted mt-8 rounded-lg bg-white px-6 py-16 text-center text-sm shadow-sm"
      >
        {{ tab === 'mine' ? t('plans.emptyMine') : t('plans.emptyShared') }}
      </p>
      <ul v-else class="mt-8 grid gap-4 sm:grid-cols-2">
        <li v-for="plan in plans" :key="plan.id">
          <RouterLink
            :to="`/plans/${plan.id}`"
            class="block rounded-lg bg-white px-5 py-5 shadow-sm"
          >
            <p class="text-muted text-xs">
              {{ plan.startsOn }} – {{ plan.endsOn }}
              <span v-if="tab === 'mine'"> · {{ t(`plans.${plan.visibility}`) }}</span>
            </p>
            <h2 class="mt-2 text-lg font-semibold">{{ plan.title }}</h2>
            <p class="text-muted mt-2 text-sm">
              {{ plan.authorName }} ·
              {{
                plan.firstStopName && plan.stopCount > 1
                  ? t('plans.stopMore', { name: plan.firstStopName, count: plan.stopCount - 1 })
                  : plan.firstStopName || t('plans.stopCount', { count: plan.stopCount })
              }}
              · {{ t(transportLabel[plan.transport]) }}
            </p>
          </RouterLink>
        </li>
      </ul>
    </div>
  </div>
</template>
