<script setup lang="ts">
import {
  API_ROUTES,
  planVisitOnDate,
  type PlaceHours,
  type PlaceSummary,
  type PlanMapBox,
  type PlanStop,
} from '@nest-vue/shared';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { apiFetch } from '@/composables/useApi';
import { loadKakaoMaps } from '@/lib/kakaoMap';
import type {
  KakaoLatLng,
  KakaoMapInstance,
  KakaoMapsNamespace,
  KakaoMouseEvent,
} from '@/types/kakao';

const props = defineProps<{
  stops: PlanStop[];
  candidates: PlaceSummary[];
  focus: { lat: number; lng: number };
  pickable: boolean;
  /** 이 날의 휴무를 판별할 계획 날짜. YYYY-MM-DD. */
  onDate: string;
}>();

const emit = defineEmits<{
  view: [box: PlanMapBox];
  select: [place: { source: string; id: string }];
  failed: [];
}>();

const { t } = useI18n();
const host = ref<HTMLElement | null>(null);
const failed = ref(false);
const hover = ref<{
  name: string;
  kind: string;
  image?: string;
  x: number;
  y: number;
  source: string;
  id: string;
} | null>(null);
let hoverKey: string | null = null;
const hoursText = ref<string | null>(null);
const hoursStored = ref(true);
const hoursStatus = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle');
const hoursByPlace = new Map<string, PlaceHours>();
let hoursTicket = 0;
const visit = computed(() => planVisitOnDate(hoursText.value, props.onDate));
let maps: KakaoMapsNamespace | null = null;
let map: KakaoMapInstance | null = null;
let resizeObserver: ResizeObserver | null = null;
let moved = false;
let suppressMoveUntil = 0;

function suppressMove(): void {
  suppressMoveUntil = performance.now() + 80;
}

function noteUserMove(): void {
  if (performance.now() < suppressMoveUntil) return;
  moved = true;
}

const NEIGHBORHOOD_LEVEL = 8;
const HIT_PX = 16;
/** 카카오 타일 줌 애니메이션 길이. 기본 지도와 같다. */
const ZOOM_ANIM_MS = 300;
const TILE_PX = 256;

const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:2;pointer-events:none;';

interface CandidatePin {
  x: number;
  y: number;
  place: PlaceSummary;
}

interface NamedPin {
  key: string;
  name: string;
  kind: string;
  image?: string;
  x: number;
  y: number;
  source: string;
  id: string;
  pick: PlaceSummary | null;
}

let candidatePins: CandidatePin[] = [];
let namedPins: NamedPin[] = [];
let raf = 0;
let zoomRaf = 0;

/** 줌 중에는 투영이 이미 최종값이라, 최종 좌표를 기준점 기준으로 되돌려 그린다. */
type ZoomAnim = {
  startedAt: number;
  level: number;
  ref: KakaoLatLng;
  anchor: { x: number; y: number } | null;
  scale0: number;
  scale: number;
  widths: number[];
};

let zoomAnim: ZoomAnim | null = null;

function schedulePaint(): void {
  if (raf || zoomRaf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    paint();
  });
}

function screenPoint(lat: number, lng: number): { x: number; y: number } {
  const point = map!.getProjection().containerPointFromCoords(new maps!.LatLng(lat, lng));
  const anim = zoomAnim;
  if (!anim?.anchor) return { x: point.x, y: point.y };
  return {
    x: anim.anchor.x + (point.x - anim.anchor.x) * anim.scale,
    y: anim.anchor.y + (point.y - anim.anchor.y) * anim.scale,
  };
}

function levelFor(span: number): number {
  if (span < 0.02) return 5;
  if (span < 0.08) return 7;
  if (span < 0.3) return 9;
  return 11;
}

