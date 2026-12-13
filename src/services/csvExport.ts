import type { VisitCategory, VisitRecord } from "@/domain/types";

export const PHC_CSV_HEADERS = [
  "Date",
  "Ward",
  "ASHA Worker",
  "Patient",
  "Category",
  "Risk Level",
  "Clinical Flags",
  "Follow-Up Status",
  "Supervisor Notes",
] as const;

export function getPhcReportFilename(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `asha_phc_report_${year}-${month}-${day}.csv`;
}

export function formatCategoryName(category: VisitCategory): string {
  if (category === "pregnancy") return "Pregnancy ANC";
  if (category === "vaccination") return "Child Vaccination";
  return "General Vitals";
}

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildPhcCsvReport(records: VisitRecord[]): string {
  const rows: string[] = [PHC_CSV_HEADERS.map(escapeCsvCell).join(",")];

  for (const record of records) {
    const datePart = record.createdAt.slice(0, 10);
    const patientLabel =
      record.patientAge !== null
        ? `${record.patientName} (${record.patientAge}y)`
        : record.patientName;

    const cells = [
      datePart,
      record.wardOrVillage,
      record.recordedByWorkerName,
      patientLabel,
      formatCategoryName(record.category),
      record.riskLevel.toUpperCase(),
      record.riskFlags.join("; "),
      record.followUpStatus,
      record.supervisorNotes ?? "",
    ];

    rows.push(cells.map(escapeCsvCell).join(","));
  }

  return `\uFEFF${rows.join("\r\n")}`;
}
