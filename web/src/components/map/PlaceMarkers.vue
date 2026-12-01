<script setup lang="ts">
import type { PlaceKind, PlaceSummary } from '@nest-vue/shared';
import { onBeforeUnmount, toRaw, watch } from 'vue';

import { isKakaoMapsReady } from '@/lib/kakaoMap';
import type { KakaoLatLng, KakaoMapInstance, KakaoMapsNamespace } from '@/types/kakao';

const PIN_W = 24;
const PIN_H = 32;
/** 유적지 값은 `main.css`의 `--color-site`와 같다. */
const COLORS: Record<PlaceKind, string> = {
  museum: '#1c1917',
  site: '#a0713a',
};

const MAP_EVENTS = ['center_changed', 'idle'] as const;

/** 카카오 타일 줌 애니메이션 길이. 그 사이 배율은 (1-u)^2 로 1에 수렴한다. */
const ZOOM_ANIM_MS = 300;
/** 카카오 기본 타일 크기. 줌 중에는 이 이미지를 늘렸다 줄여서 화면을 키운다. */
const TILE_PX = 256;

const props = defineProps<{
  map: KakaoMapInstance | null;
  places: PlaceSummary[];
  hidden?: boolean;
  here?: { lat: number; lng: number } | null;
}>();

type Pin = { latlng: KakaoLatLng; kind: PlaceKind; place: PlaceSummary };
type ScreenPin = { x: number; y: number; kind: PlaceKind; place: PlaceSummary };

/** 줌 중에는 지도 투영이 이미 최종값이라, 최종 좌표를 기준점 기준으로 되돌려 그린다. */
type ZoomAnim = {
  startedAt: number;
  level: number;
  ref: KakaoLatLng;
  anchor: { x: number; y: number } | null;
  scale0: number;
  scale: number;
  pins: ScreenPin[] | null;
  widths: number[];
};

const emit = defineEmits<{
  select: [place: PlaceSummary];
  clear: [];
}>();

const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:2;pointer-events:none;';

const PIN_PATH = new Path2D(
  'M12 0C5.4 0 0 5.2 0 11.6 0 20.4 12 32 12 32s12-11.6 12-20.4C24 5.2 18.6 0 12 0z',
);

let pins: Pin[] = [];
let mapsRef: KakaoMapsNamespace | null = null;
let mapRef: KakaoMapInstance | null = null;
let raf = 0;
let zoomRaf = 0;
let zoomAnim: ZoomAnim | null = null;
let resizeObserver: ResizeObserver | null = null;

function schedulePaint(): void {
  if (raf || zoomRaf) {
    return;
  }
  raf = requestAnimationFrame(() => {
    raf = 0;
    paint();
  });
}

