import React, { useState, useEffect } from "react";
import { Icon } from "@iconify/react";
import "../pages/History.css";
import { mockMissionHistory, missionStatuses } from "../data/mockMissionHistory";
import DatePicker from "../components/DatePicker";
import { listSimulationMissions, toHistoryRecord } from "../services/missionHistoryRepository";

function loadSimulationHistory() {
  try { return { records: listSimulationMissions().map(toHistoryRecord), error: '' }; }
  catch { return { records: [], error: 'อ่านประวัติจำลองที่บันทึกไว้ไม่ได้ ข้อมูลตัวอย่างเดิมยังใช้งานได้' }; }
}

const formatDate = date => new Date(`${date}T00:00:00+07:00`).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok" });
const formatDuration = (minutes, seconds) => `${Math.floor(minutes / 60)} ชม. ${minutes % 60} นาที${Number.isFinite(seconds) ? ` ${seconds % 60} วินาที` : ''}`;
const PAGE_SIZE = 10;
const historyTabs = [{ value: "", label: "ทั้งหมด" }, ...Object.entries(missionStatuses).map(([value, status]) => ({ value, label: status.label }))];
const unsuccessfulStatuses = new Set(["STOPPED", "EMERGENCY_STOP"]);
const hasMeasurement = value => Number.isFinite(value) && value >= 0;
const measurementText = (value, unit) => hasMeasurement(value) ? `${value.toFixed(2)} ${unit}` : "ไม่มีข้อมูล";
const missionDuration = mission => hasMeasurement(mission.durationSeconds)
  ? formatDuration(Math.floor(mission.durationSeconds / 60), mission.durationSeconds)
  : hasMeasurement(mission.durationMinutes) ? formatDuration(mission.durationMinutes) : "ไม่มีข้อมูล";

function paginationItems(current, total) {
  const pages = total <= 5 ? Array.from({ length: total }, (_, i) => i + 1)
    : current <= 3 ? [1, 2, 3, 4, total]
    : current >= total - 2 ? [1, total - 3, total - 2, total - 1, total]
    : [1, current - 1, current, current + 1, total];
  return pages.flatMap((number, index) => index && number - pages[index - 1] > 1 ? [`gap-${number}`, number] : [number]);
}

