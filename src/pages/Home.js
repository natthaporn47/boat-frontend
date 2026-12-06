import React, { useState, useEffect } from "react";
import "../pages/Home.css";
import { Icon } from '@iconify/react';
import MapView from "../components/MapView";
import { Link } from "react-router-dom";
import { getBoatPosition } from "../utils/boatPosition";
import { useMission } from "../components/MissionContext";

function Home() {
  const { state: simulation } = useMission();
  const [piOnline, setPiOnline] = useState(false);
  const [boatData, setBoatData] = useState(null);
  useEffect(() => {
    const checkPiStatus = async () => {
      try {
        const response = await fetch("http://100.73.198.53:8000/api/status");

        if (!response.ok) {
          throw new Error("Pi response error");
        }

        // อ่านข้อมูลจาก Pi
        const data = await response.json();

        console.log("ข้อมูลจาก Raspberry Pi:", data);

        // ถ้าได้รับข้อมูลจาก Pi ถือว่าออนไลน์
        // เก็บข้อมูลที่ได้จาก Backend
        setBoatData(data);
        setPiOnline(true);
      } catch (error) {
        console.log("ไม่สามารถเชื่อมต่อ Raspberry Pi:", error);
        setBoatData(null);
        setPiOnline(false);
      }
    };

    // ตรวจสอบทันทีเมื่อเปิดหน้า
    checkPiStatus();

    // ตรวจสอบซ้ำทุก 3 วินาที
    const piTimer = setInterval(() => {
      checkPiStatus();
    }, 3000);

    return () => clearInterval(piTimer);
  }, []);

  const isSimulation = Boolean(simulation.position) || ['TEACHING', 'RUNNING'].includes(simulation.status);
  const position = isSimulation ? simulation.position : getBoatPosition(boatData);
  const gps = boatData?.sensors?.gps ?? boatData?.gps;
  const lidar = boatData?.sensors?.lidar ?? boatData?.lidar;
  const gpsReady = gps === true || gps?.fix === true;
  const lidarReady = lidar === true || lidar?.ready === true || lidar?.connected === true;
  const statuses = [
    { name: 'Raspberry Pi', icon: 'lucide:cpu', ready: piOnline, text: piOnline ? 'พร้อมใช้งาน' : 'ไม่พร้อมใช้งาน' },
    { name: 'ระบบควบคุม', icon: 'lucide:bot', ready: Boolean(boatData), text: boatData ? 'พร้อมใช้งาน' : 'ไม่พร้อมใช้งาน' },
    { name: 'GPS', icon: 'lucide:map-pin', ready: gpsReady, text: gpsReady ? 'รับสัญญาณปกติ' : 'ไม่มีสัญญาณ' },
    { name: 'LiDAR', icon: 'lucide:radar', ready: lidarReady, text: lidarReady ? 'ทำงานปกติ' : 'ไม่พร้อมใช้งาน' },
    { name: 'ปั๊มน้ำยา', icon: 'lucide:droplets', ready: null, text: 'ยังไม่มีข้อมูล' },
    { name: 'การเชื่อมต่อเรือ', icon: 'lucide:unplug', ready: piOnline, text: piOnline ? 'เชื่อมต่อแล้ว' : 'ไม่ได้เชื่อมต่อ' },
  ];

  return (
    <div className="home-content">
      <section className="dashboard-card system-status-card" aria-labelledby="system-summary-title">
        <div className="section-heading"><h2 id="system-summary-title">สถานะระบบ</h2><span>ตรวจสอบทุก 3 วินาที</span></div>
        <div className="system-summary-grid">
          {statuses.map(status => <div className="system-status-row" key={status.name}>
            <div className="system-status-name"><Icon icon={status.icon} aria-hidden="true" /><span>{status.name}</span></div>
            <div className="system-status-value"><span className={`system-status-dot ${status.ready === null ? 'unknown' : status.ready ? 'online' : 'offline'}`} /><span>{status.text}</span></div>
          </div>)}
        </div>
      </section>
      <section className="dashboard-card home-location" aria-labelledby="boat-location-title">
        <div className="section-heading">
          <h2 id="boat-location-title">ตำแหน่งเรือปัจจุบัน</h2>
          <Link className="home-mission-link" to="/mission">ไปหน้าภารกิจ / แผนที่ →</Link>
        </div>
        <div className="home-location-details" aria-live="polite">
          {position ? <>
            <span>ละติจูด <strong>{position.lat.toFixed(6)}</strong></span>
            <span>ลองจิจูด <strong>{position.lng.toFixed(6)}</strong></span>
            <span>{simulation.position ? 'ตำแหน่งจำลอง · ดูเส้นทางและควบคุมการจำลองที่หน้าภารกิจ / แผนที่' : 'พิกัดล่าสุดที่ได้รับจากเรือ · ตรวจสอบทุก 3 วินาที'}</span>
          </> : <span>{isSimulation ? 'รอพิกัดจำลอง · ดูการทำงานที่หน้าภารกิจ / แผนที่' : piOnline ? "รอข้อมูลพิกัด GPS จากเรือ" : "ยังไม่ได้รับตำแหน่งเรือ · รอการเชื่อมต่อ Raspberry Pi"}</span>}
        </div>
        <MapView position={position} followPosition />
        {!position && <p className="home-location-note">แผนที่แสดงพื้นที่เริ่มต้นสำหรับดูแผนที่ ยังไม่มีจุดตำแหน่งเรือจริง</p>}
      </section>

    </div>
  );
}

export default Home;
