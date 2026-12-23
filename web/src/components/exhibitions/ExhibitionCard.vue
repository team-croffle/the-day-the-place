<script setup lang="ts">
import type { Exhibition } from '@nest-vue/shared';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';

import BrandMark from '@/components/BrandMark.vue';
import { exhibitionPeriod } from '@/lib/exhibitionPeriod';

const props = defineProps<{
  exhibition: Exhibition;
  featured?: boolean;
}>();

const { t } = useI18n();
const broken = ref(false);
const showImage = computed(() => Boolean(props.exhibition.imageUrl) && !broken.value);

watch(
  () => props.exhibition.imageUrl,
  () => {
    broken.value = false;
  },
);
</script>

<template>
  <RouterLink
    :to="`/exhibitions/${exhibition.id}`"
    class="block h-full overflow-hidden rounded-lg border"
    :class="
      featured
        ? 'hover:border-ink/20 border-transparent bg-white shadow-sm sm:grid sm:grid-cols-2'
        : 'border-line bg-paper'
    "
  >
    <div
      class="stripe-light relative"
      :class="featured ? 'min-h-56 sm:min-h-72' : 'aspect-[250/190]'"
    >
      <img
        v-if="showImage"
        :src="exhibition.imageUrl!"
        :alt="exhibition.title"
        :loading="featured ? 'eager' : 'lazy'"
        decoding="async"
        class="absolute inset-0 h-full w-full object-cover"
        @error="broken = true"
      />
      <BrandMark v-else class="absolute inset-0" />
      <span
        class="bg-ink/80 text-paper absolute top-3 left-3 z-10 rounded-sm px-2 py-0.5 text-[0.6875rem]"
      >
        {{ t(`exhibitions.status.${exhibition.status}`) }}
      </span>
    </div>
    <div class="flex flex-col" :class="featured ? 'p-4 sm:p-6' : 'gap-1.5 p-[18px]'">
      <h3 class="font-semibold" :class="featured ? 'text-lg' : 'line-clamp-1 min-w-0 text-lg'">
        {{ exhibition.title }}
      </h3>
      <p v-if="featured" class="text-muted mt-2 line-clamp-3 text-sm">{{ exhibition.summary }}</p>
      <p class="text-muted mt-2 text-xs">
        {{ exhibitionPeriod(exhibition.startsOn, exhibition.endsOn) }}
      </p>
      <p class="mt-1 text-xs">{{ exhibition.placeName }}</p>
      <span
        v-if="featured"
        class="bg-ink text-paper mt-4 inline-flex w-fit rounded-sm px-3 py-1.5 text-xs"
      >
        {{ t('exhibitions.readMore') }}
      </span>
    </div>
  </RouterLink>
</template>
