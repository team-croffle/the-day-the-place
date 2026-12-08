/** 마지막 갱신이 끝난 뒤 다시 돌리는 간격. 화면 요청과 겹치지 않게 프로세스 안에서만 센다. */
export const CATALOG_REFRESH_MS = 23 * 60 * 60 * 1000;

/** 일회성 `catalog:warm` 프로세스는 이 값을 1로 두고, API의 주기 갱신을 켜지 않는다. */
export const CATALOG_REFRESH_DISABLED = 'CATALOG_REFRESH_DISABLED';

export function catalogRefreshEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[CATALOG_REFRESH_DISABLED] !== '1';
}

export interface WarmRun {
  pending: Promise<void> | null;
}

/** 이미 돌고 있으면 그 실행을 그대로 둔다. 실패해도 다음 주기가 다시 시작할 수 있게 끝낸다. */
export function kickWarm(state: WarmRun, run: () => Promise<unknown>): Promise<void> {
  if (state.pending) {
    return state.pending;
  }
  let pending!: Promise<void>;
  pending = (async () => {
    try {
      await run();
    } catch {
      // 기록은 호출한 쪽이 한다.
    } finally {
      if (state.pending === pending) {
        state.pending = null;
      }
    }
  })();
  state.pending = pending;
  return pending;
}