function fit(): void {
  if (!map || !maps) return;
  suppressMove();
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
  candidatePins = props.pickable
    ? props.candidates.map((place) => ({ ...screenPoint(place.lat, place.lng), place }))
    : [];
  const points = props.stops.map((stop, index) => {
    const point = screenPoint(stop.lat, stop.lng);
    return {
      ...point,
      site: stop.kind === 'site',
      key: `stop:${stop.source}:${stop.placeId}`,
      name: stop.name,
      kind: stop.kind,
      image: stop.image,
      source: stop.source,
      id: stop.placeId,
      order: index + 1,
    };
  });
  namedPins = [
    ...points.map((point) => ({
      key: point.key,
      name: `${point.order}. ${point.name}`,
      kind: t(point.kind === 'site' ? 'map.kindSite' : 'map.kindMuseum'),
      ...(point.image ? { image: point.image } : {}),
      x: point.x,
      y: point.y,
      source: point.source,
      id: point.id,
      pick: null,
    })),
    ...candidatePins.map((pin) => ({
      key: `place:${pin.place.source}:${pin.place.id}`,
      name: pin.place.name,
      kind: t(pin.place.kind === 'site' ? 'map.kindSite' : 'map.kindMuseum'),
      ...(pin.place.image || pin.place.thumbnail
        ? { image: pin.place.image || pin.place.thumbnail }
        : {}),
      x: pin.x,
      y: pin.y,
      source: pin.place.source,
      id: pin.place.id,
      pick: pin.place,
    })),
  ];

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
  syncHover();
}

function nearestPin(x: number, y: number): NamedPin | null {
  let best: NamedPin | null = null;
  let bestDistance = HIT_PX;
  let bestStop: NamedPin | null = null;
  let bestStopDistance = HIT_PX;
  for (const pin of namedPins) {
    const distance = Math.hypot(pin.x - x, pin.y - y);
    if (distance > bestDistance && distance > bestStopDistance) continue;
    if (!pin.pick && distance <= bestStopDistance) {
      bestStop = pin;
      bestStopDistance = distance;
    }
    if (distance <= bestDistance) {
      best = pin;
      bestDistance = distance;
    }
  }
  return bestStop ?? best;
}

function syncHover(): void {
  const pin = hoverKey ? namedPins.find((item) => item.key === hoverKey) : undefined;
  if (!pin) {
    if (hover.value) hover.value = null;
    return;
  }
  const prev = hover.value;
  if (
    prev &&
    prev.name === pin.name &&
    prev.kind === pin.kind &&
    prev.image === pin.image &&
    prev.source === pin.source &&
    prev.id === pin.id &&
    prev.x === pin.x &&
    prev.y === pin.y
  ) {
    return;
  }
  hover.value = {
    name: pin.name,
    kind: pin.kind,
    ...(pin.image ? { image: pin.image } : {}),
    x: pin.x,
    y: pin.y,
    source: pin.source,
    id: pin.id,
  };
}

async function loadHours(key: string): Promise<void> {
  const ticket = ++hoursTicket;
  if (!key || !hover.value) {
    hoursText.value = null;
    hoursStored.value = true;
    hoursStatus.value = 'idle';
    return;
  }
  const cached = hoursByPlace.get(key);
  if (cached !== undefined) {
    hoursText.value = cached.hours?.trim() || null;
    hoursStored.value = cached.stored;
    hoursStatus.value = 'ready';
    return;
  }
  const { source, id } = hover.value;
  hoursText.value = null;
  hoursStored.value = true;
  hoursStatus.value = 'loading';
  try {
    const stored = await apiFetch<PlaceHours>(`/${API_ROUTES.PLACES}/${source}/${id}/hours`);
    if (ticket !== hoursTicket) return;
    hoursByPlace.set(key, stored);
    hoursText.value = stored.hours?.trim() || null;
    hoursStored.value = stored.stored;
    hoursStatus.value = 'ready';
  } catch {
    if (ticket !== hoursTicket) return;
    hoursText.value = null;
    hoursStored.value = true;
    hoursStatus.value = 'failed';
  }
}

watch(
  () => (hover.value ? `${hover.value.source}:${hover.value.id}` : ''),
  (key) => {
    void loadHours(key);
  },
);

