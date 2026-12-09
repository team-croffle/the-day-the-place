import type { HealthStatus } from '@nest-vue/shared';

/** Redis가 죽어도 HTTP는 200이다. 상태만 degraded로 둔다. */
export function overallHealth(database: HealthStatus, redis: HealthStatus): HealthStatus {
  return database === 'ok' && redis === 'ok' ? 'ok' : 'degraded';
}
