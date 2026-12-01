import { onBeforeUnmount, onMounted, ref } from 'vue';

export interface LiveFix {
  lat: number;
  lng: number;
  accuracyM: number;
}

/** 이 화면이 열려 있는 동안만 위치를 읽는다. 좌표는 이 ref 밖에 남기지 않는다. */
export function useLiveLocation() {
  const fix = ref<LiveFix | null>(null);
  let watchId = 0;

  onMounted(() => {
    if (!navigator.geolocation) {
      return;
    }
    watchId = navigator.geolocation.watchPosition(
      (position) => {
        const accuracy = position.coords.accuracy;
        fix.value = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyM: Number.isFinite(accuracy) ? accuracy : 1_000_000,
        };
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) fix.value = null;
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 15_000 },
    );
  });

  onBeforeUnmount(() => {
    if (watchId) {
      navigator.geolocation.clearWatch(watchId);
      watchId = 0;
    }
    fix.value = null;
  });

  return { fix };
}
