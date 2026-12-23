<script setup lang="ts">
import { API_ROUTES, type PlanDetail, planDays } from '@nest-vue/shared';
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRouter } from 'vue-router';

import { apiFetch } from '@/composables/useApi';
import { authClient } from '@/lib/authClient';

const { t } = useI18n();
const router = useRouter();
const session = authClient.useSession();
const title = ref('');
function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

const startsOn = ref(today());
const endsOn = ref(startsOn.value);
const saving = ref(false);
const error = ref('');

watch(
  () => [session.value.isPending, session.value.data] as const,
  ([pending, data]) => {
    if (!pending && !data) void router.replace('/login');
  },
  { immediate: true },
);

async function create(): Promise<void> {
  error.value = '';
  if (!title.value.trim()) {
    error.value = t('plans.saveFailed');
    return;
  }
  if (!planDays(startsOn.value, endsOn.value)) {
    error.value = t('plans.badDates');
    return;
  }
  saving.value = true;
  try {
    const plan = await apiFetch<PlanDetail>(`/${API_ROUTES.PLANS}`, {
      method: 'POST',
      body: JSON.stringify({
        title: title.value,
        startsOn: startsOn.value,
        endsOn: endsOn.value,
        visibility: 'private',
        transport: 'car',
      }),
    });
    await router.replace(`/plans/${plan.id}`);
  } catch {
    error.value = t('plans.saveFailed');
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="bg-cream min-h-[calc(100vh-4rem)]">
    <div class="mx-auto max-w-lg px-6 py-12">
      <RouterLink to="/plans" class="text-muted hover:text-ink text-sm">{{
        t('plans.back')
      }}</RouterLink>
      <h1 class="mt-4 text-2xl font-semibold">{{ t('plans.create') }}</h1>
      <form class="mt-6 space-y-4" @submit.prevent="create">
        <label class="block text-sm">
          <span class="text-muted mb-1 block text-xs">{{ t('plans.title') }}</span>
          <input
            v-model="title"
            required
            maxlength="80"
            class="border-line w-full rounded-md border px-3 py-2"
          />
        </label>
        <div class="grid grid-cols-2 gap-3">
          <label class="block text-sm">
            <span class="text-muted mb-1 block text-xs">{{ t('plans.startsOn') }}</span>
            <input
              v-model="startsOn"
              type="date"
              required
              class="border-line w-full rounded-md border px-3 py-2"
            />
          </label>
          <label class="block text-sm">
            <span class="text-muted mb-1 block text-xs">{{ t('plans.endsOn') }}</span>
            <input
              v-model="endsOn"
              type="date"
              required
              class="border-line w-full rounded-md border px-3 py-2"
            />
          </label>
        </div>
        <p v-if="error" class="text-sm text-red-700">{{ error }}</p>
        <button
          type="submit"
          class="bg-ink text-paper rounded-md px-4 py-2 text-sm"
          :disabled="saving"
        >
          {{ saving ? t('plans.saving') : t('plans.create') }}
        </button>
      </form>
    </div>
  </div>
</template>
