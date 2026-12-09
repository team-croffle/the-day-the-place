import type Redis from 'ioredis';

import type { CatalogKeyValue } from './catalog.store';

const REFRESH_IF_VALUE = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('pexpire', KEYS[1], ARGV[2])
end
return 0
`;

const DELETE_IF_VALUE = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
end
return 0
`;

/** ioredis를 카탈로그 저장소가 쓰는 명령으로 감싼다. */
export class RedisCatalogClient implements CatalogKeyValue {
  constructor(private readonly redis: Redis) {}

  get(key: string): Promise<string | null> {
    return this.redis.get(key);
  }

  set(key: string, value: string): Promise<unknown> {
    return this.redis.set(key, value);
  }

  rename(key: string, newKey: string): Promise<unknown> {
    return this.redis.rename(key, newKey);
  }

  async del(keys: readonly string[]): Promise<unknown> {
    if (keys.length === 0) {
      return 0;
    }
    return this.redis.del(...keys);
  }

  async keys(pattern: string): Promise<string[]> {
    const found: string[] = [];
    let cursor = '0';
    do {
      const [next, batch] = await this.redis.scan(cursor, 'MATCH', pattern, 'COUNT', 500);
      cursor = next;
      found.push(...batch);
    } while (cursor !== '0');
    return found;
  }

  async setIfAbsent(key: string, value: string, ttlMs: number): Promise<boolean> {
    const set = await this.redis.set(key, value, 'PX', ttlMs, 'NX');
    return set === 'OK';
  }

  async refreshIfValue(key: string, value: string, ttlMs: number): Promise<boolean> {
    const updated = await this.redis.eval(REFRESH_IF_VALUE, 1, key, value, String(ttlMs));
    return updated === 1;
  }

  async deleteIfValue(key: string, value: string): Promise<boolean> {
    const removed = await this.redis.eval(DELETE_IF_VALUE, 1, key, value);
    return removed === 1;
  }
}

/** 비어 있으면 서버를 켜지 않는다. 연결 실패와는 따로다. */
export function requireRedisUrl(value: string | undefined): string {
  const url = (value ?? '').trim();
  if (url === '') {
    throw new Error('REDIS_URL is required');
  }
  return url;
}

/** 연결을 시작만 한다. 실패해도 기동을 막지 않고 클라이언트의 재연결에 맡긴다. */
export function startRedis(
  redis: { status: string; connect: () => Promise<unknown> },
  onError: (error: unknown) => void,
): void {
  if (redis.status !== 'wait') {
    return;
  }
  void openRedis(redis, onError);
}

/** 연결된 경우에만 QUIT을 보낸다. 거절되거나 연결이 없으면 소켓만 닫는다. */
export async function stopRedis(redis: {
  status: string;
  quit: () => Promise<unknown>;
  disconnect: () => void;
}): Promise<void> {
  if (redis.status === 'end') {
    return;
  }
  if (redis.status !== 'ready') {
    redis.disconnect();
    return;
  }
  try {
    await redis.quit();
  } catch {
    redis.disconnect();
  }
}

export interface RedisConnectionEvents {
  on(event: 'error' | 'ready', listener: () => void): void;
}

/** 끊긴 뒤의 반복 오류는 한 번만 알리고, 다시 붙으면 한 번 알린다. */
export function watchRedisConnection(
  redis: RedisConnectionEvents,
  log: (message: string) => void,
): { fail: () => void } {
  let down = false;
  const fail = (): void => {
    if (down) {
      return;
    }
    down = true;
    log('Redis 연결이 끊겼습니다. 재연결합니다');
  };
  redis.on('error', fail);
  redis.on('ready', () => {
    if (!down) {
      return;
    }
    down = false;
    log('Redis에 다시 연결했습니다');
  });
  return { fail };
}

async function openRedis(
  redis: { connect: () => Promise<unknown> },
  onError: (error: unknown) => void,
): Promise<void> {
  try {
    await redis.connect();
  } catch (error) {
    onError(error);
  }
}
