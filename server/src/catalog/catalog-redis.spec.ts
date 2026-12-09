import { requireRedisUrl, startRedis, stopRedis, watchRedisConnection } from './catalog-redis';

describe('requireRedisUrl', () => {
  it('refuses to boot when the url is missing', () => {
    expect(() => requireRedisUrl(undefined)).toThrow('REDIS_URL is required');
    expect(() => requireRedisUrl('   ')).toThrow('REDIS_URL is required');
  });

  it('returns a trimmed url', () => {
    expect(requireRedisUrl(' redis://localhost:6379 ')).toBe('redis://localhost:6379');
  });
});

describe('startRedis', () => {
  it('does not block startup when the first connection fails', async () => {
    const errors: unknown[] = [];
    let connected = false;
    startRedis(
      {
        status: 'wait',
        connect: () => {
          connected = true;
          return Promise.reject(new Error('down'));
        },
      },
      (error) => errors.push(error),
    );

    expect(connected).toBe(true);
    await Promise.resolve();
    expect(errors).toEqual([new Error('down')]);
  });

  it('leaves an already started client alone', () => {
    let called = false;
    startRedis(
      {
        status: 'ready',
        connect: () => {
          called = true;
          return Promise.resolve();
        },
      },
      () => undefined,
    );
    expect(called).toBe(false);
  });
});

describe('stopRedis', () => {
  it('disconnects without QUIT when the client is not ready', async () => {
    let quit = false;
    let disconnect = false;
    await stopRedis({
      status: 'reconnecting',
      quit: () => {
        quit = true;
        return Promise.resolve();
      },
      disconnect: () => {
        disconnect = true;
      },
    });
    expect(quit).toBe(false);
    expect(disconnect).toBe(true);
  });

  it('falls back to disconnect when QUIT is rejected', async () => {
    let disconnect = false;
    await stopRedis({
      status: 'ready',
      quit: () => Promise.reject(new Error('closed')),
      disconnect: () => {
        disconnect = true;
      },
    });
    expect(disconnect).toBe(true);
  });

  it('does nothing after the client has ended', async () => {
    let called = false;
    await stopRedis({
      status: 'end',
      quit: () => {
        called = true;
        return Promise.resolve();
      },
      disconnect: () => {
        called = true;
      },
    });
    expect(called).toBe(false);
  });
});

describe('watchRedisConnection', () => {
  it('logs the drop once and the return once', () => {
    const listeners = new Map<string, () => void>();
    const messages: string[] = [];
    const watch = watchRedisConnection(
      {
        on: (event, listener) => {
          listeners.set(event, listener);
        },
      },
      (message) => messages.push(message),
    );

    listeners.get('error')?.();
    listeners.get('error')?.();
    watch.fail();
    listeners.get('ready')?.();
    listeners.get('ready')?.();

    expect(messages).toEqual([
      'Redis 연결이 끊겼습니다. 재연결합니다',
      'Redis에 다시 연결했습니다',
    ]);
  });
});
