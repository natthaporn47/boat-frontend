import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import DatePicker from "./DatePicker";
import { openCalendarAt } from "../testUtils/calendar";
import { toBuddhistYear, toGregorianYear } from "../utils/calendarDates";

jest.mock("@iconify/react", () => ({ Icon: () => null }));

function chooseOption(label, option) {
  fireEvent.click(screen.getByRole("button", { name: label, exact: true }));
  fireEvent.click(screen.getByRole("button", { name: option, exact: true }));
}

function Example() {
  const [value, setValue] = useState("2024-02-28");
  return <DatePicker label="วันที่เริ่มต้น" value={value} onChange={setValue} />;
}

function RangeExample() {
  const [start, setStart] = useState("2026-11-03");
  const [end, setEnd] = useState("2026-11-06");
  return <><DatePicker label="วันที่เริ่มต้น" value={start} onChange={setStart} rangeStart={start} rangeEnd={end} rangeRole="start" />
    <DatePicker label="วันที่สิ้นสุด" value={end} onChange={setEnd} rangeStart={start} rangeEnd={end} rangeRole="end" minDate={start} /></>;
}

function CombinedRangeExample() {
  const [range, setRange] = useState({ start: "2026-10-03", end: "2026-10-08" });
  return <DatePicker label="ช่วงวันที่" rangeStart={range.start} rangeEnd={range.end} onRangeChange={setRange} />;
}

test("selects a range in one calendar, highlights both ends and rejects earlier end dates", () => {
  render(<CombinedRangeExample />);
  const calendar = openCalendarAt("ช่วงวันที่", "2026-10-03");
  expect(calendar.querySelector('[data-date="2026-10-05"]')).toHaveAttribute("data-in-range", "true");
  fireEvent.click(calendar.querySelector('[data-date="2026-10-04"]'));
  expect(screen.getByText("เลือกวันที่สิ้นสุด")).toBeInTheDocument();
  expect(calendar.querySelector('[data-date="2026-10-03"]')).toBeDisabled();
  fireEvent.click(calendar.querySelector('[data-date="2026-10-08"]'));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByLabelText("ช่วงวันที่")).toHaveTextContent("4 ต.ค. 2569 – 8 ต.ค. 2569");
  fireEvent.click(screen.getByLabelText("ช่วงวันที่"));
  const reopened = screen.getByRole("dialog");
  expect(reopened.querySelector('[data-date="2026-10-04"]')).toHaveAttribute("aria-pressed", "true");
  expect(reopened.querySelector('[data-date="2026-10-08"]')).toHaveAttribute("aria-pressed", "true");
});

