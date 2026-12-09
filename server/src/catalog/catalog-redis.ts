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
