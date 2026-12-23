import { API_ROUTES, MAX_PLAN_TITLE, type PlaceSummary, type PlanDetail } from '@nest-vue/shared';

import { apiFetch } from '@/composables/useApi';

function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** 고른 장소를 첫 날의 첫 장소로 하는 비공개 하루 계획을 만들고 그 주소를 돌려준다. */
export async function startPlanAtPlace(place: PlaceSummary): Promise<string> {
  const date = today();
  const title = place.name.trim().slice(0, MAX_PLAN_TITLE) || '하루';
  const plan = await apiFetch<PlanDetail>(`/${API_ROUTES.PLANS}`, {
    method: 'POST',
    body: JSON.stringify({
      title,
      startsOn: date,
      endsOn: date,
      visibility: 'private',
      transport: 'car',
    }),
  });
  await apiFetch<PlanDetail>(`/${API_ROUTES.PLANS}/${plan.id}/stops`, {
    method: 'PUT',
    body: JSON.stringify({
      stops: [{ date, source: place.source, placeId: place.id }],
    }),
  });
  return plan.id;
}
