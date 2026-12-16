<script setup lang="ts">
import type { PlaceSummary, PlanMapBox, PlanStop } from '@nest-vue/shared';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { loadKakaoMaps } from '@/lib/kakaoMap';
import type { KakaoMapInstance, KakaoMapsNamespace, KakaoMouseEvent } from '@/types/kakao';

const props = defineProps<{
  stops: PlanStop[];
  candidates: PlaceSummary[];
  focus: { lat: number; lng: number };
  pickable: boolean;
}>();

const emit = defineEmits<{
  view: [box: PlanMapBox];
  pick: [place: PlaceSummary];
  failed: [];
}>();

const { t } = useI18n();
const host = ref<HTMLElement | null>(null);
const failed = ref(false);
let maps: KakaoMapsNamespace | null = null;
let map: KakaoMapInstance | null = null;
let resizeObserver: ResizeObserver | null = null;
let moved = false;

const NEIGHBORHOOD_LEVEL = 7;
const HIT_PX = 16;

const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:2;pointer-events:none;';

interface CandidatePin {
  x: number;
  y: number;
  place: PlaceSummary;
}

let candidatePins: CandidatePin[] = [];
let stopPins: { x: number; y: number }[] = [];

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
    map.setCenter(new maps.LatLng(props.focus.lat, props.focus.lng));
    map.setLevel(NEIGHBORHOOD_LEVEL);
    return;
  }
  const lat = stops.reduce((sum, stop) => sum + stop.lat, 0) / stops.length;
  const lng = stops.reduce((sum, stop) => sum + stop.lng, 0) / stops.length;
  const latSpan =
    Math.max(...stops.map((stop) => stop.lat)) - Math.min(...stops.map((stop) => stop.lat));
  const lngSpan =
    Math.max(...stops.map((stop) => stop.lng)) - Math.min(...stops.map((stop) => stop.lng));
  map.setCenter(new maps.LatLng(lat, lng));
  map.setLevel(Math.max(levelFor(Math.max(latSpan, lngSpan)), NEIGHBORHOOD_LEVEL));
}

function emitView(): void {
  if (!props.pickable || !map) return;
  const bounds = map.getBounds();
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();
  emit('view', {
    swLat: sw.getLat(),
    swLng: sw.getLng(),
    neLat: ne.getLat(),
    neLng: ne.getLng(),
  });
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
  candidatePins = props.pickable
    ? props.candidates.map((place) => {
        const point = projection.containerPointFromCoords(new maps!.LatLng(place.lat, place.lng));
        return { x: point.x, y: point.y, place };
      })
    : [];
  const points = props.stops.map((stop) => {
    const point = projection.containerPointFromCoords(new maps!.LatLng(stop.lat, stop.lng));
    return { x: point.x, y: point.y, site: stop.kind === 'site' };
  });
  stopPins = points.map((point) => ({ x: point.x, y: point.y }));

  for (const pin of candidatePins) {
    ctx.beginPath();
    ctx.fillStyle = '#f7f3eb';
    ctx.strokeStyle = pin.place.kind === 'site' ? '#a0713a' : '#1c1917';
    ctx.lineWidth = 2;
    ctx.arc(pin.x, pin.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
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
    ctx.setLineDash([]);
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

function nearestCandidate(x: number, y: number): PlaceSummary | null {
  let best: PlaceSummary | null = null;
  let bestDistance = HIT_PX;
  for (const pin of candidatePins) {
    const distance = Math.hypot(pin.x - x, pin.y - y);
    if (distance <= bestDistance) {
      best = pin.place;
      bestDistance = distance;
    }
  }
  return best;
}

function onClick(event?: KakaoMouseEvent): void {
  if (!props.pickable || !event || !map) return;
  const point = map.getProjection().containerPointFromCoords(event.latLng);
  for (const pin of stopPins) {
    if (Math.hypot(pin.x - point.x, pin.y - point.y) <= HIT_PX) return;
  }
  const place = nearestCandidate(point.x, point.y);
  if (place) emit('pick', place);
}

function onMouseMove(event?: KakaoMouseEvent): void {
  if (!map) return;
  if (!props.pickable || !event) {
    map.getNode().style.cursor = '';
    return;
  }
  const point = map.getProjection().containerPointFromCoords(event.latLng);
  map.getNode().style.cursor = nearestCandidate(point.x, point.y) ? 'pointer' : '';
}

function onDragStart(): void {
  moved = true;
}

function onZoomStart(): void {
  moved = true;
}

function onIdle(): void {
  paint();
  emitView();
}

function refresh(): void {
  fit();
  map?.relayout();
  paint();
  emitView();
}

onMounted(async () => {
  if (!host.value) return;
  try {
    maps = await loadKakaoMaps();
  } catch {
    failed.value = true;
    emit('failed');
    return;
  }
  const center = props.stops[0] ?? props.focus;
  map = new maps.Map(host.value, {
    center: new maps.LatLng(center.lat, center.lng),
    level: NEIGHBORHOOD_LEVEL,
  });
  map.getNode().append(canvas);
  maps.event.addListener(map, 'idle', onIdle);
  maps.event.addListener(map, 'click', onClick);
  maps.event.addListener(map, 'mousemove', onMouseMove);
  maps.event.addListener(map, 'dragstart', onDragStart);
  maps.event.addListener(map, 'zoom_start', onZoomStart);
  resizeObserver = new ResizeObserver(() => {
    map?.relayout();
    paint();
    emitView();
  });
  resizeObserver.observe(host.value);
  refresh();
});

watch(
  () =>
    props.stops.map((stop) => `${stop.source}:${stop.placeId}:${stop.lat}:${stop.lng}`).join('|'),
  () => refresh(),
);

watch(
  () => props.candidates.map((place) => place.globalId).join('|'),
  () => paint(),
);

watch(
  () => `${props.focus.lat},${props.focus.lng}`,
  () => {
    if (moved || props.stops.length > 0 || !map || !maps) return;
    map.setCenter(new maps.LatLng(props.focus.lat, props.focus.lng));
    map.setLevel(NEIGHBORHOOD_LEVEL);
    paint();
    emitView();
  },
);

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  if (map && maps) {
    maps.event.removeListener(map, 'idle', onIdle);
    maps.event.removeListener(map, 'click', onClick);
    maps.event.removeListener(map, 'mousemove', onMouseMove);
    maps.event.removeListener(map, 'dragstart', onDragStart);
    maps.event.removeListener(map, 'zoom_start', onZoomStart);
  }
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
      class="text-muted pointer-events-none absolute right-4 bottom-4 rounded-md bg-white px-3 py-2 text-xs shadow-sm"
    >
      {{ pickable ? t('plans.routePick') : t('plans.routeEmpty') }}
    </p>
  </div>
</template>