function onClick(event?: KakaoMouseEvent): void {
  if (!event || !map) return;
  const point = map.getProjection().containerPointFromCoords(event.latLng);
  const pin = nearestPin(point.x, point.y);
  if (pin) emit('select', { source: pin.source, id: pin.id });
}

function onMouseMove(event?: KakaoMouseEvent): void {
  if (!map) return;
  if (!event) {
    hoverKey = null;
    map.getNode().style.cursor = '';
    syncHover();
    return;
  }
  const point = map.getProjection().containerPointFromCoords(event.latLng);
  const pin = nearestPin(point.x, point.y);
  hoverKey = pin?.key ?? null;
  map.getNode().style.cursor = pin ? 'pointer' : '';
  syncHover();
}

function onMouseOut(): void {
  hoverKey = null;
  if (map) map.getNode().style.cursor = '';
  syncHover();
}

function onDragStart(): void {
  noteUserMove();
  onMouseOut();
}

function resolveZoomAnchor(anim: ZoomAnim): boolean {
  if (!map) return false;
  const level = map.getLevel();
  if (level === anim.level) return false;
  const ratio = 2 ** (anim.level - level);
  const movedPoint = map.getProjection().containerPointFromCoords(anim.ref);
  anim.anchor = { x: movedPoint.x / (1 - ratio), y: movedPoint.y / (1 - ratio) };
  anim.scale0 = 1 / ratio;
  anim.scale = anim.scale0;
  return true;
}

function tileWidths(): number[] {
  const holder = map?.getNode().firstElementChild?.firstElementChild;
  if (!holder) return [];
  return [...holder.children].map((layer) => {
    const tile = layer.firstElementChild;
    return tile instanceof HTMLImageElement ? tile.getBoundingClientRect().width : 0;
  });
}

function measuredScale(anim: ZoomAnim, widths: number[]): number | null {
  const target = TILE_PX / anim.scale0;
  const zoomingOut = anim.scale0 > 1;
  for (const [index, width] of widths.entries()) {
    if (width < 1 || width === anim.widths[index]) continue;
    const scale = width / target;
    const movedScale = zoomingOut ? scale <= anim.scale + 0.01 : scale >= anim.scale - 0.01;
    const inRange = zoomingOut ? scale >= 1 : scale <= 1;
    if (movedScale && inRange) return scale;
  }
  return null;
}

function endZoom(): void {
  if (zoomRaf) {
    cancelAnimationFrame(zoomRaf);
    zoomRaf = 0;
  }
  zoomAnim = null;
  paint();
  emitView();
}

function zoomFrame(): void {
  zoomRaf = 0;
  const anim = zoomAnim;
  if (!anim || !map) return;
  const elapsed = performance.now() - anim.startedAt;
  if (!anim.anchor && !resolveZoomAnchor(anim)) {
    if (elapsed < ZOOM_ANIM_MS) {
      zoomRaf = requestAnimationFrame(zoomFrame);
      return;
    }
    endZoom();
    return;
  }
  const widths = tileWidths();
  const measured = measuredScale(anim, widths);
  anim.widths = widths;
  const rest = Math.max(0, 1 - elapsed / ZOOM_ANIM_MS);
  anim.scale = measured ?? 1 + (anim.scale0 - 1) * rest * rest;
  paint();
  if (rest > 0) {
    zoomRaf = requestAnimationFrame(zoomFrame);
    return;
  }
  endZoom();
}

function onZoomStart(): void {
  noteUserMove();
  if (!map || !maps) return;
  zoomAnim = {
    startedAt: performance.now(),
    level: map.getLevel(),
    ref: map.getProjection().coordsFromContainerPoint(new maps.Point(0, 0)),
    anchor: null,
    scale0: 1,
    scale: 1,
    widths: [],
  };
  if (zoomRaf) cancelAnimationFrame(zoomRaf);
  zoomRaf = requestAnimationFrame(zoomFrame);
}

