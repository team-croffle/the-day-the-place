export interface CatalogKvConfig {
  accountId: string;
  namespaceId: string;
  apiToken: string;
}

export interface CatalogKeyValue {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
}

const API = 'https://api.cloudflare.com/client/v4';

/** 서버가 Cloudflare KV REST API로 카탈로그 값을 읽고 쓴다. */
export class CloudflareCatalogKv implements CatalogKeyValue {
  constructor(
    private readonly config: CatalogKvConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async get(key: string): Promise<string | null> {
    const response = await this.fetchImpl(this.url(key), {
      headers: { Authorization: `Bearer ${this.config.apiToken}` },
    });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`KV get failed: ${response.status}`);
    }
    return response.text();
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const target = new URL(this.url(key));
    if (ttlSeconds !== undefined) {
      target.searchParams.set('expiration_ttl', String(ttlSeconds));
    }
    const response = await this.fetchImpl(target, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${this.config.apiToken}`,
        'Content-Type': 'text/plain',
      },
      body: value,
    });
    if (!response.ok) {
      throw new Error(`KV set failed: ${response.status}`);
    }
  }

  private url(key: string): string {
    const account = encodeURIComponent(this.config.accountId);
    const namespace = encodeURIComponent(this.config.namespaceId);
    return `${API}/accounts/${account}/storage/kv/namespaces/${namespace}/values/${encodeURIComponent(key)}`;
  }
}

export function requireCatalogKv(config: {
  accountId?: string;
  namespaceId?: string;
  apiToken?: string;
}): CatalogKvConfig {
  const accountId = config.accountId?.trim() ?? '';
  const namespaceId = config.namespaceId?.trim() ?? '';
  const apiToken = config.apiToken?.trim() ?? '';
  if (!accountId || !namespaceId || !apiToken) {
    throw new Error('CLOUDFLARE_KV is required');
  }
  return { accountId, namespaceId, apiToken };
}