function History() {
  const [simulationHistory, setSimulationHistory] = useState(loadSimulationHistory);
  useEffect(() => {
    const reload = () => setSimulationHistory(loadSimulationHistory());
    window.addEventListener('boat-simulation-history', reload);
    window.addEventListener('storage', reload);
    return () => { window.removeEventListener('boat-simulation-history', reload); window.removeEventListener('storage', reload); };
  }, []);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [range, setRange] = useState({ start: "", end: "", status: "" });
  const [filterError, setFilterError] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [page, setPage] = useState(1);
  const [listStatus, setListStatus] = useState("");
  const allMissions = [...simulationHistory.records, ...mockMissionHistory].sort((a, b) => b.date.localeCompare(a.date) || b.startTime.localeCompare(a.startTime));
  const missions = allMissions.filter(mission =>
    (!range.start || mission.date >= range.start) && (!range.end || mission.date <= range.end) && (!range.status || mission.status === range.status)
  );
  const completedCount = missions.filter(mission => mission.status === "COMPLETED").length;
  const unsuccessfulCount = missions.filter(mission => unsuccessfulStatuses.has(mission.status)).length;
  const finishedCount = completedCount + unsuccessfulCount;
  const successRate = finishedCount ? `${(completedCount / finishedCount * 100).toFixed(1)}%` : "—";
  const areaRecords = missions.filter(mission => mission.source !== "simulation" && hasMeasurement(mission.areaRai));
  const durationRecords = missions.filter(mission => hasMeasurement(mission.durationSeconds) || hasMeasurement(mission.durationMinutes));
  const distanceRecords = missions.filter(mission => hasMeasurement(mission.distanceKm));
  const totalArea = areaRecords.reduce((sum, mission) => sum + mission.areaRai, 0);
  const totalSeconds = durationRecords.reduce((sum, mission) => sum + (hasMeasurement(mission.durationSeconds) ? mission.durationSeconds : mission.durationMinutes * 60), 0);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const totalDistance = distanceRecords.reduce((sum, mission) => sum + mission.distanceKm, 0);
  const tabCounts = historyTabs.map(tab => tab.value ? missions.filter(mission => mission.status === tab.value).length : missions.length);
  const tableMissions = missions.filter(mission => !listStatus || mission.status === listStatus);
  const pageCount = Math.max(1, Math.ceil(tableMissions.length / PAGE_SIZE));
  const pageStart = (page - 1) * PAGE_SIZE;
  const visibleMissions = tableMissions.slice(pageStart, pageStart + PAGE_SIZE);

  function selectTab(status) {
    setListStatus(status);
    setPage(1);
    setExpandedId(null);
  }

  function navigateTabs(event, index) {
    let next;
    if (event.key === "ArrowRight") next = (index + 1) % historyTabs.length;
    else if (event.key === "ArrowLeft") next = (index + historyTabs.length - 1) % historyTabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = historyTabs.length - 1;
    else return;
    event.preventDefault();
    selectTab(historyTabs[next].value);
    event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[next].focus();
  }

  function changePage(nextPage) {
    setPage(nextPage);
    setExpandedId(null);
  }

  function applyFilter(event) {
    event.preventDefault();
    if (startDate && endDate && startDate > endDate) {
      setFilterError("วันที่เริ่มต้นต้องไม่อยู่หลังวันที่สิ้นสุด");
      return;
    }
    setFilterError("");
    setExpandedId(null);
    setPage(1);
    setRange({ start: startDate, end: endDate, status: statusFilter });
  }

  function resetFilter() {
    setListStatus("");
    setStartDate("");
    setEndDate("");
    setStatusFilter("");
    setRange({ start: "", end: "", status: "" });
    setFilterError("");
    setExpandedId(null);
    setPage(1);
  }
  return (
    <>
      <div className="history-content">
        <p className="history-description">ตรวจสอบผลภารกิจและข้อมูลการพ่นยาย้อนหลัง เลือกช่วงวันที่และสถานะที่ต้องการ</p>
        <p className="history-demo-notice"><Icon icon="mdi:information-outline" aria-hidden="true" /> ข้อมูลตัวอย่างสมมติ {mockMissionHistory.length} ภารกิจ และผลทดลอง Teach & Repeat {simulationHistory.records.length} ภารกิจ ยังไม่ได้เชื่อมฐานข้อมูลหรือผลจากเรือจริง</p>
        {simulationHistory.error && <p role="alert">{simulationHistory.error}</p>}
        <section className="history-summary" aria-label="ภาพรวมผลภารกิจ">
          <div className="history-card metric-missions"><h3>ภารกิจทั้งหมด</h3><p>{missions.length}<small>ภารกิจ</small></p><span>ตามตัวกรองที่เลือก</span></div>
          <div className="history-card metric-completed"><h3>ภารกิจสำเร็จ</h3><p>{completedCount}<small>ภารกิจ</small></p><span>ดำเนินการเสร็จสมบูรณ์</span></div>
          <div className="history-card metric-unsuccessful"><h3>ภารกิจไม่สำเร็จ</h3><p>{unsuccessfulCount}<small>ภารกิจ</small></p><span>หยุดก่อนจบหรือหยุดฉุกเฉิน</span></div>
          <div className="history-card metric-rate"><h3>อัตราความสำเร็จ</h3><p>{successRate}</p><span>จากภารกิจที่สิ้นสุดแล้ว {finishedCount} ภารกิจ</span></div>
        </section>
        <form className="history-filter" onSubmit={applyFilter}>
          <h2 className="history-filter-title">ค้นหาและกรองข้อมูล</h2>
          <div className="date-range">
            <DatePicker label="วันที่เริ่มต้น" value={startDate} onChange={next => {
              setStartDate(next);
              if (next && endDate && next > endDate) setEndDate("");
            }} />
            <DatePicker label="วันที่สิ้นสุด" value={endDate} rangeStart={startDate} minDate={startDate} onChange={setEndDate} />
            <label className="date-box status-filter"><span id="history-status-label">สถานะภารกิจ</span><select aria-labelledby="history-status-label" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">ทุกสถานะ</option>{Object.entries(missionStatuses).map(([value, status]) => <option key={value} value={value}>{status.label}</option>)}</select></label>
            <div className="history-filter-actions">
            <button className="filter-button" type="submit"><Icon icon="lucide:search" aria-hidden="true" />ค้นหา</button>
            <button className="history-reset-button" type="button" onClick={resetFilter}>ล้างตัวกรอง</button>
            </div>
          </div>
          {filterError && <p className="history-filter-error" role="alert">{filterError}</p>}
        </form>

        <section className="history-work-stats" aria-labelledby="history-stats-title">
          <h2 id="history-stats-title">สถิติการทำงานตามช่วงวันที่</h2>
          <div className="history-stats-values">
            <div><h3>พื้นที่รวม</h3><p>{areaRecords.length ? `${totalArea.toFixed(2)} ไร่` : "ไม่มีข้อมูล"}</p></div>
            <div><h3>เวลาใช้งานรวม</h3><p>{durationRecords.length ? formatDuration(totalMinutes, missions.some(mission => mission.source === 'simulation') ? totalSeconds : undefined) : "ไม่มีข้อมูล"}</p></div>
            <div><h3>ระยะทางรวม</h3><p>{distanceRecords.length ? `${totalDistance.toFixed(2)} กม.` : "ไม่มีข้อมูล"}</p></div>
          </div>
          <p className="history-stats-note">รวมจากข้อมูลที่บันทึกของรายการหลังกรอง · พื้นที่อาจซ้ำกันระหว่างภารกิจ ไม่ใช่พื้นที่สวนที่ไม่ซ้ำกัน · ไม่รวมค่าที่ไม่มีข้อมูล</p>
        </section>
        <section className="history-list" aria-labelledby="history-list-title">
          <div className="history-list-heading">
          <div className="history-list-title-group"><h2 id="history-list-title">รายการภารกิจย้อนหลัง</h2><span role="status">พบ {tableMissions.length} รายการ</span></div>
          <div className="history-status-tabs" role="tablist" aria-label="สถานะรายการประวัติภารกิจ">
            {historyTabs.map((tab, index) => <button key={tab.value} type="button" role="tab" id={`history-tab-${tab.value || "all"}`} aria-selected={listStatus === tab.value} aria-controls="history-results" tabIndex={listStatus === tab.value ? 0 : -1} onClick={() => selectTab(tab.value)} onKeyDown={event => navigateTabs(event, index)}><span className="history-tab-label">{tab.label} <span className="history-tab-count">({tabCounts[index]})</span></span></button>)}
          </div>
          </div>
          <div id="history-results" role="tabpanel" aria-labelledby={`history-tab-${listStatus || "all"}`}>
          <div className="history-table-scroll">
            <table className="history-table">
              <thead><tr><th scope="col">ภารกิจ</th><th scope="col">วันที่</th><th scope="col">เริ่ม / สิ้นสุด</th><th scope="col">ระยะเวลา</th><th scope="col">สถานะ</th><th scope="col">พื้นที่ที่ทำได้</th><th scope="col">ระยะทาง</th><th scope="col">รายละเอียด</th></tr></thead>
              <tbody>
                {visibleMissions.map(mission => {
                  const status = missionStatuses[mission.status] || { label: "ยังไม่สิ้นสุด", className: "pending" };
                  const expanded = expandedId === mission.id;
                  return <React.Fragment key={mission.id}>
                    <tr>
                      <th scope="row"><span className="history-mission-name">{mission.name}</span><small>{mission.id}</small></th>
                      <td data-label="วันที่">{formatDate(mission.date)}</td>
                      <td data-label="เริ่ม / สิ้นสุด">{mission.startTime}–{mission.endTime} น.</td>
                      <td data-label="ระยะเวลา">{missionDuration(mission)}</td>
                      <td data-label="สถานะ"><span className={`history-status ${status.className}`}>{status.label}</span></td>
                      <td data-label="พื้นที่ที่ทำได้">{mission.source === 'simulation' ? 'ยังไม่ได้คำนวณ' : measurementText(mission.areaRai, "ไร่")}</td>
                      <td data-label="ระยะทาง">{measurementText(mission.distanceKm, "กม.")}</td>
                      <td className="history-row-action"><button className="history-detail-button" type="button" aria-label={`${expanded ? "ซ่อน" : "ดู"}รายละเอียด ${mission.id}`} aria-expanded={expanded} aria-controls={`history-detail-${mission.id}`} onClick={() => setExpandedId(expanded ? null : mission.id)}>{expanded ? "ซ่อนรายละเอียด" : "ดูรายละเอียด"}</button></td>
                    </tr>
                    {expanded && <tr className="history-detail-row" id={`history-detail-${mission.id}`}><td colSpan="8">
                      <div className="history-detail-grid">
                        <div><h3>ผลการทำงาน</h3><p>เวลาทำงาน: {missionDuration(mission)}</p><p>พื้นที่ตามแผน: {mission.source === 'simulation' ? 'ยังไม่ได้คำนวณ' : measurementText(mission.plannedArea, "ไร่")}</p><p>พื้นที่ที่ทำได้: {mission.source === 'simulation' ? 'ยังไม่ได้คำนวณ' : measurementText(mission.areaRai, "ไร่")}</p></div>
                        <div><h3>ข้อมูลน้ำยาตัวอย่าง</h3>{mission.chemicals.length ? <ul>{mission.chemicals.map(chemical => <li key={chemical.name}>{chemical.name}: {chemical.quantity.toLocaleString("th-TH")} {chemical.unit}</li>)}</ul> : <p>ไม่ได้ใช้น้ำยาในภารกิจนี้</p>}</div>
                        <div><h3>หมายเหตุสมมติ</h3><p>{mission.notes}</p></div>
                      </div>
                    </td></tr>}
                  </React.Fragment>;
                })}
                {tableMissions.length === 0 && <tr><td className="history-empty" colSpan="8">{listStatus ? `ไม่พบภารกิจ${missionStatuses[listStatus].label}ในช่วงวันที่เลือก` : "ไม่พบภารกิจในช่วงวันที่เลือก ลองเปลี่ยนช่วงวันที่หรือล้างตัวกรอง"}</td></tr>}
              </tbody>
            </table>
          </div>
          <footer className="history-table-footer">
            <p className="history-page-range" aria-live="polite">แสดง {tableMissions.length ? pageStart + 1 : 0}–{Math.min(pageStart + PAGE_SIZE, tableMissions.length)} จากทั้งหมด {tableMissions.length} ภารกิจ</p>
            <nav className="history-pagination" aria-label="เปลี่ยนหน้าประวัติ">
              <button type="button" aria-label="ก่อนหน้า" title="ก่อนหน้า" disabled={page === 1} onClick={() => changePage(page - 1)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
              </button>
              <div className="history-page-numbers">
                {paginationItems(page, pageCount).map(item => typeof item === "number"
                  ? <button key={item} type="button" aria-label={`หน้าที่ ${item}`} aria-current={page === item ? "page" : undefined} disabled={tableMissions.length === 0} onClick={() => changePage(item)}>{item}</button>
                  : <span key={item} className="history-page-gap" aria-hidden="true">…</span>)}
              </div>
              <span className="history-mobile-page">หน้า {page} / {pageCount}</span>
              <button type="button" aria-label="ถัดไป" title="ถัดไป" disabled={page >= pageCount} onClick={() => changePage(page + 1)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m10 6 6 6-6 6" /></svg>
              </button>
            </nav>
          </footer>
          </div>
        </section>
      </div>
    </>
  );
}

export default History;
