<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRoute, useRouter } from 'vue-router';

import AppIcon from '@/components/AppIcon.vue';
import ViewSettings from '@/components/ViewSettings.vue';
import { PRIMARY_NAV } from '@/constants/nav';
import { authClient } from '@/lib/authClient';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const session = authClient.useSession();
const onMe = computed(() => route.path === '/me');
const onAccount = computed(() => route.path === '/me' || route.path.startsWith('/admin'));
const isAdmin = computed(() => {
  const user = session.value.data?.user;
  return !!user && 'role' in user && user.role === 'admin';
});

async function logout(): Promise<void> {
  await authClient.signOut();
  await router.push('/');
}

function navIcon(to: string): 'map' | 'museum' | 'site' | 'exhibition' | 'plan' {
  if (to === '/museums') return 'museum';
  if (to === '/sites') return 'site';
  if (to === '/exhibitions') return 'exhibition';
  if (to === '/plans') return 'plan';
  return 'map';
}
</script>

<template>
  <header class="bg-ink text-paper sticky top-0 z-40">
    <div class="mx-auto flex h-16 max-w-[1200px] items-stretch gap-8 px-6">
      <RouterLink to="/" class="text-paper flex shrink-0 items-center gap-2 self-center">
        <span class="text-gold" aria-hidden="true">
          <svg class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
            <path
              d="M12 2c-4.4 0-8 3.4-8 7.6 0 5.4 8 12.4 8 12.4s8-7 8-12.4C20 5.4 16.4 2 12 2Zm0 10.2A2.6 2.6 0 1 1 12 7a2.6 2.6 0 0 1 0 5.2Z"
            />
          </svg>
        </span>
        <span class="leading-tight">
          <span class="block text-lg font-semibold tracking-tight">{{ t('app.title') }}</span>
          <span class="text-gold hidden text-[10px] tracking-widest uppercase sm:block">{{
            t('app.tagline')
          }}</span>
        </span>
      </RouterLink>

      <nav class="flex flex-1 items-stretch gap-3 text-sm md:gap-6">
        <RouterLink
          v-for="item in PRIMARY_NAV"
          :key="item.to"
          :to="item.to"
          class="text-paper/85 hover:text-paper inline-flex min-h-12 items-center gap-1.5 border-b-2 border-transparent text-base"
          active-class="!border-gold !text-gold"
          :aria-label="t(item.key)"
        >
          <AppIcon class="md:hidden" :name="navIcon(item.to)" />
          <span class="hidden md:inline">{{ t(item.key) }}</span>
          <span
            v-if="'badge' in item"
            class="bg-gold text-ink hidden rounded-full px-1.5 py-0.5 text-[10px] leading-none font-medium md:inline"
          >
            {{ t(item.badge) }}
          </span>
        </RouterLink>
      </nav>

      <div class="flex items-center gap-3 self-center">
        <ViewSettings />
        <template v-if="!session.isPending && session.data">
          <div v-if="isAdmin" class="account-menu">
            <span
              class="inline-flex items-center gap-1.5 text-sm"
              :class="onAccount ? 'text-gold' : 'text-paper'"
            >
              <AppIcon name="user" />
              <span class="hidden md:inline">{{ session.data.user.name }}</span>
            </span>
            <div class="account-panel">
              <div class="account-list">
                <RouterLink to="/me" class="account-item" :class="onMe ? 'text-gold' : 'text-ink'">
                  {{ t('nav.myPage') }}
                </RouterLink>
                <RouterLink
                  to="/admin"
                  class="account-item"
                  :class="route.path.startsWith('/admin') ? 'text-gold' : 'text-ink'"
                >
                  {{ t('nav.adminPage') }}
                </RouterLink>
              </div>
            </div>
          </div>
          <RouterLink
            v-else
            to="/me"
            class="hover:text-gold inline-flex min-h-11 items-center gap-1.5 text-sm"
            :class="onMe ? 'text-gold' : 'text-paper'"
            :aria-label="t('nav.myPage')"
          >
            <AppIcon name="user" />
            <span class="hidden md:inline">{{ session.data.user.name }}</span>
          </RouterLink>
          <button
            type="button"
            class="text-paper hover:text-gold inline-flex min-h-11 items-center gap-1.5 text-sm"
            :aria-label="t('auth.logout')"
            @click="logout"
          >
            <AppIcon name="logout" />
            <span class="hidden sm:inline">{{ t('auth.logout') }}</span>
          </button>
        </template>
        <template v-else-if="!session.isPending">
          <RouterLink
            to="/login"
            class="text-paper hover:text-gold inline-flex min-h-11 items-center gap-1.5 px-3 text-[15px]"
            :aria-label="t('nav.login')"
          >
            <AppIcon class="sm:hidden" name="login" />
            <span class="hidden sm:inline">{{ t('nav.login') }}</span>
          </RouterLink>
          <RouterLink
            to="/signup"
            class="bg-gold text-ink hover:bg-gold-hover inline-flex min-h-11 items-center gap-1.5 rounded-md px-3.5 text-[15px] font-semibold"
            :aria-label="t('nav.signup')"
          >
            <AppIcon class="sm:hidden" name="signup" />
            <span class="hidden sm:inline">{{ t('nav.signup') }}</span>
          </RouterLink>
        </template>
      </div>
    </div>
  </header>
</template>

<style scoped>
.account-menu {
  position: relative;
  display: none;
  height: 4rem;
  align-items: center;
}

@media (min-width: 640px) {
  .account-menu {
    display: flex;
  }
}

.account-panel {
  display: none;
  position: absolute;
  top: 100%;
  right: 0;
  z-index: 50;
  padding-top: 0.25rem;
}

.account-menu:hover .account-panel {
  display: block;
}

.account-list {
  min-width: 9.5rem;
  background: var(--color-paper);
  border: 1px solid var(--color-line);
  border-radius: 2px;
  padding: 0.25rem 0;
  box-shadow: 0 8px 24px rgb(28 25 23 / 12%);
}

.account-item {
  display: block;
  padding: 0.5rem 0.75rem;
  font-size: 0.875rem;
  white-space: nowrap;
}

.account-item:hover {
  background: var(--color-cream);
}
</style>
