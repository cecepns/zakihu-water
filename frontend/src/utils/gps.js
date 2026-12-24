/**
 * High-precision GPS helper using watchPosition to pick the most accurate fix
 * within a short window (resolves early if accuracy <= 15m).
 */
export function getHighAccuracyPosition({ maxWaitMs = 3500, targetAccuracy = 15 } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Browser tidak mendukung deteksi lokasi GPS'));
      return;
    }

    let bestPos = null;
    let settled = false;
    let watchId = null;
    let timer = null;

    const finish = (pos, err) => {
      if (settled) return;
      settled = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      if (timer) clearTimeout(timer);

      if (pos) {
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(7)),
          longitude: Number(pos.coords.longitude.toFixed(7)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      } else {
        reject(err || new Error('Gagal mendapatkan koordinat GPS'));
      }
    };

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!bestPos || pos.coords.accuracy < bestPos.coords.accuracy) {
          bestPos = pos;
        }
        if (pos.coords.accuracy <= targetAccuracy) {
          finish(bestPos);
        }
      },
      (err) => {
        if (bestPos) {
          finish(bestPos);
        } else {
          finish(null, err);
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000,
      }
    );

    timer = setTimeout(() => {
      if (bestPos) {
        finish(bestPos);
      } else {
        navigator.geolocation.getCurrentPosition(
          (pos) => finish(pos),
          (err) => finish(null, err),
          { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
        );
      }
    }, maxWaitMs);
  });
}