function onIdle(): void {
  if (zoomAnim) return;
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
  maps.event.addListener(map, 'center_changed', schedulePaint);
  maps.event.addListener(map, 'idle', onIdle);
  maps.event.addListener(map, 'click', onClick);
  maps.event.addListener(map, 'mousemove', onMouseMove);
  maps.event.addListener(map, 'mouseout', onMouseOut);
  maps.event.addListener(map, 'dragstart', onDragStart);
  maps.event.addListener(map, 'zoom_start', onZoomStart);
  maps.event.addListener(map, 'zoom_changed', endZoom);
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
    suppressMove();
    map.setCenter(new maps.LatLng(props.focus.lat, props.focus.lng));
    map.setLevel(NEIGHBORHOOD_LEVEL);
    paint();
    emitView();
  },
);

onBeforeUnmount(() => {
  if (raf) cancelAnimationFrame(raf);
  if (zoomRaf) cancelAnimationFrame(zoomRaf);
  resizeObserver?.disconnect();
  if (map && maps) {
    maps.event.removeListener(map, 'center_changed', schedulePaint);
    maps.event.removeListener(map, 'idle', onIdle);
    maps.event.removeListener(map, 'click', onClick);
    maps.event.removeListener(map, 'mousemove', onMouseMove);
    maps.event.removeListener(map, 'mouseout', onMouseOut);
    maps.event.removeListener(map, 'dragstart', onDragStart);
    maps.event.removeListener(map, 'zoom_start', onZoomStart);
    maps.event.removeListener(map, 'zoom_changed', endZoom);
  }
  canvas.remove();
});
</script>

<template>
  <div class="relative h-full min-h-0 w-full">
    <div ref="host" class="absolute inset-0" />
    <div
      v-if="hover"
      class="border-line bg-paper pointer-events-none absolute z-10 w-64 -translate-x-1/2 overflow-hidden rounded-md border shadow-sm"
      :class="hover.y < 280 ? 'translate-y-3' : '-translate-y-full'"
      :style="{ left: `${hover.x}px`, top: `${hover.y < 280 ? hover.y + 14 : hover.y - 16}px` }"
    >
      <img v-if="hover.image" :src="hover.image" alt="" class="h-40 w-full object-cover" />
      <div class="px-3 py-2">
        <p class="text-ink text-xs font-medium">{{ hover.kind }}</p>
        <p class="text-ink line-clamp-2 text-sm font-semibold">{{ hover.name }}</p>
        <p v-if="hoursStatus === 'loading'" class="text-muted mt-1 text-xs">
          {{ t('plans.hoursLoading') }}
        </p>
        <p v-else-if="hoursStatus === 'failed'" class="text-muted mt-1 text-xs">
          {{ t('plans.hoursFailed') }}
        </p>
        <template v-else-if="hoursStatus === 'ready'">
          <p v-if="visit.closed === true" class="text-ink mt-1 text-sm font-semibold">
            {{ t('plans.closedDay') }}
          </p>
          <p v-else-if="visit.closed === false" class="text-ink mt-1 text-sm font-semibold">
            {{ t('plans.openDay') }}
          </p>
          <p v-if="visit.text" class="text-ink mt-1 text-xs leading-snug whitespace-pre-line">
            {{ visit.text }}
          </p>
          <p v-else class="text-muted mt-1 text-xs">
            {{ hoursStored ? t('plans.hoursMissing') : t('plans.hoursUnread') }}
          </p>
        </template>
      </div>
    </div>
    <div
      class="border-line pointer-events-none absolute bottom-4 left-4 z-10 flex items-center gap-3 rounded-md border bg-white/95 px-3 py-2 text-xs shadow-sm"
    >
      <span class="text-ink inline-flex items-center gap-1.5">
        <span class="bg-ink h-2.5 w-2.5 rounded-full"></span>
        {{ t('map.kindMuseum') }}
      </span>
      <span class="text-ink inline-flex items-center gap-1.5">
        <span class="bg-site h-2.5 w-2.5 rounded-full"></span>
        {{ t('map.kindSite') }}
      </span>
      <span class="text-ink inline-flex items-center gap-1.5">
        <span class="border-ink w-4 border-t border-dashed"></span>
        {{ t('plans.legendCourse') }}
      </span>
    </div>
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
