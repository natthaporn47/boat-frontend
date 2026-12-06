import { fireEvent, render, screen, within } from "@testing-library/react";
import History from "./History";
import { mockMissionHistory } from "../data/mockMissionHistory";
import { openCalendarAt, selectCalendarDate } from "../testUtils/calendar";

jest.mock("@iconify/react", () => ({ Icon: () => null }));

test("status tabs count all filtered records, reset pagination and preserve summary and details", () => {
  render(<History />);
  expect(screen.getByRole("tab", { name: "ทั้งหมด (24)" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tab", { name: "สำเร็จ (17)" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "หยุดก่อนจบ (4)" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "หยุดฉุกเฉิน (3)" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "หน้าที่ 3" }));
  fireEvent.click(screen.getByRole("tab", { name: "สำเร็จ (17)" }));
  expect(screen.getByText("แสดง 1–10 จากทั้งหมด 17 ภารกิจ")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "ภารกิจทั้งหมด" }).parentElement).toHaveTextContent("24");
  fireEvent.click(screen.getByRole("button", { name: "ดูรายละเอียด DEMO-024" }));
  expect(screen.getByText("น้ำยาจำลอง A: 16 ลิตร")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "ถัดไป" }));
  expect(screen.getByText("แสดง 11–17 จากทั้งหมด 17 ภารกิจ")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "หยุดก่อนจบ (4)" }));
  expect(screen.getByText("แสดง 1–4 จากทั้งหมด 4 ภารกิจ")).toBeInTheDocument();
  expect(screen.queryByText("น้ำยาจำลอง A: 16 ลิตร")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "ก่อนหน้า" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "ถัดไป" })).toBeDisabled();
});

test("date and status filters update tab counts, with a specific empty state and keyboard selection", () => {
  render(<History />);
  filterDates("2026-11-03", "2026-11-03");
  expect(screen.getByRole("tab", { name: "ทั้งหมด (2)" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "สำเร็จ (1)" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "หยุดก่อนจบ (1)" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "หยุดฉุกเฉิน (0)" }));
  expect(screen.getByText("ไม่พบภารกิจหยุดฉุกเฉินในช่วงวันที่เลือก")).toBeInTheDocument();
  expect(screen.getByText("แสดง 0–0 จากทั้งหมด 0 ภารกิจ")).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole("tab", { name: "หยุดฉุกเฉิน (0)" }), { key: "Home" });
  expect(screen.getByRole("tab", { name: "ทั้งหมด (2)" })).toHaveFocus();
  fireEvent.keyDown(document.activeElement, { key: "ArrowRight" });
  expect(screen.getByRole("tab", { name: "สำเร็จ (1)" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("status")).toHaveTextContent("พบ 1 รายการ");
  fireEvent.change(screen.getByLabelText("สถานะภารกิจ"), { target: { value: "STOPPED" } });
  fireEvent.click(screen.getByRole("button", { name: "ค้นหา" }));
  expect(screen.getByRole("tab", { name: "ทั้งหมด (1)" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "สำเร็จ (0)" })).toHaveAttribute("aria-selected", "true");
  fireEvent.click(screen.getByRole("tab", { name: "หยุดก่อนจบ (1)" }));
  expect(screen.getByText("DEMO-022")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "ล้างตัวกรอง" }));
  expect(screen.getByRole("tab", { name: "ทั้งหมด (24)" })).toHaveAttribute("aria-selected", "true");
});

function filterDates(start, end) {
  selectCalendarDate("วันที่เริ่มต้น", start);
  selectCalendarDate("วันที่สิ้นสุด", end);
  fireEvent.click(screen.getByRole("button", { name: "ค้นหา" }));
}

test("filters both boundaries inclusively and recalculates summaries from visible missions", () => {
  render(<History />);
  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(11);
  filterDates("2026-11-03", "2026-11-03");
  expect(screen.getByRole("status")).toHaveTextContent("พบ 2 รายการ");
  expect(screen.getByText("ทดสอบเส้นทางร่องสวนฝั่งเหนือ")).toBeInTheDocument();
  expect(screen.getByText("พ่นยาแปลงส้มโอ B")).toBeInTheDocument();
  expect(screen.queryByText("DEMO-024")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "พื้นที่รวม" }).parentElement).toHaveTextContent("7.80 ไร่");
  expect(screen.getByRole("heading", { name: "เวลาใช้งานรวม" }).parentElement).toHaveTextContent("1 ชม. 4 นาที");
  fireEvent.click(screen.getByRole("button", { name: "ล้างตัวกรอง" }));
  expect(screen.getByRole("status")).toHaveTextContent("พบ 24 รายการ");
});

