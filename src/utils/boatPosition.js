// Backend coordinates stay numeric; missing coordinates must never become (0, 0).
export function getBoatPosition(data) {
  const { latitude, longitude } = data?.position || {};
  if (typeof latitude !== "number" || typeof longitude !== "number" ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
      data?.sensors?.gps?.fix === false) return null;
  return { lat: latitude, lng: longitude };
}
