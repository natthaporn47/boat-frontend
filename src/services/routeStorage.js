import { validPoint, distanceMetres } from '../utils/routeGeometry';

const KEY = 'boat.simulation.route.v1';
export function validateRoute(route) {
  return route?.version === 1 && route.source === 'simulation' && typeof route.route_id === 'string' &&
    typeof route.name === 'string' && route.name.trim().length > 0 && typeof route.approved === 'boolean' &&
    Array.isArray(route.points) && route.points.length >= 2 && route.points.length <= 10000 &&
    route.points.every((point, index) => validPoint(point) && point.sequence === index && Number.isFinite(Date.parse(point.timestamp))) &&
    distanceMetres(route.points) > 0;
}
export function loadRoute() {
  const raw = window.localStorage.getItem(KEY);
  if (!raw) return null;
  const route = JSON.parse(raw);
  if (!validateRoute(route)) throw new Error('รูปแบบเส้นทางจำลองที่บันทึกไว้ไม่ถูกต้อง');
  return route;
}
export function saveRoute(route) {
  if (!validateRoute(route)) throw new Error('เส้นทางต้องมีพิกัดที่ถูกต้องอย่างน้อย 2 จุด และมีการเคลื่อนที่');
  window.localStorage.setItem(KEY, JSON.stringify(route));
}
