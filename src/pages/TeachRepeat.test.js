import React, { StrictMode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { mockGPS } from '../data/mockGPS';

jest.mock('@iconify/react', () => ({ Icon: () => null }));
jest.mock('react-router-dom', () => jest.requireActual('react-router'));
jest.mock('../components/MapView', () => ({ referencePath = [], actualPath = [], position, userPosition }) => <div aria-label="แผนที่การทำงาน" data-reference={referencePath.length} data-actual={actualPath.length} data-position={position ? `${position.lat},${position.lng}` : ''} data-user={userPosition ? `${userPosition.lat},${userPosition.lng}` : ''} />);

beforeEach(() => {
  jest.useFakeTimers(); localStorage.clear(); window.location.hash = '#/mission';
  window.scrollTo = jest.fn();
  window.matchMedia = jest.fn(() => ({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() }));
  global.fetch = jest.fn(() => new Promise(() => {}));
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: undefined });
});
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });
const click = name => fireEvent.click(screen.getByRole('button', { name, exact: true }));
const tick = milliseconds => act(() => jest.advanceTimersByTime(milliseconds));
const approve = () => {
  click('เริ่มสำรวจจำลอง'); tick(mockGPS.length * 800); click('อนุมัติและบันทึกเส้นทางจำลอง');
};

test('Teach, approval and Repeat work through the original popup and become a History record', () => {
  render(<StrictMode><App /></StrictMode>);
  approve();
  expect(screen.getByLabelText('แผนที่การทำงาน')).toHaveAttribute('data-reference', String(mockGPS.length));
  click('เริ่มภารกิจ');
  fireEvent.change(screen.getByLabelText('ชื่อยา'), { target: { value: 'น้ำสะอาดทดสอบ' } });
  fireEvent.change(screen.getByLabelText('ปริมาณ'), { target: { value: '2' } });
  click('ยืนยันเริ่มภารกิจ');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  tick(mockGPS.length * 800);
  expect(screen.getByText('จำลองสำเร็จ')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'ประวัติการทำงาน', exact: true }));
  expect(screen.getByRole('status')).toHaveTextContent('พบ 25 รายการ');
  const record = JSON.parse(localStorage.getItem('boat.simulation.missions.v1'))[0];
  click(`ดูรายละเอียด ${record.mission_id}`);
  expect(screen.getByText('น้ำสะอาดทดสอบ: 2 ลิตร')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'ผลการทำงาน' })).toBeInTheDocument();
  expect(screen.queryByLabelText('แผนที่การทำงาน')).not.toBeInTheDocument();
  expect(record.actual_track).toHaveLength(mockGPS.length);
});

test('Home retains system status and monitors position while the session continues between pages', () => {
  render(<App />); click('เริ่มสำรวจจำลอง'); tick(1600);
  const navigation = screen.getByRole('navigation', { name: 'เมนูหลัก' });
  fireEvent.click(within(navigation).getByRole('link', { name: 'หน้าหลัก' }));
  expect(screen.getByRole('heading', { name: 'ตำแหน่งเรือปัจจุบัน' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'สถานะระบบ' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'เริ่มสำรวจจำลอง' })).not.toBeInTheDocument();
  expect(screen.getByText(/ตำแหน่งจำลอง · ดูเส้นทาง/)).toBeInTheDocument();
  const before = screen.getByLabelText('แผนที่การทำงาน').dataset.position;
  tick(1600);
  expect(screen.getByLabelText('แผนที่การทำงาน').dataset.position).not.toBe(before);
  expect(screen.getByLabelText('แผนที่การทำงาน')).toHaveAttribute('data-actual', '0');
  fireEvent.click(screen.getByRole('link', { name: 'ไปหน้าภารกิจ / แผนที่ →' }));
  expect(screen.getByLabelText('แผนที่การทำงาน')).toHaveAttribute('data-actual', '4');
  click('หยุดฉุกเฉิน');
  expect(screen.getByRole('button', { name: 'เริ่มภารกิจ', exact: true })).toBeDisabled();
  click('ยืนยันรีเซ็ตหลังหยุดฉุกเฉิน');
  expect(screen.getByRole('button', { name: 'เริ่มสำรวจจำลอง' })).toBeEnabled();
});

test('confirming the popup without an approved route shows a reason and sends no control requests', () => {
  render(<App />); click('เริ่มภารกิจ'); click('ยืนยันเริ่มภารกิจ');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('กรุณาสำรวจและอนุมัติ');
  expect(global.fetch.mock.calls.every(([url]) => url.endsWith('/api/status'))).toBe(true);
});

test('Mission shows device location and starts new simulated Teach near that location', () => {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition: jest.fn(success => success({ coords: { latitude: 18.8, longitude: 98.98, accuracy: 6 } })),
  } });
  render(<App />);
  expect(screen.getByLabelText('แผนที่การทำงาน')).toHaveAttribute('data-user', '18.8,98.98');
  expect(screen.getByText(/ความแม่นยำประมาณ 6 เมตร/)).toBeInTheDocument();
  click('เริ่มสำรวจจำลอง'); tick(800);
  const [lat, lng] = screen.getByLabelText('แผนที่การทำงาน').dataset.position.split(',').map(Number);
  expect(lat).toBeCloseTo(18.8, 6); expect(lng).toBeCloseTo(98.98, 6);
  expect(screen.getByRole('button', { name: 'ตำแหน่งปัจจุบันของฉัน' })).toBeDisabled();
});
