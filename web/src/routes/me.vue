<script setup lang="ts">
import {
  API_ROUTES,
  MAP_REGION_CHIPS,
  type FavoriteItem,
  type PlanCard,
  type PlanTransport,
  type ReviewItem,
  type VisitItem,
} from '@nest-vue/shared';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRouter } from 'vue-router';

import Skeleton from '@/components/Skeleton.vue';
import { apiFetch } from '@/composables/useApi';
import { authClient } from '@/lib/authClient';
import { placeDetailPath } from '@/lib/placePath';

const { t, locale } = useI18n();
const router = useRouter();
const session = authClient.useSession();

const tab = ref<'plans' | 'visits' | 'favorites' | 'alerts'>('plans');
const regions = MAP_REGION_CHIPS.filter((chip) => chip.code !== 'all');
const favorites = ref<FavoriteItem[]>([]);
const plans = ref<PlanCard[]>([]);
const visits = ref<VisitItem[]>([]);
const myReviews = ref<ReviewItem[]>([]);
const minePending = ref(true);
const favoritesFailed = ref(false);
const visitsFailed = ref(false);
const reviewsFailed = ref(false);
const plansFailed = ref(false);
const favoriteCount = computed(() => favorites.value.length);
const transportLabel: Record<PlanTransport, string> = {
  car: 'plans.transportCar',
  transit: 'plans.transportTransit',
  walk: 'plans.transportWalk',
};
const visitCount = computed(
  () => new Set(visits.value.map((item) => `${item.source}:${item.placeId}`)).size,
);
const reviewCount = computed(() => myReviews.value.length);
const unverifiedReviews = computed(() => myReviews.value.filter((item) => !item.visitId));
const visitsTabFailed = computed(() => visitsFailed.value || reviewsFailed.value);
const tabs = computed(() => [
  {
    id: 'plans' as const,
    label: 'me.tabPlans',
    count: plansFailed.value ? '—' : String(plans.value.length),
  },
  {
    id: 'visits' as const,
    label: 'me.tabVisits',
    count: visitsTabFailed.value
      ? '—'
      : String(visits.value.length + unverifiedReviews.value.length),
  },
  {
    id: 'favorites' as const,
    label: 'me.tabFavorites',
    count: favoritesFailed.value ? '—' : String(favoriteCount.value),
  },
  { id: 'alerts' as const, label: 'me.tabAlerts', count: '0' },
]);

const user = computed(() => session.value.data?.user ?? null);
const initials = computed(() => user.value?.name.slice(0, 1) ?? '');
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
    if (!pending && data) void loadMine();
  },
  { immediate: true },
);

