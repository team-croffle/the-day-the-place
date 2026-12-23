import type { HealthStatus } from '@nest-vue/shared';

/** 카탈로그 읽기가 실패해도 HTTP는 200이다. 상태만 degraded로 둔다. */
export function overallHealth(database: HealthStatus, catalog: HealthStatus): HealthStatus {
  return database === 'ok' && catalog === 'ok' ? 'ok' : 'degraded';
}
