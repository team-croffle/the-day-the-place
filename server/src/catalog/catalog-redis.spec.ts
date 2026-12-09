import { requireRedisUrl, startRedis } from './catalog-redis';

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
