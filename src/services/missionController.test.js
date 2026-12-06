import { createMissionController } from './missionController';
import { mockGPS } from '../data/mockGPS';
import { loadRoute, saveRoute } from './routeStorage';
import { listSimulationMissions, saveSimulationMission } from './missionHistoryRepository';

beforeEach(() => { window.localStorage.clear(); jest.useFakeTimers(); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });
const teach = controller => { controller.startTeach(); jest.advanceTimersByTime(mockGPS.length * 800); };

test('Teach collects ordered timestamps, requires approval and persists a reusable route', () => {
  const controller = createMissionController();
  expect(controller.startRepeat({})).toBe(false);
  teach(controller);
  expect(controller.getSnapshot().status).toBe('REVIEW');
  expect(loadRoute()).toBeNull();
  expect(controller.getSnapshot().draft.points).toHaveLength(mockGPS.length);
  expect(controller.approveRoute('ร่องสวน A')).toBe(true);
  const saved = loadRoute();
  expect(saved.points.map(point => point.sequence)).toEqual(mockGPS.map((_, index) => index));
  expect(new Set(saved.points.map(point => point.timestamp)).size).toBe(mockGPS.length);
  expect(createMissionController().getSnapshot().route).toEqual(saved);
  controller.dispose();
});

test('Repeat uses exactly the approved route and saves independent track and spray data', () => {
  const controller = createMissionController();
  teach(controller); controller.approveRoute('ร่องสวน B');
  const route = loadRoute();
  const chemicals = [{ chemical: 'น้ำสะอาด', quantity: '2', unit: 'ลิตร' }];
  expect(controller.startRepeat({ chemicals })).toBe(true);
  jest.advanceTimersByTime(mockGPS.length * 800);
  expect(controller.getSnapshot().status).toBe('COMPLETED');
  const [mission] = listSimulationMissions();
  expect(mission.route_id).toBe(route.route_id);
  expect(mission.chemicals).toEqual(chemicals);
  expect(mission.actual_track.map(({ lat, lng }) => ({ lat, lng }))).toEqual(route.points.map(({ lat, lng }) => ({ lat, lng })));
  expect(mission.actual_track[0].timestamp).not.toBe(route.points[0].timestamp);
  expect(mission.distance_m).toBeGreaterThan(0);
  expect(loadRoute()).toEqual(route);
  controller.reset();
  expect(loadRoute()).toEqual(route);
});

test('stopping or emergency stopping cancels samples and emergency requires explicit reset', () => {
  const controller = createMissionController();
  teach(controller); controller.approveRoute('เส้นทางเดิม');
  controller.startRepeat({}); jest.advanceTimersByTime(2400);
  controller.emergencyStop();
  const count = controller.getSnapshot().track.length;
  jest.advanceTimersByTime(60000);
  expect(controller.getSnapshot().track).toHaveLength(count);
  expect(controller.startRepeat({})).toBe(false);
  expect(controller.startTeach()).toBe(false);
  expect(listSimulationMissions()[0].status).toBe('EMERGENCY_STOP');
  controller.reset(); expect(controller.startRepeat({})).toBe(true);
  jest.advanceTimersByTime(1600); controller.stop();
  expect(listSimulationMissions()[0].status).toBe('STOPPED');
  expect(listSimulationMissions()).toHaveLength(2);
});

test('incomplete or failed new Teach never overwrites the approved route', () => {
  const controller = createMissionController();
  teach(controller); controller.approveRoute('เดิม');
  const route = loadRoute();
  controller.startTeach(); jest.advanceTimersByTime(800); controller.stop();
  expect(controller.approveRoute('ใหม่')).toBe(false);
  expect(loadRoute()).toEqual(route);
  expect(controller.startRepeat({})).toBe(false);
  controller.reset(); expect(controller.getSnapshot().route).toEqual(route);
});

test('storage errors are visible and pending mission data can be retried safely', () => {
  const save = jest.fn(() => { throw new Error('storage full'); });
  const controller = createMissionController({ historyStorage: { saveSimulationMission: save } });
  teach(controller); controller.approveRoute('ทดสอบ'); controller.startRepeat({});
  jest.advanceTimersByTime(1600); controller.stop();
  expect(controller.getSnapshot().unsavedMission).not.toBeNull();
  expect(controller.reset()).toBe(false);
  save.mockImplementation(saveSimulationMission);
  expect(controller.retrySave()).toBe(true);
  expect(controller.getSnapshot().unsavedMission).toBeNull();
  expect(listSimulationMissions()).toHaveLength(1);
  expect(controller.retrySave()).toBe(true);
  expect(listSimulationMissions()).toHaveLength(1);
});

test('corrupt storage is reported without crashing, invalid coordinates are rejected', () => {
  window.localStorage.setItem('boat.simulation.route.v1', '{broken');
  expect(createMissionController().getSnapshot().error).toContain('อ่านเส้นทาง');
  expect(() => saveRoute({ version: 1, source: 'simulation', approved: true, route_id: 'bad', name: 'bad', points: [{ lat: null, lng: 0 }, { lat: 1000, lng: 0 }] })).toThrow();
});

test('disposing the controller stops the GPS provider', () => {
  const controller = createMissionController(); controller.startTeach();
  jest.advanceTimersByTime(1600); controller.dispose();
  const snapshot = controller.getSnapshot();
  jest.advanceTimersByTime(60000); expect(controller.getSnapshot()).toBe(snapshot);
});

test('device location moves only new Teach routes and never moves an approved Repeat route', () => {
  const controller = createMissionController();
  teach(controller); controller.approveRoute('เส้นทางเดิม');
  const saved = loadRoute();
  expect(controller.setSimulationOrigin({ lat: 18.8, lng: 98.98 })).toBe(true);
  controller.startRepeat({}); jest.advanceTimersByTime(800);
  expect(controller.getSnapshot().position.lat).toBe(saved.points[0].lat);
  expect(controller.setSimulationOrigin({ lat: 10, lng: 99 })).toBe(false);
  controller.stop(); controller.reset(); controller.startTeach(); jest.advanceTimersByTime(800);
  expect(controller.getSnapshot().position.lat).toBeCloseTo(18.8, 6);
  expect(controller.getSnapshot().position.lng).toBeCloseTo(98.98, 6);
  expect(loadRoute()).toEqual(saved);
  controller.dispose();
});
