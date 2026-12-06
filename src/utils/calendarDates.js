export const toBuddhistYear = year => Number(year) + 543;
export const toGregorianYear = year => Number(year) - 543;
export const toISODate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const fromISODate = value => value ? new Date(`${value}T00:00:00`) : new Date();
export const thaiShortDate = value => value ? fromISODate(value).toLocaleDateString("th-TH-u-ca-buddhist", { day: "numeric", month: "short", year: "numeric" }) : "เลือกวันที่";
export const thaiFullDate = date => date.toLocaleDateString("th-TH-u-ca-buddhist", { dateStyle: "full" });