test("paginates 10, 10, and 4 missions and resets the page when filtering", () => {
  render(<History />);
  expect(screen.getByRole("button", { name: "ก่อนหน้า" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "ดูรายละเอียด DEMO-024" }));
  fireEvent.click(screen.getByRole("button", { name: "ถัดไป" }));
  expect(screen.getByText("แสดง 11–20 จากทั้งหมด 24 ภารกิจ")).toBeInTheDocument();
  expect(screen.queryByText("DEMO-024")).not.toBeInTheDocument();
  expect(screen.queryByText("น้ำยาจำลอง A: 16 ลิตร")).not.toBeInTheDocument();
  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(11);
  expect(screen.getByRole("heading", { name: "ภารกิจทั้งหมด" }).parentElement).toHaveTextContent("24");
  fireEvent.click(screen.getByRole("button", { name: "หน้าที่ 3" }));
  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(5);
  expect(screen.getByRole("button", { name: "ถัดไป" })).toBeDisabled();
  expect(screen.getByText("แสดง 21–24 จากทั้งหมด 24 ภารกิจ")).toBeInTheDocument();
  filterDates("2026-11-03", "2026-11-03");
  expect(screen.getByRole("button", { name: "หน้าที่ 1" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByText("แสดง 1–2 จากทั้งหมด 2 ภารกิจ")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "ถัดไป" })).toBeDisabled();
});

test("opens different details for spraying and survey missions", () => {
  render(<History />);
  fireEvent.click(screen.getByRole("button", { name: "ดูรายละเอียด DEMO-024" }));
  expect(screen.getByText("น้ำยาจำลอง A: 16 ลิตร")).toBeInTheDocument();
  expect(screen.getByText("น้ำยาจำลอง B: 2,000 มิลลิลิตร")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "ดูรายละเอียด DEMO-023" }));
  expect(screen.queryByText("น้ำยาจำลอง A: 16 ลิตร")).not.toBeInTheDocument();
  expect(screen.getByText("ไม่ได้ใช้น้ำยาในภารกิจนี้")).toBeInTheDocument();
});

test("combines date and status filters, resets pagination and restores all records", () => {
  render(<History />);
  fireEvent.click(screen.getByRole("button", { name: "หน้าที่ 3" }));
  fireEvent.change(screen.getByLabelText("สถานะภารกิจ"), { target: { value: "STOPPED" } });
  // The selection is a draft until the filter form is submitted.
  expect(screen.getByRole("status")).toHaveTextContent("พบ 24 รายการ");
  filterDates("2026-11-03", "2026-11-03");
  expect(screen.getByRole("status")).toHaveTextContent("พบ 1 รายการ");
  expect(screen.getByText("DEMO-022")).toBeInTheDocument();
  expect(screen.queryByText("DEMO-023")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "หน้าที่ 1" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("heading", { name: "ระยะทางรวม" }).parentElement).toHaveTextContent("1.82 กม.");
  fireEvent.click(screen.getByRole("button", { name: "ล้างตัวกรอง" }));
  expect(screen.getByLabelText("สถานะภารกิจ")).toHaveValue("");
  expect(screen.getByRole("status")).toHaveTextContent("พบ 24 รายการ");
});

test("prevents an inverted range and handles dates without records", () => {
  render(<History />);
  selectCalendarDate("วันที่เริ่มต้น", "2026-11-04");
  const calendar = openCalendarAt("วันที่สิ้นสุด", "2026-10-13");
  expect(calendar.querySelector('[data-date="2026-10-13"]')).toBeDisabled();
  fireEvent.keyDown(document.activeElement, { key: "Escape" });
  expect(screen.getByRole("status")).toHaveTextContent("พบ 24 รายการ");
  filterDates("2026-01-01", "2026-01-31");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("พบ 0 รายการ");
  expect(screen.getByText(/ไม่พบภารกิจในช่วงวันที่เลือก/)).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "พื้นที่รวม" }).parentElement).toHaveTextContent("ไม่มีข้อมูล");
  expect(screen.getByRole("heading", { name: "อัตราความสำเร็จ" }).parentElement).toHaveTextContent("—");
});

