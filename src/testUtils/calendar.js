import { fireEvent, screen, within } from "@testing-library/react";

export function openCalendarAt(label, iso) {
  const [year, month] = iso.split("-").map(Number);
  if (!screen.queryByRole("dialog", { name: `ปฏิทิน ${label}` })) fireEvent.click(screen.getByRole("button", { name: label, exact: true }));
  const calendar = screen.getByRole("dialog", { name: `ปฏิทิน ${label}` });
  const grid = calendar.querySelector(".calendar-days");
  const difference = (year - Number(grid.dataset.year)) * 12 + month - 1 - Number(grid.dataset.month);
  if (Math.abs(difference) > 1200) throw new Error("Date is outside the test navigation range");
  for (let i = 0; i < Math.abs(difference); i++) fireEvent.click(within(calendar).getByRole("button", { name: difference < 0 ? "เดือนก่อนหน้า" : "เดือนถัดไป", exact: true }));
  return calendar;
}

export function selectCalendarDate(label, iso) {
  const calendar = openCalendarAt(label, iso);
  const day = calendar.querySelector(`[data-date="${iso}"]`);
  if (!day || day.disabled) throw new Error(`Cannot select ${iso}`);
  fireEvent.click(day);
}
