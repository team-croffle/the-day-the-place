<script setup lang="ts">
import type { PlanStop } from '@nest-vue/shared';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { loadKakaoMaps } from '@/lib/kakaoMap';
import type { KakaoMapInstance, KakaoMapsNamespace } from '@/types/kakao';

const props = defineProps<{ stops: PlanStop[] }>();

const { t } = useI18n();
const host = ref<HTMLElement | null>(null);
const failed = ref(false);
let maps: KakaoMapsNamespace | null = null;
let map: KakaoMapInstance | null = null;
let resizeObserver: ResizeObserver | null = null;

const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:2;pointer-events:none;';

function levelFor(span: number): number {
  if (span < 0.02) return 5;
  if (span < 0.08) return 7;
  if (span < 0.3) return 9;
  return 11;
}

function fit(): void {
  if (!map || !maps) return;
  const stops = props.stops;
  if (stops.length === 0) {
    map.setCenter(new maps.LatLng(37.5665, 126.978));
    map.setLevel(8);
    return;
  }
  const lat = stops.reduce((sum, stop) => sum + stop.lat, 0) / stops.length;
  const lng = stops.reduce((sum, stop) => sum + stop.lng, 0) / stops.length;
  const latSpan =
    Math.max(...stops.map((stop) => stop.lat)) - Math.min(...stops.map((stop) => stop.lat));
  const lngSpan =
    Math.max(...stops.map((stop) => stop.lng)) - Math.min(...stops.map((stop) => stop.lng));
  map.setCenter(new maps.LatLng(lat, lng));
  map.setLevel(levelFor(Math.max(latSpan, lngSpan)));
}

function paint(): void {
  if (!map || !maps || !host.value) return;
  const width = host.value.clientWidth;
  const height = host.value.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(width, 1) * ratio;
  canvas.height = Math.max(height, 1) * ratio;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const projection = map.getProjection();
  const points = props.stops.map((stop) => {
    const point = projection.containerPointFromCoords(new maps!.LatLng(stop.lat, stop.lng));
    return { x: point.x, y: point.y, site: stop.kind === 'site' };
  });
  if (points.length > 1) {
    ctx.beginPath();
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    for (const [index, point] of points.entries()) {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
  }
  for (const [index, point] of points.entries()) {
    ctx.beginPath();
    ctx.fillStyle = point.site ? '#a0713a' : '#1c1917';
    ctx.arc(point.x, point.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7f3eb';
    ctx.font = '600 12px Pretendard, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(index + 1), point.x, point.y + 0.5);
  }
}

function refresh(): void {
  fit();
  map?.relayout();
  paint();
}

onMounted(async () => {
  if (!host.value) return;
  try {
    maps = await loadKakaoMaps();
  } catch {
    failed.value = true;
    return;
  }
  const center = props.stops[0];
  map = new maps.Map(host.value, {
    center: new maps.LatLng(center?.lat ?? 37.5665, center?.lng ?? 126.978),
    level: 8,
  });
  map.getNode().append(canvas);
  maps.event.addListener(map, 'idle', paint);
  resizeObserver = new ResizeObserver(() => {
    map?.relayout();
    paint();
  });
  resizeObserver.observe(host.value);
  refresh();
});

watch(
  () =>
    props.stops.map((stop) => `${stop.source}:${stop.placeId}:${stop.lat}:${stop.lng}`).join('|'),
  () => refresh(),
);

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  if (map && maps) maps.event.removeListener(map, 'idle', paint);
  canvas.remove();
});
</script>

<template>
  <div class="relative h-full min-h-[28rem] w-full">
    <div ref="host" class="absolute inset-0" />
    <p
      v-if="failed"
      class="text-muted absolute right-4 bottom-4 rounded-md bg-white px-3 py-2 text-xs shadow-sm"
    >
      {{ t('plans.mapFailed') }}
    </p>
    <p
      v-else-if="stops.length === 0"
      class="text-muted absolute right-4 bottom-4 rounded-md bg-white px-3 py-2 text-xs shadow-sm"
    >
      {{ t('plans.routeEmpty') }}
    </p>
  </div>
</template>
