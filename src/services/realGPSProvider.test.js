import { createRealGPSProvider } from './realGPSProvider';
import { connectBoatWebSocket } from './boatWebSocket';
jest.mock('./boatWebSocket', () => ({ connectBoatWebSocket: jest.fn() }));
let receive, socket;
beforeEach(() => {
  jest.useFakeTimers();
  socket = { close: jest.fn(), addEventListener: jest.fn() };
  connectBoatWebSocket.mockImplementation(callback => { receive = callback; return socket; });
});
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

test('accepts only fresh, fixed and accurate coordinates and reports loss of updates', () => {
  const samples = jest.fn(), unavailable = jest.fn();
  const provider = createRealGPSProvider();
  provider.start(samples, unavailable);
  const valid = () => ({ position: { latitude: 13, longitude: 100, timestamp: new Date().toISOString() }, sensors: { gps: { fix: true, accuracy_m: 2 } } });
  receive(valid());
  expect(samples).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 13, lng: 100, source: 'real' }));
  const noFix = valid(); noFix.sensors.gps.fix = false; receive(noFix);
  const inaccurate = valid(); inaccurate.sensors.gps.accuracy_m = 20; receive(inaccurate);
  const stale = valid(); stale.position.timestamp = new Date(Date.now() - 10000).toISOString(); receive(stale);
  const missing = valid(); delete missing.position.timestamp; receive(missing);
  expect(samples).toHaveBeenCalledTimes(1);
  expect(unavailable).toHaveBeenCalledTimes(4);
  jest.advanceTimersByTime(6000);
  expect(unavailable).toHaveBeenLastCalledWith('ไม่ได้รับพิกัด GPS ใหม่ตามเวลาที่กำหนด');
  provider.stop();
  expect(socket.close).toHaveBeenCalledTimes(1);
  const calls = unavailable.mock.calls.length;
  jest.advanceTimersByTime(10000); receive(valid());
  expect(unavailable).toHaveBeenCalledTimes(calls);
  expect(samples).toHaveBeenCalledTimes(1);
});
