import { createApp } from 'vue';

import App from './app.vue';

import './assets/main.css';
import { i18n } from './i18n';
import { applyStoredView } from './lib/viewPrefs';
import { router } from './router';

applyStoredView();
createApp(App).use(router).use(i18n).mount('#app');
