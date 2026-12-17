export function requestLocation(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('UNAVAILABLE'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (geo) => {console.log(geo); return resolve({ lat: geo.coords.latitude, lng: geo.coords.longitude })},
      () => reject(new Error('DENIED')),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  });
}
