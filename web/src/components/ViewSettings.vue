<script setup lang="ts">
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from '@nest-vue/shared';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { setLocale } from '@/i18n';
import {
  applyContrast,
  applyFontChoice,
  applyMotionReduced,
  contrastOn,
  currentFontChoice,
  FONT_CHOICES,
  type FontChoiceId,
  motionReduced,
  OPEN_VIEW_EVENT,
} from '@/lib/viewPrefs';

const { t, locale } = useI18n();
const open = ref(false);
const fontId = ref<FontChoiceId>(currentFontChoice());
const contrast = ref(false);
const reduceMotion = ref(false);

const language = computed({
  get: () => locale.value as SupportedLocale,
  set: (value: SupportedLocale) => setLocale(value),
});

function sync(): void {
  fontId.value = currentFontChoice();
  contrast.value = contrastOn();
  reduceMotion.value = motionReduced();
}

function toggle(): void {
  open.value = !open.value;
  if (open.value) sync();
}

function chooseFont(id: FontChoiceId): void {
  fontId.value = id;
  applyFontChoice(id);
}

function toggleContrast(): void {
  contrast.value = !contrast.value;
  applyContrast(contrast.value);
}

function toggleMotion(): void {
  reduceMotion.value = !reduceMotion.value;
  applyMotionReduced(reduceMotion.value);
}

function reset(): void {
  applyFontChoice('normal');
  applyContrast(false);
  applyMotionReduced(false);
  setLocale(DEFAULT_LOCALE);
  sync();
}

function localeLabel(value: SupportedLocale): string {
  return t(`view.locale.${value}`);
}

function openFromPage(): void {
  open.value = true;
  sync();
}

onMounted(() => window.addEventListener(OPEN_VIEW_EVENT, openFromPage));
onUnmounted(() => window.removeEventListener(OPEN_VIEW_EVENT, openFromPage));
</script>

<template>
  <div class="relative">
    <button
      type="button"
      class="border-paper/35 text-paper hover:border-gold inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3.5 text-[0.9375rem]"
      :aria-expanded="open"
      :aria-label="t('nav.viewSettings')"
      @click="toggle"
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
      class="border-line text-ink absolute right-0 z-50 mt-3 w-[22rem] max-w-[calc(100vw-2rem)] rounded-2xl border bg-white p-5 shadow-xl"
    >
      <div class="flex items-start justify-between gap-3">
        <h2 class="text-lg font-semibold">{{ t('view.title') }}</h2>
        <button
          type="button"
          class="text-muted hover:text-ink grid h-8 w-8 place-items-center rounded-full"
          :aria-label="t('view.close')"
          @click="open = false"
        >
          ×
        </button>
      </div>

      <p class="mt-5 text-sm font-medium">{{ t('view.font') }}</p>
      <div class="mt-2 grid grid-cols-4 gap-2">
        <button
          v-for="choice in FONT_CHOICES"
          :key="choice.id"
          type="button"
          class="rounded-lg border px-1 py-2 text-sm"
          :class="
            fontId === choice.id
              ? 'border-ink bg-ink text-paper'
              : 'border-line text-ink hover:border-ink bg-white'
          "
          :aria-pressed="fontId === choice.id"
          @click="chooseFont(choice.id)"
        >
          {{ t(`view.fontSize.${choice.id}`) }}
        </button>
      </div>

      <div class="mt-5 flex items-center justify-between gap-4">
        <div>
          <p class="text-sm font-medium">{{ t('view.contrast') }}</p>
          <p class="text-muted mt-0.5 text-xs">{{ t('view.contrastHint') }}</p>
        </div>
        <button
          type="button"
          role="switch"
          class="relative h-7 w-12 shrink-0 rounded-full"
          :class="contrast ? 'bg-ink' : 'bg-[#e7e0d4]'"
          :aria-checked="contrast"
          :aria-label="t('view.contrast')"
          @click="toggleContrast"
        >
          <span
            class="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow"
            :class="contrast ? 'right-0.5' : 'left-0.5'"
          />
        </button>
      </div>

      <div class="mt-4 flex items-center justify-between gap-4">
        <div>
          <p class="text-sm font-medium">{{ t('view.motion') }}</p>
          <p class="text-muted mt-0.5 text-xs">{{ t('view.motionHint') }}</p>
        </div>
        <button
          type="button"
          role="switch"
          class="relative h-7 w-12 shrink-0 rounded-full"
          :class="reduceMotion ? 'bg-ink' : 'bg-[#e7e0d4]'"
          :aria-checked="reduceMotion"
          :aria-label="t('view.motion')"
          @click="toggleMotion"
        >
          <span
            class="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow"
            :class="reduceMotion ? 'right-0.5' : 'left-0.5'"
          />
        </button>
      </div>

      <label class="mt-5 block text-sm font-medium">
        {{ t('view.language') }}
        <select v-model="language" class="field mt-2 font-normal">
          <option v-for="value in SUPPORTED_LOCALES" :key="value" :value="value">
            {{ localeLabel(value) }}
          </option>
        </select>
      </label>

      <button
        type="button"
        class="bg-cream text-ink hover:bg-line mt-5 w-full rounded-lg py-3 text-sm"
        @click="reset"
      >
        {{ t('view.reset') }}
      </button>
    </div>
  </div>
</template>
