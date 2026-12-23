import { overallHealth } from './health-status';

it('카탈로그 읽기가 실패하면 전체 상태는 degraded다', () => {
  expect(overallHealth('ok', 'down')).toBe('degraded');
  expect(overallHealth('ok', 'ok')).toBe('ok');
  expect(overallHealth('down', 'ok')).toBe('degraded');
});