async function loadMine(): Promise<void> {
  minePending.value = true;
  favoritesFailed.value = false;
  visitsFailed.value = false;
  reviewsFailed.value = false;
  plansFailed.value = false;
  const [favoriteResult, visitResult, reviewResult, planResult] = await Promise.allSettled([
    apiFetch<FavoriteItem[]>(`/${API_ROUTES.FAVORITES}`),
    apiFetch<VisitItem[]>(`/${API_ROUTES.VISITS}`),
    apiFetch<ReviewItem[]>(`/${API_ROUTES.REVIEWS}/mine`),
    apiFetch<PlanCard[]>(`/${API_ROUTES.PLANS}/mine`),
  ]);
  if (favoriteResult.status === 'fulfilled') favorites.value = favoriteResult.value;
  else {
    favoritesFailed.value = true;
    favorites.value = [];
  }
  if (visitResult.status === 'fulfilled') visits.value = visitResult.value;
  else {
    visitsFailed.value = true;
    visits.value = [];
  }
  if (reviewResult.status === 'fulfilled') myReviews.value = reviewResult.value;
  else {
    reviewsFailed.value = true;
    myReviews.value = [];
  }
  if (planResult.status === 'fulfilled') plans.value = planResult.value;
  else {
    plansFailed.value = true;
    plans.value = [];
  }
  minePending.value = false;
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
  <div
    v-if="session.isPending"
    class="mx-auto max-w-[1200px] space-y-3 px-6 py-16"
    aria-busy="true"
  >
    <p class="sr-only">{{ t('me.loading') }}</p>
    <Skeleton class="h-8 w-40" />
    <Skeleton class="h-4 w-64" />
    <Skeleton class="h-24" />
  </div>

  <div v-else-if="user">
    <section class="bg-ink text-paper">
      <div class="mx-auto max-w-[1200px] px-6 pt-6 pb-20">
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

    <div class="mx-auto -mt-10 max-w-[1200px] px-6 pb-16">
      <section
        class="grid gap-px overflow-hidden rounded-lg bg-white shadow-sm sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1.4fr)_repeat(4,1fr)]"
      >
        <div class="px-6 py-5">
          <p class="text-muted text-xs">{{ t('me.exploreRate') }}</p>
          <p class="mt-2 text-3xl font-semibold">0<span class="text-xl font-medium">%</span></p>
          <p class="text-muted mt-2 text-xs">
            {{
              visitsFailed
                ? t('me.loadFailed')
                : visitCount === 0
                  ? t('me.exploreDetail')
                  : t('me.explorePending')
            }}
          </p>
        </div>
        <div class="px-6 py-5 lg:border-l lg:border-[#eee6da]">
          <p class="text-muted text-xs">{{ t('me.visited') }}</p>
          <p class="mt-2 text-3xl font-semibold">
            {{ visitsFailed ? '—' : t('me.placeCount', { count: visitCount }) }}
          </p>
        </div>
        <div class="px-6 py-5 lg:border-l lg:border-[#eee6da]">
          <p class="text-muted text-xs">{{ t('me.reviews') }}</p>
          <p class="mt-2 text-3xl font-semibold">
            {{ reviewsFailed ? '—' : t('me.itemCount', { count: reviewCount }) }}
          </p>
        </div>
        <div class="px-6 py-5 lg:border-l lg:border-[#eee6da]">
          <p class="text-muted text-xs">{{ t('me.plansMade') }}</p>
          <p class="mt-2 text-3xl font-semibold">
            {{ plansFailed ? '—' : t('me.itemCount', { count: plans.length }) }}
          </p>
        </div>
        <div class="px-6 py-5 lg:border-l lg:border-[#eee6da]">
          <p class="text-muted text-xs">{{ t('me.favorites') }}</p>
          <p class="mt-2 text-3xl font-semibold">
            {{ favoritesFailed ? '—' : t('me.placeCount', { count: favoriteCount }) }}
          </p>
        </div>
      </section>

      <div class="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <div class="flex flex-wrap gap-6 border-b border-[#e6dfd2] text-sm" role="tablist">
            <button
              v-for="item in tabs"
              :key="item.id"
              type="button"
              role="tab"
              class="-mb-px border-b-2 px-0.5 pb-2"
              :class="tab === item.id ? 'border-ink font-medium' : 'text-muted border-transparent'"
              :aria-selected="tab === item.id"
              @click="tab = item.id"
            >
              {{ t(item.label) }}
              <span
                class="ml-1.5 inline-block min-w-4 px-1 text-center text-[0.625rem] leading-4"
                :class="tab === item.id ? 'bg-ink text-paper' : 'text-muted bg-[#ece7df]'"
              >
                {{ item.count }}
              </span>
            </button>
          </div>

          <div v-if="tab === 'plans'" class="mt-4 bg-white shadow-sm">
            <div v-if="minePending" class="space-y-3 px-6 py-8" aria-busy="true">
              <p class="sr-only">{{ t('me.loading') }}</p>
              <Skeleton class="h-16" />
              <Skeleton class="h-16" />
            </div>
            <p v-else-if="plansFailed" class="text-muted px-6 py-12 text-center text-sm">
              {{ t('me.loadFailed') }}
            </p>
            <template v-else>
              <ul v-if="plans.length > 0" class="divide-y divide-[#e6dfd2]">
                <li v-for="plan in plans" :key="plan.id">
                  <RouterLink :to="`/plans/${plan.id}`" class="block px-6 py-4">
                    <p class="font-medium">{{ plan.title }}</p>
                    <p class="text-muted mt-1 text-sm">
                      {{ plan.startsOn }} – {{ plan.endsOn }} ·
                      {{
                        plan.firstStopName && plan.stopCount > 1
                          ? t('plans.stopMore', {
                              name: plan.firstStopName,
                              count: plan.stopCount - 1,
                            })
                          : plan.firstStopName || t('plans.stopCount', { count: plan.stopCount })
                      }}
                      · {{ t(transportLabel[plan.transport]) }}
                    </p>
                  </RouterLink>
                </li>
              </ul>
              <div class="px-6 py-12 text-center">
                <p v-if="plans.length === 0" class="text-muted text-sm">{{ t('me.emptyPlans') }}</p>
                <RouterLink
                  to="/plans/new"
                  class="bg-gold text-ink hover:bg-gold-hover mt-4 inline-flex rounded-md px-4 py-2 text-sm font-medium"
                >
                  {{ t('me.newPlan') }}
                </RouterLink>
              </div>
            </template>
          </div>
          <div v-else-if="tab === 'visits'">
            <div
              v-if="minePending"
              class="mt-4 space-y-3 bg-white px-6 py-8 shadow-sm"
              aria-busy="true"
            >
              <p class="sr-only">{{ t('me.loading') }}</p>
              <Skeleton class="h-16" />
              <Skeleton class="h-16" />
            </div>
            <p
              v-else-if="visitsTabFailed"
              class="text-muted mt-4 bg-white px-6 py-12 text-center text-sm shadow-sm"
            >
              {{ t('me.loadFailed') }}
            </p>
            <ul
              v-else-if="visits.length > 0 || unverifiedReviews.length > 0"
              class="mt-4 divide-y divide-[#e6dfd2] bg-white shadow-sm"
            >
              <li v-for="item in visits" :key="item.id" class="px-6 py-4">
                <RouterLink :to="placeDetailPath(item.kind, item.placeId)" class="font-medium">
                  {{ item.name }}
                </RouterLink>
                <p class="text-muted mt-1 text-sm">
                  {{ item.visitedAt.slice(0, 10) }}
                  ·
                  {{ item.reviewId ? t('me.visitReviewed') : t('me.visitNeedsReview') }}
                </p>
              </li>
              <li v-for="item in unverifiedReviews" :key="item.id" class="px-6 py-4">
                <RouterLink :to="placeDetailPath(item.kind, item.placeId)" class="font-medium">
                  {{ item.name }}
                </RouterLink>
                <p class="text-muted mt-1 text-sm">{{ t('me.unverifiedReview') }}</p>
                <p class="mt-1 line-clamp-2 text-sm">{{ item.body }}</p>
              </li>
            </ul>
            <p v-else class="text-muted mt-4 bg-white px-6 py-12 text-center text-sm shadow-sm">
              {{ t('me.emptyVisits') }}
            </p>
          </div>
          <div v-else-if="tab === 'favorites'">
            <div
              v-if="minePending"
              class="mt-4 space-y-3 bg-white px-6 py-8 shadow-sm"
              aria-busy="true"
            >
              <p class="sr-only">{{ t('me.loading') }}</p>
              <Skeleton class="h-16" />
              <Skeleton class="h-16" />
            </div>
            <p
              v-else-if="favoritesFailed"
              class="text-muted mt-4 bg-white px-6 py-12 text-center text-sm shadow-sm"
            >
              {{ t('me.loadFailed') }}
            </p>
            <ul
              v-else-if="favorites.length > 0"
              class="mt-4 divide-y divide-[#e6dfd2] bg-white shadow-sm"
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
                <button
                  type="button"
                  class="text-muted shrink-0 text-sm"
                  @click="removeFavorite(item)"
                >
                  {{ t('me.removeFavorite') }}
                </button>
              </li>
            </ul>
            <p v-else class="text-muted mt-4 bg-white px-6 py-12 text-center text-sm shadow-sm">
              {{ t('me.emptyFavorites') }}
            </p>
          </div>
          <p v-else class="text-muted mt-4 bg-white px-6 py-12 text-center text-sm shadow-sm">
            {{ t('me.emptyAlerts') }}
          </p>
        </div>

        <aside class="space-y-4">
          <section class="rounded-lg bg-white p-4 shadow-sm">
            <h2 class="text-sm font-medium">{{ t('me.regionTitle') }}</h2>
            <ul class="mt-3 space-y-2">
              <li
                v-for="region in regions"
                :key="region.code"
                class="grid grid-cols-[2.5rem_minmax(0,1fr)_1.5rem] items-center gap-2 text-xs"
              >
                <span class="text-muted">{{ region.ko }}</span>
                <span class="block h-1.5 rounded-full bg-[#e7dcc8]">
                  <span class="bg-gold block h-full w-0 rounded-full"></span>
                </span>
                <span class="text-muted text-right">0</span>
              </li>
            </ul>
          </section>
          <section class="rounded-lg bg-white p-4 shadow-sm">
            <h2 class="text-sm font-medium">{{ t('me.badgesTitle') }}</h2>
            <p class="text-muted mt-3 text-sm">{{ t('me.emptyBadges') }}</p>
          </section>
        </aside>
      </div>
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
  font-size: 0.6875rem;
  letter-spacing: 0.04em;
}

.me-logout {
  flex-shrink: 0;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 0.375rem;
  padding: 0.4rem 0.8rem;
  font-size: 0.75rem;
}

.me-logout:hover {
  border-color: #d7b56d;
  color: #d7b56d;
}
</style>
