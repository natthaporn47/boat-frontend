import { connectBoatWebSocket } from './boatWebSocket';
import { getBoatPosition } from '../utils/boatPosition';

// Read-only adapter. Not connected by the simulator and never sends commands.
// GPS field names must be agreed with the backend before enabling real mode.
export function createRealGPSProvider({ maxAgeMs = 5000, maxAccuracyMetres = 5 } = {}) {
  let socket;
  let watchdog;
  let active = false;
  return {
    start(onSample, onUnavailable) {
      this.stop();
      active = true;
      let receivedAt = Date.now();
      watchdog = setInterval(() => { if (active && Date.now() - receivedAt > maxAgeMs) onUnavailable?.('ไม่ได้รับพิกัด GPS ใหม่ตามเวลาที่กำหนด'); }, 1000);
      socket = connectBoatWebSocket(data => {
        if (!active) return;
        const position = getBoatPosition(data);
        const gps = data?.sensors?.gps;
        const timestamp = data?.position?.timestamp;
        const age = Date.now() - Date.parse(timestamp);
        if (!position || gps?.fix !== true || !Number.isFinite(age) || age < -1000 || age > maxAgeMs ||
            !Number.isFinite(gps.accuracy_m) || gps.accuracy_m < 0 || gps.accuracy_m > maxAccuracyMetres) {
          onUnavailable?.('ข้อมูล GPS ยังไม่พร้อมหรือเก่าเกินไป'); return;
        }
        receivedAt = Date.now();
        onSample({ ...position, timestamp, fix: true, accuracy_m: gps.accuracy_m, source: 'real' });
      });
      socket.addEventListener('close', () => { if (active) onUnavailable?.('การเชื่อมต่อเรือขาดหาย'); });
      socket.addEventListener('error', () => { if (active) onUnavailable?.('ไม่สามารถรับข้อมูลจากเรือได้'); });
    },
    stop() { active = false; clearInterval(watchdog); if (socket) { socket.close(); socket = null; } },
  };
}
