import { SEED_VISIT_RECORDS } from "@/db/seed";
import {
  buildPhcCsvReport,
  escapeCsvCell,
  getPhcReportFilename,
  PHC_CSV_HEADERS,
} from "@/services/csvExport";

describe("csvExport service", () => {
  it("formats report filename as asha_phc_report_YYYY-MM-DD.csv", () => {
    const date = new Date(2026, 11, 12); // Dec 12, 2026
    expect(getPhcReportFilename(date)).toBe("asha_phc_report_2026-12-12.csv");
  });

  it("escapes commas, double quotes, and newlines per RFC 4180", () => {
    expect(escapeCsvCell("plain text")).toBe("plain text");
    expect(escapeCsvCell("Ward 4, Kalwa")).toBe('"Ward 4, Kalwa"');
    expect(escapeCsvCell('Note: "Urgent"')).toBe('"Note: ""Urgent"""');
    expect(escapeCsvCell("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
    expect(escapeCsvCell(null)).toBe("");
  });

  it("builds UTF-8 BOM CSV with all 9 required headers and Devanagari names", () => {
    const csv = buildPhcCsvReport(SEED_VISIT_RECORDS);
    expect(csv.startsWith("\uFEFF")).toBe(true);

    const lines = csv.slice(1).split("\r\n");
    expect(lines).toHaveLength(1 + SEED_VISIT_RECORDS.length);
    expect(lines[0]).toBe(PHC_CSV_HEADERS.join(","));

    expect(csv).toContain("मीरा जाधव (26y)");
    expect(csv).toContain("High BP in Pregnancy (Pre-eclampsia Risk)");
    expect(csv).toContain("HIGH");
  });

  it("supports High-Risk Only filtering cleanly", () => {
    const highOnly = SEED_VISIT_RECORDS.filter((r) => r.riskLevel === "high");
    const csv = buildPhcCsvReport(highOnly);
    const lines = csv.slice(1).split("\r\n");
    expect(lines).toHaveLength(1 + 3);
  });
});
