# Stage 4 Specification — PHC Supervisor Triage & Report Export

## 1. Objective
Build the **PHC Supervisor (ANM / Medical Officer)** view for multi-worker oversight, hospital referral escalation, and one-tap PHC report export.

## 2. Deliverables
1. **PHC Supervisor Tabs (`app/(supervisor)/`):**
   - **Tab 1 — High-Risk Triage Queue (`triage.tsx`):**
     - Top KPI summary strip: `Total Visits`, `High-Risk Pending`, `Escalated to PHC`, `Completed Follow-Ups`.
     - Priority-sorted list across all ASHA workers (`high` risk at top), displaying patient details, ASHA worker name, ward, triggered clinical rules, and raw transcript expandable drawer.
     - Action controls: **"Escalate to PHC Referral"** (sets `followUpStatus = "escalated_to_phc"` + supervisor note input) or **"Resolve Case"**.
   - **Tab 2 — Ward & Category Analytics (`overview.tsx`):**
     - Breakdown by category (`Pregnancy ANC`, `Child Vaccination`, `General Vitals`) and by Ward/ASHA Worker showing high-risk case counts.
   - **Tab 3 — PHC Report Export (`export.tsx`):**
     - Filter by `All Records` or `High-Risk Only`.
     - Generate a formatted CSV file (`asha_phc_report_YYYY-MM-DD.csv`) via `expo-file-system` and launch the native OS share sheet via `expo-sharing` (with a fallback copy-to-clipboard / preview modal on web).