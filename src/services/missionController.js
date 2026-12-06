import { mockGPSAt } from '../data/mockGPS';
import { createMockGPSProvider } from './mockGPSProvider';
import { loadRoute, saveRoute } from './routeStorage';
import { saveSimulationMission } from './missionHistoryRepository';
import { distanceMetres, validPoint } from '../utils/routeGeometry';

const copy = value => JSON.parse(JSON.stringify(value));
const id = prefix => `${prefix}-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
export function createMissionController({ providerFactory = createMockGPSProvider, routeStorage = { loadRoute, saveRoute }, historyStorage = { saveSimulationMission }, now = () => new Date().toISOString() } = {}) {
  let route = null, error = '';
  try { route = routeStorage.loadRoute(); } catch { error = 'อ่านเส้นทางจำลองไม่ได้ กรุณาบันทึกเส้นทางใหม่'; }
  let state = { source: 'simulation', simulationOrigin: null, status: route?.approved ? 'READY' : 'IDLE', route, draft: null, position: null, track: [], mission: null, progress: 0, elapsedSeconds: 0, distanceMetres: 0, emergencyLatched: false, error, unsavedMission: null };
  let provider;
  let sessionRoute;
  const listeners = new Set();
  const set = patch => { state = { ...state, ...patch }; listeners.forEach(listener => listener()); };
  const active = () => ['TEACHING', 'RUNNING'].includes(state.status);
  const halt = () => { provider?.stop(); provider = null; };
  const fail = message => { set({ error: message }); return false; };

  function finish(status) {
    if (!active()) return false;
    halt();
    if (state.status === 'TEACHING') {
      set({ status: status === 'EMERGENCY_STOP' ? status : 'REVIEW', draft: { points: copy(state.track) }, emergencyLatched: status === 'EMERGENCY_STOP' });
      return true;
    }
    const endedAt = now();
    const record = { ...state.mission, ended_at: endedAt, status,
      duration_seconds: Math.max(0, Math.floor((Date.parse(endedAt) - Date.parse(state.mission.started_at)) / 1000)),
      distance_m: distanceMetres(state.track), actual_track: copy(state.track), reference_track: copy(sessionRoute.points) };
    let persistenceError = '';
    try { historyStorage.saveSimulationMission(record); } catch { persistenceError = 'บันทึกประวัติจำลองไม่ได้ ผลยังอยู่ในหน้านี้ กรุณาลองบันทึกอีกครั้ง'; }
    set({ status, mission: record, elapsedSeconds: record.duration_seconds, error: persistenceError,
      unsavedMission: persistenceError ? record : null, emergencyLatched: status === 'EMERGENCY_STOP' });
    return true;
  }
  function begin(mode, points, mission = null) {
    halt();
    const startedAt = now();
    set({ status: mode, draft: null, track: [], position: null, mission, progress: 0, elapsedSeconds: 0, distanceMetres: 0, error: '' });
    provider = providerFactory(points);
    provider.start(sample => {
      if (!active() || sample.source !== 'simulation' || !validPoint(sample) || sample.fix !== true || !Number.isFinite(Date.parse(sample.timestamp))) return;
      const track = [...state.track, { ...sample, sequence: state.track.length }];
      set({ position: { ...sample }, track, progress: Math.round(track.length / points.length * 100),
        elapsedSeconds: Math.max(0, Math.floor((Date.parse(sample.timestamp) - Date.parse(startedAt)) / 1000)), distanceMetres: distanceMetres(track) });
    }, () => finish('COMPLETED'));
  }
  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    getSnapshot: () => state,
    setSimulationOrigin(point) {
      if (active() || !validPoint(point)) return false;
      if (state.simulationOrigin?.lat === point.lat && state.simulationOrigin?.lng === point.lng) return true;
      set({ simulationOrigin: { lat: point.lat, lng: point.lng } });
      return true;
    },
    startTeach() {
      if (active()) return fail('กรุณาหยุดการจำลองปัจจุบันก่อน');
      if (state.emergencyLatched) return fail('กรุณายืนยันรีเซ็ตหลังหยุดฉุกเฉินก่อนเริ่มใหม่');
      if (state.unsavedMission) return fail('กรุณาบันทึกผลภารกิจที่ค้างอยู่ก่อน');
      const points = mockGPSAt(state.simulationOrigin);
      if (!points.every(validPoint)) return fail('ไม่สามารถสร้างเส้นทางจำลองใกล้ตำแหน่งนี้ได้');
      begin('TEACHING', points);
      return true;
    },
    approveRoute(name) {
      if (state.status !== 'REVIEW' || state.emergencyLatched) return fail('กรุณาจบการสำรวจและตรวจสอบเส้นทางก่อน');
      const next = { version: 1, route_id: id('SIM-ROUTE'), name: name.trim(), source: 'simulation', approved: true, approved_at: now(), points: copy(state.draft?.points || []) };
      try { routeStorage.saveRoute(next); } catch { return fail('บันทึกเส้นทางไม่ได้ ต้องมีอย่างน้อย 2 จุดที่มีการเคลื่อนที่ และเบราว์เซอร์ต้องอนุญาตการจัดเก็บ'); }
      set({ route: next, status: 'READY', draft: null, error: '' });
      return true;
    },
    startRepeat(sprayData) {
      if (active()) return fail('มีการจำลองที่กำลังทำงานอยู่');
      if (state.emergencyLatched) return fail('กรุณายืนยันรีเซ็ตหลังหยุดฉุกเฉินก่อนเริ่มใหม่');
      if (state.status === 'REVIEW') return fail('กรุณาอนุมัติหรือรีเซ็ตเส้นทางที่สำรวจไว้ก่อน');
      if (state.unsavedMission) return fail('กรุณาบันทึกผลภารกิจที่ค้างอยู่ก่อน');
      if (!state.route?.approved || state.route.source !== 'simulation') return fail('กรุณาสำรวจและอนุมัติเส้นทางจำลองก่อนเริ่มภารกิจ');
      sessionRoute = copy(state.route);
      const mission = { mission_id: id('SIM'), route_id: sessionRoute.route_id, name: `จำลอง · ${sessionRoute.name}`, source: 'simulation',
        started_at: now(), area_rai: null, chemicals: copy(sprayData?.chemicals || []) };
      begin('RUNNING', sessionRoute.points, mission);
      return true;
    },
    stop: () => finish('STOPPED'),
    emergencyStop: () => finish('EMERGENCY_STOP'),
    reset() {
      if (active()) return fail('กรุณาหยุดการจำลองก่อนรีเซ็ต');
      if (state.unsavedMission) return fail('กรุณาบันทึกผลภารกิจที่ค้างอยู่ก่อนรีเซ็ต');
      set({ status: state.route?.approved ? 'READY' : 'IDLE', draft: null, position: null, track: [], mission: null, progress: 0, elapsedSeconds: 0, distanceMetres: 0, emergencyLatched: false, error: '' });
      return true;
    },
    retrySave() {
      if (!state.unsavedMission) return true;
      try { historyStorage.saveSimulationMission(state.unsavedMission); set({ unsavedMission: null, error: '' }); return true; }
      catch { return fail('ยังบันทึกไม่ได้ กรุณาตรวจสอบพื้นที่จัดเก็บของเบราว์เซอร์'); }
    },
    dispose: halt,
  };
}
