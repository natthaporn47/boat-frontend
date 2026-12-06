export const validPoint = point => Number.isFinite(point?.lat) && Number.isFinite(point?.lng) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
export function distanceMetres(points) {
  const radians = degrees => degrees * Math.PI / 180;
  return points.slice(1).reduce((sum, point, index) => {
    const previous = points[index];
    const a = Math.sin(radians(point.lat - previous.lat) / 2) ** 2 +
      Math.cos(radians(previous.lat)) * Math.cos(radians(point.lat)) * Math.sin(radians(point.lng - previous.lng) / 2) ** 2;
    return sum + 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  }, 0);
}
