<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';

import { requestViewSettings } from '@/lib/viewPrefs';

const { t } = useI18n();

const steps = [
  { title: 'about.findTitle', body: 'about.findBody', icon: 'search' },
  { title: 'about.keepTitle', body: 'about.keepBody', icon: 'keep' },
  { title: 'about.shareTitle', body: 'about.shareBody', icon: 'share' },
] as const;

const sources = [
  ['about.sourceTour', 'about.sourceTourBody'],
  ['about.sourceHeritage', 'about.sourceHeritageBody'],
  ['about.sourceAssociation', 'about.sourceAssociationBody'],
  ['about.sourceNews', 'about.sourceNewsBody'],
  ['about.sourceEmuseum', 'about.sourceEmuseumBody'],
  ['about.sourceCulture', 'about.sourceCultureBody'],
] as const;

const comfort = [
  ['about.settingsTitle', 'about.settingsBody'],
  ['about.keyboardTitle', 'about.keyboardBody'],
  ['about.readerTitle', 'about.readerBody'],
  ['about.motionTitle', 'about.motionBody'],
] as const;
</script>

<template>
  <div>
    <section class="bg-ink text-paper">
      <div class="mx-auto max-w-[1200px] px-6 pt-8 pb-14">
        <p class="text-paper/70 text-sm">
          <RouterLink to="/" class="hover:text-paper">{{ t('places.home') }}</RouterLink>
          <span aria-hidden="true"> / </span>
          <span>{{ t('about.crumb') }}</span>
        </p>
        <h1 class="mt-8 max-w-[620px] text-[clamp(2rem,4vw,2.75rem)] leading-snug font-semibold">
          {{ t('about.heading') }}
        </h1>
        <p class="text-paper/80 mt-4 max-w-[620px] text-base leading-relaxed">
          {{ t('about.lead') }}
        </p>
      </div>
    </section>

    <div class="mx-auto max-w-[1200px] px-6 py-14">
      <h2 class="text-2xl font-semibold">{{ t('about.how') }}</h2>
      <ul class="mt-6 grid gap-4 md:grid-cols-3">
        <li v-for="step in steps" :key="step.title" class="rounded-lg bg-white p-6">
          <span
            class="bg-cream text-ink grid size-11 place-items-center rounded-md"
            aria-hidden="true"
          >
            <svg
              class="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <template v-if="step.icon === 'search'">
                <circle cx="11" cy="11" r="6" />
                <path d="M20 20l-3.5-3.5" />
              </template>
              <template v-else-if="step.icon === 'keep'">
                <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-3-6 3V5a1 1 0 0 1 1-1z" />
              </template>
              <template v-else>
                <circle cx="6" cy="12" r="2" />
                <circle cx="16" cy="7" r="2" />
                <circle cx="16" cy="17" r="2" />
                <path d="M8 11l6-3" />
                <path d="M8 13l6 3" />
              </template>
            </svg>
          </span>
          <h3 class="mt-4 text-lg font-semibold">{{ t(step.title) }}</h3>
          <p class="text-muted mt-2 text-sm leading-relaxed">{{ t(step.body) }}</p>
        </li>
      </ul>

      <h2 class="mt-16 text-2xl font-semibold">{{ t('about.sources') }}</h2>
      <p class="text-muted mt-3 max-w-[620px] text-sm leading-relaxed">
        {{ t('about.sourcesLead') }}
      </p>
      <dl class="mt-6">
        <div
          v-for="[name, body] in sources"
          :key="name"
          class="border-line grid gap-1 border-b py-4 sm:grid-cols-[16rem_minmax(0,1fr)] sm:gap-8"
        >
          <dt class="font-semibold">{{ t(name) }}</dt>
          <dd class="text-muted text-sm">{{ t(body) }}</dd>
        </div>
      </dl>

      <h2 class="mt-16 text-2xl font-semibold">{{ t('about.comfort') }}</h2>
      <dl class="mt-6">
        <div v-for="[name, body] in comfort" :key="name" class="border-line border-b py-4">
          <dt class="font-semibold">{{ t(name) }}</dt>
          <dd class="text-muted mt-1 max-w-[720px] text-sm leading-relaxed">{{ t(body) }}</dd>
        </div>
      </dl>
      <button
        type="button"
        class="bg-ink text-paper hover:bg-ink/90 mt-6 inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold"
        @click="requestViewSettings"
      >
        <svg
          class="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.7"
            d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"
          />
          <circle cx="12" cy="12" r="2.5" stroke-width="1.7" />
        </svg>
        {{ t('about.openSettings') }}
      </button>

      <section
        class="mt-16 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-white px-6 py-5"
      >
        <div>
          <h2 class="font-semibold">{{ t('about.contactTitle') }}</h2>
          <p class="text-muted mt-1 text-sm">{{ t('about.contactBody') }}</p>
        </div>
      </section>
    </div>
  </div>
</template>
