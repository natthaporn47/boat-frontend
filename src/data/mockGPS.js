// Synthetic canal-shaped route near the map's existing viewing location.
// This is demonstration data, not a surveyed or navigable real-world route.
const corners = [
  { lat: 13.736421, lng: 100.537812 },
  { lat: 13.736421, lng: 100.538512 },
  { lat: 13.736621, lng: 100.538512 },
  { lat: 13.736621, lng: 100.537812 },
  { lat: 13.736821, lng: 100.537812 },
  { lat: 13.736821, lng: 100.538512 },
];

export const mockGPS = corners.flatMap((point, index) => {
  if (index === corners.length - 1) return [point];
  const next = corners[index + 1];
  return Array.from({ length: 6 }, (_, step) => ({
    lat: point.lat + (next.lat - point.lat) * step / 6,
    lng: point.lng + (next.lng - point.lng) * step / 6,
  }));
});

// Move only newly generated demo routes; never translate an approved route.
export function mockGPSAt(origin) {
  if (!origin) return mockGPS;
  const longitudeScale = Math.cos(mockGPS[0].lat * Math.PI / 180) / Math.max(.01, Math.cos(origin.lat * Math.PI / 180));
  return mockGPS.map(point => ({
    lat: origin.lat + point.lat - mockGPS[0].lat,
    lng: ((origin.lng + (point.lng - mockGPS[0].lng) * longitudeScale + 540) % 360) - 180,
  }));
}
