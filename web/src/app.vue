<script setup lang="ts">
import { computed } from 'vue';
import { RouterView, useRoute } from 'vue-router';

import AppFooter from '@/components/AppFooter.vue';
import AppHeader from '@/components/AppHeader.vue';

const route = useRoute();
const isMap = computed(() => route.path === '/map' || route.path.startsWith('/map/'));
const isPlanEditor = computed(
  () => route.path.startsWith('/plans/') && route.path !== '/plans/new',
);
const fillScreen = computed(() => isMap.value || isPlanEditor.value);
</script>

<template>
  <div class="flex min-h-screen flex-col" :class="{ 'h-screen overflow-hidden': fillScreen }">
    <AppHeader class="shrink-0" />
    <main class="min-h-0 flex-1" :class="isMap ? 'relative' : isPlanEditor ? 'flex flex-col' : ''">
      <RouterView />
    </main>
    <AppFooter v-if="!fillScreen" />
  </div>
</template>
