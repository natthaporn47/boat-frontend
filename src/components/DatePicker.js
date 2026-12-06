import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@iconify/react";
import { fromISODate, thaiFullDate, thaiShortDate, toBuddhistYear, toISODate } from "../utils/calendarDates";
import "./DatePicker.css";

const months = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const weekdays = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const allowed = (iso, min, max) => (!min || iso >= min) && (!max || iso <= max);

function Chevron({ next = false }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={next ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"} /></svg>;
}

export default function DatePicker({ label, value = "", onChange, rangeStart = "", rangeEnd = "", onRangeChange, minDate = "", maxDate = "" }) {
  const isRange = typeof onRangeChange === "function";
  const [choosingEnd, setChoosingEnd] = useState(false);
  const earliest = isRange && choosingEnd ? rangeStart : minDate;
  const id = useId();
  const trigger = useRef(null);
  const panel = useRef(null);
  const closingTimer = useRef(null);
  const focusPending = useRef(false);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [view, setView] = useState("days");
  const [yearStart, setYearStart] = useState(2020);
  const [month, setMonth] = useState(() => fromISODate(value || minDate || rangeStart));
  const [focusedDate, setFocusedDate] = useState(value);
  const [position, setPosition] = useState({ left: 16, top: 0, width: 320, maxHeight: 440, placement: "below", ready: false });
  const today = toISODate(new Date());
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const years = Array.from({ length: 12 }, (_, index) => yearStart + index);
  const offset = new Date(year, monthIndex, 1).getDay();
  const dayCount = new Date(year, monthIndex + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((offset + dayCount) / 7) * 7 }, (_, i) => i - offset + 1);

  const closeCalendar = useCallback((restoreFocus = true) => {
    setOpen(false);
    setClosing(true);
    clearTimeout(closingTimer.current);
    closingTimer.current = setTimeout(() => setClosing(false), 140);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => () => clearTimeout(closingTimer.current), []);
  useEffect(() => {
    if (!open) return;
    const outside = event => {
      if (!trigger.current?.contains(event.target) && !panel.current?.contains(event.target)) closeCalendar(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open, closeCalendar]);

  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const place = () => {
      const anchor = trigger.current?.getBoundingClientRect();
      const popup = panel.current;
      if (!anchor || !popup) return;
      const viewport = window.visualViewport;
      const viewportWidth = viewport?.width || document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight = viewport?.height || window.innerHeight;
      const offsetLeft = viewport?.offsetLeft || 0;
      const offsetTop = viewport?.offsetTop || 0;
      const width = Math.min(320, viewportWidth - 32);
      const height = popup.scrollHeight + 2;
      const below = viewportHeight + offsetTop - anchor.bottom - 24;
      const above = anchor.top - offsetTop - 24;
      const placement = below >= height || below >= above ? "below" : "above";
      const maxHeight = Math.max(80, placement === "below" ? below : above);
      const next = {
        left: Math.max(offsetLeft + 16, Math.min(anchor.left, offsetLeft + viewportWidth - width - 16)),
        top: placement === "below" ? Math.max(offsetTop + 16, anchor.bottom + 8) : Math.max(offsetTop + 16, anchor.top - Math.min(height, maxHeight) - 8),
        width, maxHeight, placement, ready: true,
      };
      setPosition(previous => Object.keys(next).every(key => previous[key] === next[key]) ? previous : next);
    };
    place();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    observer?.observe(panel.current);
    if (trigger.current) observer?.observe(trigger.current);
    const pageArea = trigger.current?.closest(".page-area");
    if (pageArea) observer?.observe(pageArea);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [open, year, monthIndex, view, yearStart]);

  useEffect(() => {
    if (!open || !position.ready || !focusPending.current) return;
    const target = view === "days" ? panel.current?.querySelector(`[data-date="${focusedDate}"]:not(:disabled)`) : panel.current?.querySelector('.calendar-options [aria-pressed="true"], .calendar-options button');
    (target || panel.current?.querySelector("button"))?.focus({ preventScroll: true });
    focusPending.current = false;
  }, [open, focusedDate, monthIndex, year, position.ready, view, yearStart]);

  function openCalendar() {
    clearTimeout(closingTimer.current);
    const initial = isRange ? rangeStart || today : value && allowed(value, minDate, maxDate) ? value : minDate || rangeStart || today;
    setChoosingEnd(false);
    setView("days");
    setMonth(fromISODate(initial));
    setFocusedDate(initial);
    setClosing(false);
    setPosition(previous => ({ ...previous, ready: false }));
    focusPending.current = true;
    setOpen(true);
  }

  function showMonth(next) {
    setView("days");
    const first = toISODate(new Date(next.getFullYear(), next.getMonth(), 1));
    const last = toISODate(new Date(next.getFullYear(), next.getMonth() + 1, 0));
    const focus = value >= first && value <= last ? value : earliest > first && earliest <= last ? earliest : first;
    setMonth(next);
    setFocusedDate(focus);
    focusPending.current = true;
  }

  function toggleView(next) {
    setView(view === next ? "days" : next);
    if (next === "years") setYearStart(year - 5);
    focusPending.current = true;
  }

  function moveDay(event, date) {
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let next;
    if (event.key in steps) next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + steps[event.key]);
    else if (event.key === "Home") next = new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay());
    else if (event.key === "End") next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 6 - date.getDay());
    else return;
    event.preventDefault();
    if (!allowed(toISODate(next), earliest, maxDate)) return;
    setMonth(next);
    setFocusedDate(toISODate(next));
    focusPending.current = true;
  }

  const popup = (open || closing) && <div ref={panel} id={`${id}-calendar`} role="dialog" aria-label={`ปฏิทิน ${label}`} aria-hidden={!open} inert={!open}
    className={`date-calendar${isRange ? " date-calendar-range" : ""}`} data-placement={position.placement} data-closing={closing}
    style={{ left: position.left, top: position.top, width: position.width, maxHeight: position.maxHeight, visibility: position.ready ? undefined : "hidden" }}
    onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); closeCalendar(); } }}>
    <div className="calendar-toolbar">
      {view !== "years" ? <button type="button" className="calendar-month-arrow" aria-label="เดือนก่อนหน้า" onClick={() => showMonth(new Date(year, monthIndex - 1, 1))}><Chevron /></button> : <span aria-hidden="true" />}
      <div className="calendar-heading">
        <button type="button" className="calendar-select-trigger calendar-month-select" aria-label="เลือกเดือน" aria-expanded={view === "months"} aria-controls={`${id}-options`} onClick={() => toggleView("months")}>{months[monthIndex]}<span aria-hidden="true">▾</span></button>
        <button type="button" className="calendar-select-trigger calendar-year-select" aria-label="เลือกปี พ.ศ." aria-expanded={view === "years"} aria-controls={`${id}-options`} onClick={() => toggleView("years")}>{toBuddhistYear(year)}<span aria-hidden="true">▾</span></button>
      </div>
      {view !== "years" ? <button type="button" className="calendar-month-arrow" aria-label="เดือนถัดไป" onClick={() => showMonth(new Date(year, monthIndex + 1, 1))}><Chevron next /></button> : <span aria-hidden="true" />}
    </div>
    {view !== "days" ? <div className="calendar-options-panel" id={`${id}-options`}>
      {view === "years" ? <div className="calendar-year-toolbar">
        <button type="button" className="calendar-month-arrow" aria-label="ปีก่อนหน้า" onClick={() => setYearStart(previous => previous - 12)}><Chevron /></button>
        <span>เลือกปี พ.ศ.</span>
        <button type="button" className="calendar-month-arrow" aria-label="ปีถัดไป" onClick={() => setYearStart(previous => previous + 12)}><Chevron next /></button>
      </div> : <p className="calendar-options-title">เลือกเดือน</p>}
      <div className="calendar-options" role="group" aria-label={view === "months" ? "รายการเดือน" : "รายการปี พ.ศ."}>
        {view === "months" ? months.map((name, index) => <button key={name} type="button" aria-pressed={index === monthIndex} onClick={() => showMonth(new Date(year, index, 1))}>{name}</button>) : years.map(optionYear => <button key={optionYear} type="button" aria-pressed={optionYear === year} onClick={() => showMonth(new Date(optionYear, monthIndex, 1))}>{toBuddhistYear(optionYear)}</button>)}
      </div>
    </div> : <>
    {isRange && <p className="calendar-selection-hint" aria-live="polite">{choosingEnd ? "เลือกวันที่สิ้นสุด" : "เลือกวันที่เริ่มต้น"}</p>}
    <div className="calendar-weekdays" aria-hidden="true">{weekdays.map(day => <span key={day}>{day}</span>)}</div>
    <div className="calendar-days" data-year={year} data-month={monthIndex} role="group" aria-label={`${months[monthIndex]} ${toBuddhistYear(year)}`}>
      {cells.map((day, index) => {
        if (day < 1 || day > dayCount) return <span key={`blank-${index}`} className="calendar-empty" aria-hidden="true" />;
        const date = new Date(year, monthIndex, day);
        const iso = toISODate(date);
        const start = isRange && iso === rangeStart;
        const end = isRange && iso === rangeEnd;
        const inside = isRange && rangeStart && rangeEnd && iso >= rangeStart && iso <= rangeEnd;
        return <button key={iso} type="button" data-date={iso} data-in-range={inside || undefined} data-range-start={start || undefined} data-range-end={end || undefined} aria-label={thaiFullDate(date)} aria-pressed={isRange ? start || end : value === iso} aria-current={iso === today ? "date" : undefined}
          disabled={!allowed(iso, earliest, maxDate)} tabIndex={iso === focusedDate ? 0 : -1} className="calendar-day"
          onFocus={() => setFocusedDate(iso)} onKeyDown={event => moveDay(event, date)} onClick={() => {
            if (!isRange) { onChange(iso); closeCalendar(); return; }
            if (!choosingEnd) { onRangeChange({ start: iso, end: "" }); setChoosingEnd(true); }
            else { onRangeChange({ start: rangeStart, end: iso }); closeCalendar(); }
          }}><span>{day}</span></button>;
      })}
    </div>
    </>}
  </div>;

  return <div className="date-box date-picker">
    <label htmlFor={id}>{label}</label>
    <button ref={trigger} id={id} type="button" value={isRange ? `${rangeStart}/${rangeEnd}` : value} className={`date-picker-field${open ? " is-open" : ""}${value || rangeStart ? " has-value" : ""}`} aria-label={label}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={`${id}-calendar`} onClick={() => open ? closeCalendar() : openCalendar()}>
      <Icon icon="lets-icons:date-today-duotone-line" aria-hidden="true" />
      <span>{isRange ? rangeStart ? `${thaiShortDate(rangeStart)} – ${rangeEnd ? thaiShortDate(rangeEnd) : "เลือกวันที่สิ้นสุด"}` : "เลือกช่วงวันที่" : thaiShortDate(value)}</span>
      <svg className="date-picker-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button>
    {popup && createPortal(popup, document.body)}
  </div>;
}
