import React, { useState, useEffect } from 'react';
import './Mission.css';
import { Icon } from '@iconify/react';
import Popup from '../components/Popup';
import MapView from '../components/MapView';
import { useMission } from '../components/MissionContext';
import { useDeviceLocation } from '../hooks/useDeviceLocation';

const noPoints = [];
const statusLabels = { IDLE: 'ยังไม่มีเส้นทาง', READY: 'พร้อมจำลองภารกิจ', TEACHING: 'กำลังสำรวจเส้นทางจำลอง', REVIEW: 'รอตรวจสอบเส้นทาง', RUNNING: 'กำลังจำลองภารกิจ', COMPLETED: 'จำลองสำเร็จ', STOPPED: 'หยุดภารกิจจำลอง', EMERGENCY_STOP: 'หยุดฉุกเฉิน · ต้องรีเซ็ต' };
const timeLabel = value => value ? new Date(value).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour12: false }) : '—';
const pointLabel = point => point ? `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}` : '—';
const durationLabel = seconds => [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(value => String(value).padStart(2, '0')).join(':');

function Mission() {

  const [showPopup, setShowPopup] = useState(false);
  const [routeName, setRouteName] = useState('เส้นทางสวนหลัก');
  const { state, controller } = useMission();
  const location = useDeviceLocation();
  const active = state.status === 'TEACHING' || state.status === 'RUNNING';
  useEffect(() => {
    if (location.position && !active) controller.setSimulationOrigin(location.position);
  }, [controller, location.position, active]);
  const referencePath = state.status === 'TEACHING' ? noPoints : state.draft?.points || state.route?.points || noPoints;
  const summaryPath = state.draft?.points || (state.status === 'TEACHING' ? state.track : state.route?.points) || noPoints;

  return (
    <>

      <div className="mission-content">
        <section className="mission-simulation" aria-labelledby="simulation-title">
          <div className="section-heading"><h2 id="simulation-title">Teach & Repeat · โหมดจำลอง</h2><span>ยังไม่เชื่อม GPS รีโมต มอเตอร์ หรือปั๊มจริง</span></div>
          <p>สำรวจเส้นทางหนึ่งครั้ง → ตรวจสอบและอนุมัติ → เริ่มภารกิจตามเส้นทางเดิม</p>
          <div className="simulation-toolbar">
            <button type="button" onClick={() => controller.startTeach()} disabled={active || state.emergencyLatched}>เริ่มสำรวจจำลอง</button>
            <button type="button" onClick={() => controller.stop()} disabled={state.status !== 'TEACHING'}>จบการสำรวจ</button>
            <button type="button" onClick={() => controller.reset()} disabled={active}>{state.emergencyLatched ? 'ยืนยันรีเซ็ตหลังหยุดฉุกเฉิน' : 'รีเซ็ตการจำลอง'}</button>
          </div>
          {state.status === 'REVIEW' && <div className="simulation-review">
            <label htmlFor="simulation-route-name">ชื่อเส้นทาง<input id="simulation-route-name" value={routeName} maxLength={80} onChange={event => setRouteName(event.target.value)} /></label>
            <button type="button" onClick={() => controller.approveRoute(routeName)}>อนุมัติและบันทึกเส้นทางจำลอง</button>
            <span>ตรวจสอบเส้นบนแผนที่ก่อนอนุมัติ · มี {state.draft?.points.length || 0} จุด</span>
          </div>}
          {state.route && <p className="simulation-route-info">เส้นทางที่บันทึกไว้: <strong>{state.route.name}</strong> · {state.route.points.length} จุด · อนุมัติสำหรับการจำลองแล้ว</p>}
          {!state.route && <p className="simulation-route-info">ยังไม่มีเส้นทางหลัก กรุณาสำรวจและอนุมัติก่อนเริ่มภารกิจ</p>}
          {state.error && !showPopup && <p className="mission-error" role="alert">{state.error}</p>}
          {state.unsavedMission && <button type="button" onClick={() => controller.retrySave()}>บันทึกผลจำลองอีกครั้ง</button>}
        </section>

        {/* ส่วนหลัก */}
        <div className="mission-main">

          {/* แผนที่ */}
          <div className="mission-map-card">
            <div className="section-heading mission-map-heading"><h2>แผนที่ภารกิจ</h2><span>พื้นที่และเส้นทาง</span></div>
            <div className="mission-device-location">
              <button type="button" onClick={location.requestLocation} disabled={location.loading || active}><Icon icon="lucide:locate-fixed" aria-hidden="true" />{location.loading ? 'กำลังค้นหาตำแหน่ง…' : 'ตำแหน่งปัจจุบันของฉัน'}</button>
              <p aria-live="polite">{location.error || (location.position ? `ตำแหน่งอุปกรณ์ของคุณ: ${pointLabel(location.position)}${Number.isFinite(location.position.accuracy) ? ` · ความแม่นยำประมาณ ${Math.round(location.position.accuracy)} เมตร` : ''}` : 'อนุญาตตำแหน่งเพื่อดูแผนที่บริเวณที่คุณอยู่')}</p>
              <small>สำรวจจำลองครั้งใหม่จะเริ่มใกล้ตำแหน่งคุณ เส้นทางที่บันทึกแล้วจะคงพิกัดเดิม</small>
            </div>
            <MapView position={state.position} followPosition referencePath={referencePath} actualPath={state.track} initialZoom={18}
              userPosition={location.position} viewCenter={active ? null : location.position || referencePath[0] || null} />
            <div className="mission-map-caption"><Icon icon="lucide:navigation" aria-hidden="true" />ตำแหน่งจำลอง <span>{pointLabel(state.position)}</span></div>
          </div>


          {/* ข้อมูลภารกิจ */}
          <div className="mission-info-card">

            <h2 className="panel-title">ข้อมูลภารกิจ</h2>

            <div className="mission-name">
              <Icon icon="mdi:map-marker" />
              <span>สวนหลัก</span>
            </div>


            <div className="mission-info-row">
              <Icon icon="mdi:clock-outline" />
              <span>สถานะภารกิจ</span>
              <strong aria-live="polite">{statusLabels[state.status]}</strong>
            </div>

            <div className="mission-info-row">
              <Icon icon="mdi:calendar-month-outline" />
              <span>วันที่</span>
              <strong>{new Date(state.mission?.started_at || Date.now()).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok' })}</strong>
            </div>

            <div className="mission-info-row">
              <Icon icon="mdi:clock-start" />
              <span>เวลาเริ่ม</span>
              <strong>{timeLabel(state.mission?.started_at || state.track[0]?.timestamp)}</strong>
            </div>

            <div className="mission-info-row">
              <Icon icon="mdi:clock-end" />
              <span>เวลาสิ้นสุด</span>
              <strong>{timeLabel(state.mission?.ended_at)}</strong>
            </div>

            <div className="mission-info-row">
              <Icon icon="mdi:timer-outline" />
              <span>เวลาใช้งานรวม</span>
              <strong>{durationLabel(state.elapsedSeconds)}</strong>
            </div>

            <div className="mission-info-row">
              <Icon icon="mdi:map-marker-distance" />
              <span>ระยะทาง</span>
              <strong>{(state.distanceMetres / 1000).toFixed(3)} กม.</strong>
            </div>

            <div className="mission-info-row">
              <Icon icon="mdi:vector-square" />
              <span>พื้นที่ดำเนินการ</span>
              <strong>ยังไม่ได้คำนวณ</strong>
            </div>


            {/* ปุ่มควบคุม */}
            <div className="simulation-progress"><span>ความคืบหน้าการจำลอง {state.progress}%</span><progress aria-label="ความคืบหน้าการจำลอง" max="100" value={state.progress} /></div>

            <div className="mission-controls" aria-label="ควบคุมภารกิจ">
            <button
              className="mission-button start"
              onClick={() => setShowPopup(true)}
              disabled={active || state.emergencyLatched}
            >
              <Icon icon="carbon:play-filled-alt" />
              เริ่มภารกิจ
            </button>

            <button className="mission-button pause" onClick={() => controller.stop()} disabled={!active}>
              <Icon icon="carbon:stop-filled-alt" />
              หยุดภารกิจ
            </button>

            <button className="mission-button emergency" onClick={() => controller.emergencyStop()} disabled={!active}>
              <Icon icon="ci:triangle-warning" />
              หยุดฉุกเฉิน
            </button>

            <p className="mission-warning">
              <Icon icon="mdi:information-outline" />
              ปุ่มทั้งหมดใช้กับการจำลองเท่านั้น เส้นทางหลักไม่ถูกลบเมื่อหยุดหรือรีเซ็ต
            </p>
            </div>

          </div>

        </div>


        {/* ส่วนด้านล่าง */}

        <div className="mission-bottom">

          <div className="route-summary">

            <div className="section-heading"><h3>สรุปเส้นทาง</h3><span>ข้อมูลจากการจำลอง</span></div>

            <div className="route-data">

              <div>
                <span>จุดเริ่มต้น</span>
                <strong>{pointLabel(summaryPath[0])}</strong>
              </div>

              <div className="arrow">→</div>

              <div>
                <span>จำนวนพิกัด</span>
                <strong>{summaryPath.length} จุด</strong>
              </div>

              <div className="arrow">→</div>

              <div>
                <span>จุดสิ้นสุด</span>
                <strong>{pointLabel(summaryPath[summaryPath.length - 1])}</strong>
              </div>

              <div className="arrow">→</div>

              <div>
                <span>พิกัดที่รับในครั้งนี้</span>
                <strong>{state.track.length} จุด</strong>
              </div>

            </div>

          </div>


          <div className="mission-legend">

            <h3>สัญลักษณ์</h3>

            <p>
              <Icon icon="mdi:map-marker" />
              จุดเริ่มต้น
            </p>

            <p>
              <Icon icon="mdi:boat" />
              ตำแหน่งเรือ
            </p>

            <p>
              <Icon icon="mdi:map-marker" />
              เส้นทางหลัก · สีฟ้า
            </p>

            <p>
              <Icon icon="mdi:map-marker-alert" />
              จุดสิ้นสุด
            </p>
            <p><span className="route-legend-line" aria-hidden="true" />เส้นทางที่วิ่งในครั้งนี้ · สีเขียว</p>
            <p><span className="user-legend-dot" aria-hidden="true" />ตำแหน่งคุณ · สีม่วง</p>

          </div>

        </div>

      </div>


      {/* Popup ข้อมูลการพ่นยา */}

      <Popup
        isOpen={showPopup}
        error={state.error}
        onClose={() => setShowPopup(false)}
        onConfirm={(data) => {
          if (controller.startRepeat(data)) setShowPopup(false);
        }}
      />

    </>
  );
}

export default Mission;
