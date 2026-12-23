<script setup lang="ts">
import type { PlaceSummary } from '@nest-vue/shared';
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRouter } from 'vue-router';

import { ApiError } from '@/composables/useApi';
import { reviewReasonKey, submitCheckIn } from '@/lib/checkIn';
import { startPlanAtPlace } from '@/lib/startPlan';

const props = defineProps<{
  place: PlaceSummary;
  loggedIn: boolean;
  sessionPending: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const { t } = useI18n();
const router = useRouter();
const busy = ref(false);
const planBusy = ref(false);
const message = ref<string | null>(null);
const planError = ref(false);

watch(
  () => props.place.globalId,
  () => {
    message.value = null;
    planError.value = false;
  },
);

async function planHere(): Promise<void> {
  if (planBusy.value) return;
  planBusy.value = true;
  planError.value = false;
  try {
    const id = await startPlanAtPlace(props.place);
    await router.push(`/plans/${id}`);
  } catch {
    planError.value = true;
  } finally {
    planBusy.value = false;
  }
}

async function checkIn(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  message.value = null;
  const placeId = props.place.globalId;
  try {
    await submitCheckIn(props.place);
    if (props.place.globalId !== placeId) return;
    message.value = t('places.arrivalOk');
  } catch (cause) {
    if (props.place.globalId !== placeId) return;
    message.value =
      cause instanceof ApiError
        ? t(reviewReasonKey(cause.message))
        : t('places.reviewError.location');
  } finally {
    if (props.place.globalId === placeId) busy.value = false;
  }
}
</script>

<template>
  <section
    class="border-line bg-paper absolute inset-x-3 bottom-3 z-30 rounded-lg border px-4 py-3 shadow-lg"
    :aria-label="t('map.arrivalNear')"
  >
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <p class="text-gold text-[0.6875rem]">{{ t('map.arrivalNear') }}</p>
        <p class="mt-0.5 truncate text-sm font-semibold">{{ place.name }}</p>
      </div>
      <button
        type="button"
        class="text-muted hover:text-ink -mt-1 -mr-1 flex h-11 w-11 shrink-0 items-center justify-center text-lg leading-none"
        :aria-label="t('map.previewClose')"
        @click="emit('close')"
      >
        ×
      </button>
    </div>
    <p v-if="sessionPending" class="text-muted mt-3 text-sm">{{ t('places.loading') }}</p>
    <p v-else-if="!loggedIn" class="text-muted mt-3 text-sm">
      {{ t('places.arrivalLogin') }}
      <RouterLink to="/login" class="text-ink font-semibold underline underline-offset-4">
        {{ t('nav.login') }}
      </RouterLink>
    </p>
    <template v-else>
      <div class="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          class="bg-ink text-paper hover:bg-ink/90 inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold disabled:opacity-40"
          :disabled="busy"
          @click="checkIn"
        >
          {{ t('places.arrival') }}
        </button>
        <button
          type="button"
          class="border-line inline-flex min-h-11 items-center rounded-md border bg-white px-4 text-sm font-semibold disabled:opacity-40"
          :disabled="planBusy"
          @click="planHere"
        >
          {{ t('plans.startHere') }}
        </button>
      </div>
      <p v-if="message" class="mt-3 text-sm" role="status">{{ message }}</p>
      <p v-if="planError" class="mt-3 text-sm text-red-700">{{ t('plans.saveFailed') }}</p>
    </template>
  </section>
</template>
