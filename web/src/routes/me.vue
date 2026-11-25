<script setup lang="ts">
import { API_ROUTES, type FavoriteItem } from '@nest-vue/shared';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRouter } from 'vue-router';

import Skeleton from '@/components/Skeleton.vue';
import { apiFetch } from '@/composables/useApi';
import { authClient } from '@/lib/authClient';
import { placeDetailPath } from '@/lib/placePath';

const VISIT_COUNT = 0;

const { t, locale } = useI18n();
const router = useRouter();
const session = authClient.useSession();

const tab = ref<'visits' | 'favorites'>('visits');
const favorites = ref<FavoriteItem[]>([]);
const favoriteCount = computed(() => favorites.value.length);

const user = computed(() => session.value.data?.user ?? null);
const initials = computed(() => user.value?.name.slice(0, 2) ?? '');
const joined = computed(() => {
  const createdAt = user.value?.createdAt;
  if (!createdAt) return '';
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '';
  const formatted = new Intl.DateTimeFormat(locale.value === 'ko' ? 'ko-KR' : 'en-US', {
    year: 'numeric',
    month: 'long',
  }).format(date);
  return t('me.joined', { date: formatted });
});

watch(
  () => [session.value.isPending, session.value.data] as const,
  ([pending, data]) => {
    if (!pending && !data) void router.replace('/login');
    if (!pending && data) void loadFavorites();
  },
  { immediate: true },
);

async function loadFavorites(): Promise<void> {
  try {
    favorites.value = await apiFetch<FavoriteItem[]>(`/${API_ROUTES.FAVORITES}`);
  } catch {
    favorites.value = [];
  }
}

async function removeFavorite(item: FavoriteItem): Promise<void> {
  try {
    await apiFetch<void>(
      `/${API_ROUTES.FAVORITES}/${encodeURIComponent(item.source)}/${encodeURIComponent(item.placeId)}`,
      { method: 'DELETE' },
    );
    favorites.value = favorites.value.filter(
      (row) => row.source !== item.source || row.placeId !== item.placeId,
    );
  } catch {
    return;
  }
}

async function logout(): Promise<void> {
  await authClient.signOut();
  await router.push('/');
}
</script>

<template>
  <div v-if="session.isPending" class="mx-auto max-w-7xl space-y-3 px-6 py-16" aria-busy="true">
    <p class="sr-only">{{ t('me.loading') }}</p>
    <Skeleton class="h-8 w-40" />
    <Skeleton class="h-4 w-64" />
    <Skeleton class="h-24" />
  </div>

  <div v-else-if="user">
    <section class="bg-ink text-paper">
      <div class="mx-auto max-w-7xl px-6 pt-6 pb-20">
        <p class="text-paper/55 text-xs">
          <RouterLink to="/" class="hover:text-paper">{{ t('me.breadcrumbHome') }}</RouterLink>
          <span aria-hidden="true"> › </span>
          <span>{{ t('me.breadcrumb') }}</span>
        </p>

        <div class="mt-5 flex items-start justify-between gap-4">
          <div class="flex items-center gap-4">
            <div class="me-avatar">{{ initials }}</div>
            <div class="min-w-0">
              <p class="me-rank">{{ t('me.rank') }}</p>
              <h1 class="mt-0.5 text-2xl leading-tight font-semibold">
                {{ user.name }}<span v-if="locale === 'ko'"> 님</span>
              </h1>
              <p class="mt-1 text-xs text-white/55">
                {{ user.email }}
                <span v-if="joined"> · {{ joined }}</span>
              </p>
            </div>
          </div>
          <button type="button" class="me-logout" @click="logout">
            {{ t('auth.logout') }}
          </button>
        </div>
      </div>
    </section>

    <div class="mx-auto -mt-10 max-w-7xl px-6 pb-16">
      <section class="grid gap-px overflow-hidden rounded-lg bg-white shadow-sm sm:grid-cols-2">
        <div class="px-6 py-5">
          <p class="text-muted text-xs">{{ t('me.visited') }}</p>
          <p class="mt-2 text-3xl font-semibold">
            {{ t('me.placeCount', { count: VISIT_COUNT }) }}
          </p>
        </div>
        <div class="px-6 py-5 sm:border-l sm:border-[#eee6da]">
          <p class="text-muted text-xs">{{ t('me.favorites') }}</p>
          <p class="mt-2 text-3xl font-semibold">
            {{ t('me.placeCount', { count: favoriteCount }) }}
          </p>
        </div>
      </section>

      <div class="mt-8 flex gap-6 border-b border-[#e6dfd2] text-sm" role="tablist">
        <button
          type="button"
          role="tab"
          class="-mb-px border-b-2 px-0.5 pb-2"
          :class="tab === 'visits' ? 'border-ink font-medium' : 'text-muted border-transparent'"
          :aria-selected="tab === 'visits'"
          @click="tab = 'visits'"
        >
          {{ t('me.tabVisits') }}
          <span
            class="ml-1.5 inline-block min-w-4 px-1 text-center text-[10px] leading-4"
            :class="tab === 'visits' ? 'bg-ink text-paper' : 'text-muted bg-[#ece7df]'"
          >
            {{ VISIT_COUNT }}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          class="-mb-px border-b-2 px-0.5 pb-2"
          :class="tab === 'favorites' ? 'border-ink font-medium' : 'text-muted border-transparent'"
          :aria-selected="tab === 'favorites'"
          @click="tab = 'favorites'"
        >
          {{ t('me.tabFavorites') }}
          <span
            class="ml-1.5 inline-block min-w-4 px-1 text-center text-[10px] leading-4"
            :class="tab === 'favorites' ? 'bg-ink text-paper' : 'text-muted bg-[#ece7df]'"
          >
            {{ favoriteCount }}
          </span>
        </button>
      </div>

      <ul
        v-if="tab === 'favorites' && favorites.length > 0"
        class="mt-4 divide-y divide-[#e6dfd2] bg-white shadow-[0_8px_24px_rgba(28,25,23,0.04)]"
      >
        <li
          v-for="item in favorites"
          :key="`${item.source}:${item.placeId}`"
          class="flex items-center justify-between gap-4 px-6 py-4"
        >
          <RouterLink
            :to="placeDetailPath(item.kind, item.placeId)"
            class="min-w-0 truncate font-medium"
          >
            {{ item.name }}
          </RouterLink>
          <button type="button" class="text-muted shrink-0 text-sm" @click="removeFavorite(item)">
            {{ t('me.removeFavorite') }}
          </button>
        </li>
      </ul>
      <p
        v-else
        class="text-muted mt-4 bg-white px-6 py-12 text-center text-sm shadow-[0_8px_24px_rgba(28,25,23,0.04)]"
      >
        {{ tab === 'visits' ? t('me.emptyVisits') : t('me.emptyFavorites') }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.me-avatar {
  display: grid;
  width: 4.25rem;
  height: 4.25rem;
  flex-shrink: 0;
  place-items: center;
  border-radius: 999px;
  background: #c4a574;
  color: #1c1917;
  font-size: 1.05rem;
  font-weight: 600;
}

.me-rank {
  color: #d7b56d;
  font-size: 11px;
  letter-spacing: 0.04em;
}

.me-logout {
  flex-shrink: 0;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 0.375rem;
  padding: 0.4rem 0.8rem;
  font-size: 12px;
}

.me-logout:hover {
  border-color: #d7b56d;
  color: #d7b56d;
}
</style>