test("displays Buddhist years and selects a leap day immediately with no extra controls", () => {
  render(<Example />);
  expect(toBuddhistYear(2026)).toBe(2569);
  expect(toGregorianYear(2569)).toBe(2026);
  expect(screen.getByLabelText("วันที่เริ่มต้น")).toHaveTextContent("28 ก.พ. 2567");
  const calendar = openCalendarAt("วันที่เริ่มต้น", "2024-02-29");
  fireEvent.click(calendar.querySelector('[data-date="2024-02-29"]'));
  expect(screen.getByLabelText("วันที่เริ่มต้น")).toHaveValue("2024-02-29");
  expect(screen.getByLabelText("วันที่เริ่มต้น")).toHaveTextContent("29 ก.พ. 2567");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("changes month with arrows and supports keyboard day navigation", () => {
  render(<Example />);
  const calendar = openCalendarAt("วันที่เริ่มต้น", "2024-03-03");
  fireEvent.keyDown(calendar.querySelector('[data-date="2024-03-03"]'), { key: "ArrowRight" });
  expect(document.activeElement).toHaveAttribute("data-date", "2024-03-04");
  fireEvent.click(document.activeElement);
  expect(screen.getByLabelText("วันที่เริ่มต้น")).toHaveValue("2024-03-04");
});

test("chooses Thai months and Buddhist years directly while keeping the stored date unchanged until selection", () => {
  render(<Example />);
  const calendar = openCalendarAt("วันที่เริ่มต้น", "2024-02-28");
  chooseOption("เลือกเดือน", "พฤศจิกายน");
  chooseOption("เลือกปี พ.ศ.", "2569");
  expect(screen.getByLabelText("วันที่เริ่มต้น")).toHaveValue("2024-02-28");
  expect(calendar.querySelector(".calendar-days")).toHaveAttribute("data-year", "2026");
  expect(calendar.querySelector(".calendar-days")).toHaveAttribute("data-month", "10");
  fireEvent.click(calendar.querySelector('[data-date="2026-11-06"]'));
  expect(screen.getByLabelText("วันที่เริ่มต้น")).toHaveValue("2026-11-06");
  expect(screen.getByLabelText("วันที่เริ่มต้น")).toHaveTextContent("6 พ.ย. 2569");
});

test("month and year selection preserves the minimum end date", () => {
  render(<RangeExample />);
  fireEvent.click(screen.getByLabelText("วันที่สิ้นสุด"));
  chooseOption("เลือกปี พ.ศ.", "2568");
  const calendar = screen.getByRole("dialog");
  expect(calendar.querySelector('[data-date="2025-11-06"]')).toBeDisabled();
  chooseOption("เลือกปี พ.ศ.", "2569");
  expect(calendar.querySelector('[data-date="2026-11-02"]')).toBeDisabled();
  expect(calendar.querySelector('[data-date="2026-11-03"]')).not.toBeDisabled();
});

test("browses year groups without a native dropdown and leaves an empty date unselected", () => {
  render(<DatePicker label="วันที่เริ่มต้น" value="" onChange={jest.fn()} />);
  fireEvent.click(screen.getByLabelText("วันที่เริ่มต้น"));
  const calendar = screen.getByRole("dialog");
  expect(calendar.querySelector('.calendar-day[aria-pressed="true"]')).toBeNull();
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "เลือกปี พ.ศ." }));
  expect(screen.getByRole("button", { name: "ปีถัดไป" }).closest(".calendar-options-panel")).not.toBeNull();
  expect(calendar.querySelector(".calendar-toolbar .calendar-month-arrow")).toBeNull();
  expect(calendar.querySelector(".calendar-options-title")).toBeNull();
  const first = Number(calendar.querySelector(".calendar-options button").textContent);
  fireEvent.click(screen.getByRole("button", { name: "ปีถัดไป" }));
  expect(Number(calendar.querySelector(".calendar-options button").textContent)).toBe(first + 12);
  fireEvent.click(screen.getByRole("button", { name: "ปีก่อนหน้า" }));
  expect(Number(calendar.querySelector(".calendar-options button").textContent)).toBe(first);
});

test("uses one selected day and prevents choosing an end before the start", () => {
  render(<RangeExample />);
  fireEvent.click(screen.getByLabelText("วันที่สิ้นสุด"));
  const calendar = screen.getByRole("dialog");
  expect(calendar.querySelector('[data-date="2026-11-02"]')).toBeDisabled();
  expect(calendar.querySelector('[data-date="2026-11-03"]')).toHaveAttribute("aria-pressed", "false");
  expect(calendar.querySelector('[data-date="2026-11-06"]')).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(calendar.querySelector('[data-date="2026-11-05"]'));
  expect(screen.getByLabelText("วันที่สิ้นสุด")).toHaveValue("2026-11-05");
});

test("outside click and Escape close the compact calendar without changing the date", () => {
  render(<Example />);
  openCalendarAt("วันที่เริ่มต้น", "2024-02-29");
  expect(screen.queryByRole("button", { name: "ใช้วันที่" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "ล้างค่า" })).not.toBeInTheDocument();
  fireEvent.keyDown(document.activeElement, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByLabelText("วันที่เริ่มต้น")).toHaveValue("2024-02-28");
  fireEvent.click(screen.getByLabelText("วันที่เริ่มต้น"));
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
