<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink, useRouter } from 'vue-router';

import AuthShell from '@/components/AuthShell.vue';
import { authClient, authErrorCode } from '@/lib/authClient';

const { t } = useI18n();
const router = useRouter();
const session = authClient.useSession();

const email = ref('');
const password = ref('');
const showPassword = ref(false);
const pending = ref(false);
const errorKey = ref<string | null>(null);

watch(
  () => session.value.data,
  (data) => {
    if (data) void router.replace('/');
  },
);

async function submit(): Promise<void> {
  errorKey.value = null;
  pending.value = true;
  const { error } = await authClient.signIn.email({
    email: email.value,
    password: password.value,
  });
  pending.value = false;
  if (!error) return;

  const code = authErrorCode(error);
  if (code === 'EMAIL_NOT_VERIFIED') {
    errorKey.value = 'auth.emailUnverified';
    return;
  }
  errorKey.value = code === 'INVALID_EMAIL_OR_PASSWORD' ? 'auth.invalidCredentials' : 'auth.failed';
}
</script>

<template>
  <AuthShell>
    <p class="text-muted text-xs">{{ t('auth.loginHeading') }}</p>
    <h1 class="mt-2 text-3xl font-semibold">{{ t('auth.loginTitle') }}</h1>
    <p class="text-muted mt-2 text-sm">{{ t('auth.loginLead') }}</p>
    <form class="mt-8 space-y-4" @submit.prevent="submit">
      <label class="block text-sm">
        <span>{{ t('auth.email') }}</span>
        <input v-model="email" type="email" required autocomplete="email" class="field" />
      </label>
      <label class="block text-sm">
        <span>{{ t('auth.password') }}</span>
        <span class="mt-1 flex gap-2">
          <input
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            required
            autocomplete="current-password"
            class="field mt-0"
          />
          <button
            type="button"
            class="border-line shrink-0 rounded-md border px-3 text-sm whitespace-nowrap"
            @click="showPassword = !showPassword"
          >
            {{ showPassword ? t('auth.hidePassword') : t('auth.showPassword') }}
          </button>
        </span>
      </label>
      <p v-if="errorKey" class="text-sm text-red-700">{{ t(errorKey) }}</p>
      <p class="text-right text-sm">
        <RouterLink to="/forgot-password" class="text-ink underline">
          {{ t('auth.forgotPassword') }}
        </RouterLink>
      </p>
      <button type="submit" class="btn-ink w-full" :disabled="pending">
        {{ pending ? t('auth.pending') : t('auth.loginSubmit') }}
      </button>
    </form>
    <p class="text-muted mt-6 text-sm">
      {{ t('auth.noAccount') }}
      <RouterLink to="/signup" class="text-ink underline">{{ t('nav.signup') }}</RouterLink>
    </p>
  </AuthShell>
</template>