test("summarizes all filtered outcomes before pagination and filters by status without a text search", () => {
  render(<History />);
  const metric = name => screen.getByRole("heading", { name, exact: true }).parentElement;
  expect(metric("ภารกิจทั้งหมด")).toHaveTextContent("24");
  expect(metric("ภารกิจสำเร็จ")).toHaveTextContent("17");
  expect(metric("ภารกิจไม่สำเร็จ")).toHaveTextContent("7");
  expect(metric("อัตราความสำเร็จ")).toHaveTextContent("70.8%");
  fireEvent.click(screen.getByRole("button", { name: "หน้าที่ 3" }));
  expect(metric("อัตราความสำเร็จ")).toHaveTextContent("70.8%");
  expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("สถานะภารกิจ"), { target: { value: "EMERGENCY_STOP" } });
  expect(screen.getByRole("status")).toHaveTextContent("พบ 24 รายการ");
  fireEvent.click(screen.getByRole("button", { name: "ค้นหา" }));
  expect(screen.getByRole("status")).toHaveTextContent("พบ 3 รายการ");
  expect(metric("ภารกิจไม่สำเร็จ")).toHaveTextContent("3");
  expect(metric("อัตราความสำเร็จ")).toHaveTextContent("0.0%");
  fireEvent.click(screen.getByRole("button", { name: "ล้างตัวกรอง" }));
  expect(screen.getByLabelText("สถานะภารกิจ")).toHaveValue("");
  expect(screen.getByRole("status")).toHaveTextContent("พบ 24 รายการ");
});

test("does not count unfinished missions as failures or include them in the success-rate denominator", () => {
  const originalLength = mockMissionHistory.length;
  try {
    mockMissionHistory.push(...["RUNNING", "PENDING"].map((status, index) => ({ ...mockMissionHistory[0], id: `OPEN-${index}`, name: "ภารกิจยังไม่สิ้นสุด", date: "2026-12-01", status })));
    render(<History />);
    const metric = name => screen.getByRole("heading", { name, exact: true }).parentElement;
    expect(metric("ภารกิจทั้งหมด")).toHaveTextContent("26");
    expect(metric("ภารกิจไม่สำเร็จ")).toHaveTextContent("7");
    expect(metric("อัตราความสำเร็จ")).toHaveTextContent("70.8%");
    filterDates("2026-12-01", "2026-12-01");
    expect(metric("ภารกิจทั้งหมด")).toHaveTextContent("2");
    expect(metric("ภารกิจไม่สำเร็จ")).toHaveTextContent("0");
    expect(metric("อัตราความสำเร็จ")).toHaveTextContent("—");
  } finally { mockMissionHistory.length = originalLength; }
});

test("does not invent totals for missing measurements or the uncalculated simulation area", () => {
  const originalLength = mockMissionHistory.length;
  try {
    mockMissionHistory.push({ ...mockMissionHistory[0], id: "UNKNOWN-MEASUREMENTS", date: "2026-12-02", source: "simulation", areaRai: 0, durationMinutes: null, durationSeconds: null, distanceKm: null });
    render(<History />);
    filterDates("2026-12-02", "2026-12-02");
    for (const name of ["พื้นที่รวม", "เวลาใช้งานรวม", "ระยะทางรวม"]) {
      expect(screen.getByRole("heading", { name, exact: true }).parentElement).toHaveTextContent("ไม่มีข้อมูล");
    }
  } finally { mockMissionHistory.length = originalLength; }
});


test("keeps navigation inside the history container and limits page links for many records", () => {
  const originalLength = mockMissionHistory.length;
  try {
    mockMissionHistory.push(...Array.from({ length: 100 }, (_, index) => ({ ...mockMissionHistory[0], id: `EXTRA-${index}` })));
    render(<History />);
    const list = screen.getByRole("region", { name: "รายการภารกิจย้อนหลัง" });
    const pagination = within(list).getByRole("navigation", { name: "เปลี่ยนหน้าประวัติ" });
    expect(within(list).getByText("แสดง 1–10 จากทั้งหมด 124 ภารกิจ")).toBeInTheDocument();
    expect(within(pagination).getAllByRole("button").length).toBeLessThanOrEqual(7);
    fireEvent.click(within(pagination).getByRole("button", { name: "หน้าที่ 13" }));
    expect(within(list).getByText("แสดง 121–124 จากทั้งหมด 124 ภารกิจ")).toBeInTheDocument();
    expect(within(pagination).getByRole("button", { name: "ถัดไป" })).toBeDisabled();
    expect(within(pagination).getByRole("button", { name: "ก่อนหน้า" })).not.toBeDisabled();
  } finally {
    mockMissionHistory.length = originalLength;
  }
});


test("moving the start past an existing end resets the end without changing applied results", () => {
  render(<History />);
  filterDates("2026-11-03", "2026-11-03");
  selectCalendarDate("วันที่เริ่มต้น", "2026-11-04");
  expect(screen.getByLabelText("วันที่สิ้นสุด")).toHaveValue("");
  expect(screen.getByRole("status")).toHaveTextContent("พบ 2 รายการ");
});