function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.save();
  ctx.translate(x - PIN_W / 2, y - PIN_H);
  ctx.fillStyle = color;
  // CanvasRenderingContext2D.fill(Path2D). oxlint는 Array#fill 로 본다.
  // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type
  ctx.fill(PIN_PATH);
  ctx.fillStyle = '#faf7f2';
  ctx.beginPath();
  ctx.arc(PIN_W / 2, 12, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHere(
  ctx: CanvasRenderingContext2D,
  map: KakaoMapInstance,
  anchor: { x: number; y: number } | null,
  scale: number,
  width: number,
  height: number,
): void {
  const here = props.here;
  const maps = mapsRef;
  if (!here || !maps) {
    return;
  }
  const point = map.getProjection().containerPointFromCoords(new maps.LatLng(here.lat, here.lng));
  const x = anchor ? anchor.x + (point.x - anchor.x) * scale : point.x;
  const y = anchor ? anchor.y + (point.y - anchor.y) * scale : point.y;
  if (x < -16 || y < -16 || x > width + 16 || y > height + 16) {
    return;
  }
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#faf7f2';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1c1917';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#b08950';
  ctx.fill();
}

function screenPins(map: KakaoMapInstance): ScreenPin[] {
  const bounds = map.getBounds();
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();
  const latPad = (ne.getLat() - sw.getLat()) * 0.08;
  const lngPad = (ne.getLng() - sw.getLng()) * 0.08;
  const minLat = sw.getLat() - latPad;
  const maxLat = ne.getLat() + latPad;
  const minLng = sw.getLng() - lngPad;
  const maxLng = ne.getLng() + lngPad;
  const projection = map.getProjection();
  const drawn: ScreenPin[] = [];
  for (const pin of pins) {
    const { lat, lng } = pin.place;
    if (lat < minLat || lat > maxLat || lng < minLng || lng > maxLng) {
      continue;
    }
    const point = projection.containerPointFromCoords(pin.latlng);
    drawn.push({ x: point.x, y: point.y, kind: pin.kind, place: pin.place });
  }
  return drawn;
}

function paint(): void {
  const map = mapRef;
  if (!map) {
    return;
  }

  const node = map.getNode();
  const width = node.clientWidth;
  const height = node.clientHeight;
  if (width < 1 || height < 1) {
    return;
  }

  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const dpr = window.devicePixelRatio || 1;
  const pixelW = Math.max(1, Math.round(width * dpr));
  const pixelH = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const anim = zoomAnim;
  const anchor = anim?.anchor;
  const scale = anim?.scale ?? 1;
  if (!props.hidden && pins.length > 0) {
    const drawn = anim?.pins && anchor ? anim.pins : screenPins(map);
    const padX = PIN_W;
    const padY = PIN_H;
    for (const pin of drawn) {
      const x = anchor ? anchor.x + (pin.x - anchor.x) * scale : pin.x;
      const y = anchor ? anchor.y + (pin.y - anchor.y) * scale : pin.y;
      if (x < -padX || y < -padY || x > width + padX || y > height + padY) {
        continue;
      }
      drawPin(ctx, x, y, COLORS[pin.kind]);
    }
  }
  drawHere(ctx, map, anchor ?? null, scale, width, height);
}

/**
 * 줌 시작 화면과 최종 화면은 한 지점을 축으로 하는 확대·축소 관계다.
 * 배율은 레벨 차이에서 정확히 나오고, 축은 시작 때 화면 왼쪽 위였던 좌표가
 * 어디로 갔는지만 보면 풀린다.
 */
function resolveZoomAnchor(anim: ZoomAnim, map: KakaoMapInstance): boolean {
  const level = map.getLevel();
  if (level === anim.level) {
    return false;
  }
  const ratio = 2 ** (anim.level - level);
  const moved = map.getProjection().containerPointFromCoords(anim.ref);
  anim.anchor = { x: moved.x / (1 - ratio), y: moved.y / (1 - ratio) };
  anim.scale0 = 1 / ratio;
  anim.scale = anim.scale0;
  anim.pins = screenPins(map);
  return true;
}

function tileWidths(map: KakaoMapInstance): number[] {
  const holder = map.getNode().firstElementChild?.firstElementChild;
  if (!holder) {
    return [];
  }
  return [...holder.children].map((layer) => {
    const tile = layer.firstElementChild;
    return tile instanceof HTMLImageElement ? tile.getBoundingClientRect().width : 0;
  });
}

/**
 * 타일 너비가 지금 화면 배율이다. 이번 프레임에 크기가 바뀐 층만 보고,
 * 1 쪽으로 가는 값만 받는다. 못 읽으면 곡선으로 대신 그린다.
 */
function measuredScale(anim: ZoomAnim, widths: number[]): number | null {
  const target = TILE_PX / anim.scale0;
  const zoomingOut = anim.scale0 > 1;
  for (const [index, width] of widths.entries()) {
    if (width < 1 || width === anim.widths[index]) {
      continue;
    }
    const scale = width / target;
    const moved = zoomingOut ? scale <= anim.scale + 0.01 : scale >= anim.scale - 0.01;
    const inRange = zoomingOut ? scale >= 1 : scale <= 1;
    if (moved && inRange) {
      return scale;
    }
  }
  return null;
}

function zoomFrame(): void {
  zoomRaf = 0;
  const anim = zoomAnim;
  const map = mapRef;
  if (!anim || !map) {
    return;
  }

  const elapsed = performance.now() - anim.startedAt;
  if (!anim.anchor && !resolveZoomAnchor(anim, map)) {
    // 아직 투영이 새 레벨로 안 바뀌었다. 애니메이션 시간을 넘기면 그냥 최종 위치로 둔다.
    if (elapsed < ZOOM_ANIM_MS) {
      zoomRaf = requestAnimationFrame(zoomFrame);
      return;
    }
    endZoom();
    return;
  }

  const widths = tileWidths(map);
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
  const map = mapRef;
  const maps = mapsRef;
  if (!map || !maps) {
    return;
  }
  // 이 시점의 투영은 아직 이전 레벨이다. 화면 왼쪽 위 좌표와 레벨을 기억해 둔다.
  zoomAnim = {
    startedAt: performance.now(),
    level: map.getLevel(),
    ref: map.getProjection().coordsFromContainerPoint(new maps.Point(0, 0)),
    anchor: null,
    scale0: 1,
    scale: 1,
    pins: null,
    widths: [],
  };
  if (zoomRaf) {
    cancelAnimationFrame(zoomRaf);
  }
  zoomRaf = requestAnimationFrame(zoomFrame);
}

function endZoom(): void {
  if (zoomRaf) {
    cancelAnimationFrame(zoomRaf);
    zoomRaf = 0;
  }
  zoomAnim = null;
  paint();
}

function pinAt(x: number, y: number, map: KakaoMapInstance): PlaceSummary | null {
  const drawn = screenPins(map);
  const pad = 4;
  for (let i = drawn.length - 1; i >= 0; i -= 1) {
    const pin = drawn[i];
    if (!pin) {
      continue;
    }
    const hitX = x >= pin.x - PIN_W / 2 - pad && x <= pin.x + PIN_W / 2 + pad;
    const hitY = y >= pin.y - PIN_H - pad && y <= pin.y + pad;
    if (hitX && hitY) {
      return pin.place;
    }
  }
  return null;
}

function onMapClick(event?: { latLng: KakaoLatLng }): void {
  const map = mapRef;
  if (!map || !event?.latLng || props.hidden) {
    return;
  }
  const point = map.getProjection().containerPointFromCoords(event.latLng);
  const hit = pinAt(point.x, point.y, map);
  if (hit) {
    emit('select', hit);
    return;
  }
  emit('clear');
}

function unbindMap(): void {
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (mapRef && mapsRef) {
    for (const type of MAP_EVENTS) {
      mapsRef.event.removeListener(mapRef, type, schedulePaint);
    }
    mapsRef.event.removeListener(mapRef, 'zoom_start', onZoomStart);
    mapsRef.event.removeListener(mapRef, 'zoom_changed', endZoom);
    mapsRef.event.removeListener(mapRef, 'click', onMapClick);
  }
  canvas.remove();
  mapsRef = null;
  mapRef = null;
}

function bindMap(map: KakaoMapInstance | null): void {
  unbindMap();

  const maps = window.kakao?.maps;
  mapsRef = isKakaoMapsReady(maps) ? maps : null;
  mapRef = map ? toRaw(map) : null;
  if (!mapRef || !mapsRef) {
    return;
  }

  mapRef.getNode().appendChild(canvas);
  for (const type of MAP_EVENTS) {
    mapsRef.event.addListener(mapRef, type, schedulePaint);
  }
  mapsRef.event.addListener(mapRef, 'zoom_start', onZoomStart);
  mapsRef.event.addListener(mapRef, 'zoom_changed', endZoom);
  mapsRef.event.addListener(mapRef, 'click', onMapClick);
  resizeObserver = new ResizeObserver(() => schedulePaint());
  resizeObserver.observe(mapRef.getNode());
  // 목록이 카카오 SDK보다 먼저 오면 rebuildPins가 빈 배열로 끝난다. 지도가 붙은 뒤 다시 만든다.
  rebuildPins();
}

function rebuildPins(): void {
  const maps = mapsRef;
  if (!maps) {
    pins = [];
    schedulePaint();
    return;
  }
  pins = props.places.map((place) => ({
    latlng: new maps.LatLng(place.lat, place.lng),
    kind: place.kind,
    place,
  }));
  if (zoomAnim) {
    zoomAnim.pins = mapRef ? screenPins(mapRef) : null;
  }
  schedulePaint();
}

watch(
  () => props.map,
  (map) => bindMap(map),
  { immediate: true },
);

watch(
  () => props.places,
  () => rebuildPins(),
  { immediate: true },
);

watch(
  () => props.hidden,
  () => schedulePaint(),
);

watch(
  () => (props.here ? `${props.here.lat},${props.here.lng}` : ''),
  () => schedulePaint(),
);

onBeforeUnmount(() => {
  bindMap(null);
  if (raf) {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  if (zoomRaf) {
    cancelAnimationFrame(zoomRaf);
    zoomRaf = 0;
  }
  zoomAnim = null;
  pins = [];
});
</script>

<template>
  <span class="hidden" />
</template>
