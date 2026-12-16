<script setup lang="ts">
import { API_ROUTES, type PlanDetail } from '@nest-vue/shared';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import PlanBoard from '@/components/plans/PlanBoard.vue';
import Skeleton from '@/components/Skeleton.vue';
import { ApiError, apiFetch } from '@/composables/useApi';

const route = useRoute();
const { t } = useI18n();
const plan = ref<PlanDetail | null>(null);
const pending = ref(true);
const missing = ref(false);

const id = computed(() => {
  const value = 'id' in route.params ? route.params.id : '';
  return typeof value === 'string' ? value : '';
});

async function load(planId: string): Promise<void> {
  pending.value = true;
  missing.value = false;
  plan.value = null;
  try {
    plan.value = await apiFetch<PlanDetail>(`/${API_ROUTES.PLANS}/${planId}`);
  } catch (cause) {
    missing.value = cause instanceof ApiError && (cause.status === 404 || cause.status === 400);
  } finally {
    pending.value = false;
  }
}

watch(
  id,
  (planId) => {
    if (planId) void load(planId);
  },
  { immediate: true },
);
</script>

<template>
  <div class="flex h-full min-h-0 flex-1 flex-col">
    <div v-if="pending" class="mx-auto max-w-[1200px] space-y-3 px-6 py-16" aria-busy="true">
      <Skeleton class="h-8 w-48" />
      <Skeleton class="h-64" />
    </div>
    <p v-else-if="missing || !plan" class="text-muted px-6 py-16 text-center text-sm">
      {{ t('plans.notFound') }}
    </p>
    <PlanBoard v-else class="min-h-0 flex-1" :plan="plan" @saved="plan = $event" />
  </div>
</template>
