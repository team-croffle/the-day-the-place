<script setup lang="ts">
import { MAP_REGION_CHIPS } from '@nest-vue/shared';
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import AppIcon from '@/components/AppIcon.vue';

const { t } = useI18n();
const router = useRouter();

const q = ref('');
const region = ref('all');
const era = ref('all');

const eras = [
  { id: 'all', key: 'home.eraAll' },
  { id: 'three', key: 'home.eraThree' },
  { id: 'goryeo', key: 'home.eraGoryeo' },
  { id: 'joseon', key: 'home.eraJoseon' },
  { id: 'modern', key: 'home.eraModern' },
] as const;

function search(): void {
  const query: Record<string, string> = {};
  const name = q.value.trim();
  if (name) {
    query.q = name;
  }
  if (region.value !== 'all') {
    query.region = region.value;
  }
  void router.push({ path: '/map', query });
}
</script>

<template>
  <div class="relative z-10 mx-auto -mt-11 max-w-[1000px] px-6">
    <form
      class="border-line bg-paper flex flex-wrap gap-2 rounded-lg border p-3 shadow-[0_12px_32px_rgba(28,25,23,0.14)]"
      @submit.prevent="search"
    >
      <select
        v-model="region"
        class="border-line min-h-[52px] flex-[1_1_110px] rounded-md border bg-white px-3 text-base"
        :aria-label="t('home.region')"
      >
        <option v-for="chip in MAP_REGION_CHIPS" :key="chip.code" :value="chip.code">
          {{ chip.ko }}
        </option>
      </select>
      <select
        v-model="era"
        class="border-line min-h-[52px] flex-[1_1_110px] rounded-md border bg-white px-3 text-base"
        :aria-label="t('home.era')"
      >
        <option v-for="item in eras" :key="item.id" :value="item.id">
          {{ t(item.key) }}
        </option>
      </select>
      <label class="flex min-h-[52px] min-w-0 flex-[999_1_240px] items-center px-3.5">
        <span class="sr-only">{{ t('home.search') }}</span>
        <input
          v-model="q"
          type="search"
          class="placeholder:text-muted w-full bg-transparent text-[1.0625rem] outline-none"
          :placeholder="t('home.searchPlaceholder')"
        />
      </label>
      <button
        type="submit"
        class="bg-ink text-paper hover:bg-ink/90 inline-flex min-h-[52px] flex-[1_1_100px] items-center justify-center gap-2 rounded-md px-4 text-[1.0625rem] font-semibold"
        :aria-label="t('home.search')"
      >
        <AppIcon name="search" />
        {{ t('home.search') }}
      </button>
    </form>
  </div>
</template>
