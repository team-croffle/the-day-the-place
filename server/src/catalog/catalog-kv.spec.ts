import { requireCatalogKv } from './catalog-kv';

describe('requireCatalogKv', () => {
  it('계정, 네임스페이스, 토큰이 없으면 켜지 않는다', () => {
    expect(() => requireCatalogKv({})).toThrow('CLOUDFLARE_KV is required');
  });

  it('세 값이 있으면 그대로 쓴다', () => {
    expect(
      requireCatalogKv({
        accountId: ' acc ',
        namespaceId: 'ns',
        apiToken: 'token',
      }),
    ).toEqual({ accountId: 'acc', namespaceId: 'ns', apiToken: 'token' });
  });
});
