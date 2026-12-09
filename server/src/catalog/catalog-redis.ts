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
