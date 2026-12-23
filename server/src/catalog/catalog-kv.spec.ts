import { requireCatalogKv } from './catalog-kv';

describe('requireCatalogKv', () => {
  it('계정, 네임스페이스, 토큰이 없으면 켜지 않는다', () => {
    expect(() => requireCatalogKv({})).toThrow('CLOUDFLARE_KV is required');
  });

  it('세 값이 있으면 그대로 쓴다', () => {
    expect(
      requireCatalogKv({
        accountId: ' acc ',
        namespaceId: ' 0123456789abcdef0123456789abcdef ',
        apiToken: 'token',
      }),
    ).toEqual({
      accountId: 'acc',
      namespaceId: '0123456789abcdef0123456789abcdef',
      apiToken: 'token',
    });
  });

  it('네임스페이스 제목은 받지 않는다', () => {
    expect(() =>
      requireCatalogKv({
        accountId: 'acc',
        namespaceId: 'dayplace-catalog',
        apiToken: 'token',
      }),
    ).toThrow('CLOUDFLARE_KV_NAMESPACE_ID must be 32 hex characters');
  });
});
