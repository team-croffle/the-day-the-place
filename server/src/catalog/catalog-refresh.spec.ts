import {
  CATALOG_REFRESH_DISABLED,
  catalogRefreshEnabled,
  kickWarm,
  type WarmRun,
} from './catalog-refresh';

describe('catalogRefreshEnabled', () => {
  it('stays on unless the one-shot warm command turns it off', () => {
    expect(catalogRefreshEnabled({})).toBe(true);
    expect(catalogRefreshEnabled({ [CATALOG_REFRESH_DISABLED]: '1' })).toBe(false);
  });
});

describe('kickWarm', () => {
  it('does not start a second run while the first is still going', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = 0;
    const state: WarmRun = { pending: null };

    const first = kickWarm(state, async () => {
      started += 1;
      await gate;
    });
    const second = kickWarm(state, async () => {
      started += 1;
    });

    expect(second).toBe(first);
    expect(started).toBe(1);
    release();
    await first;
    expect(state.pending).toBeNull();
  });

  it('starts again after the previous run settles', async () => {
    let started = 0;
    const state: WarmRun = { pending: null };
    await kickWarm(state, async () => {
      started += 1;
    });
    await kickWarm(state, async () => {
      started += 1;
    });
    expect(started).toBe(2);
  });
});
