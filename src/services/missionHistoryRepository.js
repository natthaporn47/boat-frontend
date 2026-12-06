const KEY = 'boat.simulation.missions.v1';
const terminalStatuses = ['COMPLETED', 'STOPPED', 'EMERGENCY_STOP'];
export function listSimulationMissions() {
  const raw = window.localStorage.getItem(KEY);
  if (!raw) return [];
  const records = JSON.parse(raw);
  if (!Array.isArray(records) || records.some(record => record?.source !== 'simulation' ||
    typeof record.mission_id !== 'string' || typeof record.route_id !== 'string' ||
    !terminalStatuses.includes(record.status) || !Array.isArray(record.actual_track) ||
    !Array.isArray(record.chemicals) || !Number.isFinite(Date.parse(record.started_at)) ||
    !Number.isFinite(Date.parse(record.ended_at)) || !Number.isFinite(record.distance_m))) {
    throw new Error('รูปแบบประวัติจำลองไม่ถูกต้อง');
  }
  return records;
}
export function saveSimulationMission(mission) {
  const records = listSimulationMissions();
  window.localStorage.setItem(KEY, JSON.stringify([mission, ...records.filter(record => record.mission_id !== mission.mission_id)]));
  window.dispatchEvent(new Event('boat-simulation-history'));
}
export function toHistoryRecord(mission) {
  const start = new Date(mission.started_at);
  const time = iso => new Date(iso).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false });
  // Keep the existing History view model; all persisted timestamps remain ISO instants.
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(start);
  const part = type => parts.find(value => value.type === type).value;
  return {
    id: mission.mission_id, name: mission.name, date: `${part('year')}-${part('month')}-${part('day')}`,
    startTime: time(mission.started_at), endTime: time(mission.ended_at), status: mission.status,
    durationMinutes: Math.floor(mission.duration_seconds / 60), durationSeconds: mission.duration_seconds, distanceKm: mission.distance_m / 1000,
    plannedArea: mission.area_rai || 0, areaRai: mission.area_rai || 0,
    chemicals: mission.chemicals.map(item => ({ name: item.chemical, quantity: Number(item.quantity) || 0, unit: item.unit })),
    notes: 'ภารกิจจำลองบนเว็บไซต์ ไม่ได้สั่งงานมอเตอร์หรือปั๊มจริง · ยังไม่ได้คำนวณพื้นที่',
    source: 'simulation', routeId: mission.route_id, actualTrack: mission.actual_track, referenceTrack: mission.reference_track,
  };
}
