# Stage 3 Specification — SQLite Persistence, Role Login & ASHA Worker View

## 1. Objective
Replace ephemeral state with `expo-sqlite`, implement the 1-tap Demo Role Login screen, and build the complete **ASHA Worker** mobile experience.

## 2. Deliverables
1. **`src/db/database.ts` & `src/db/seed.ts`:**
   - Initialize `asha_logbook.db` using `expo-sqlite`.
   - On first run (when `visit_records` count is 0), insert 8 realistic pre-seeded records across Ward 4 and Ward 5 (including 3 `high` risk cases, 2 `moderate`, and 3 `normal`) so dashboards are immediately populated.
   - CRUD repository methods: `insertVisitRecord`, `getRecordsByWorker`, `getAllRecords`, `updateFollowUpStatus`.
2. **Role Login Screen (`app/index.tsx`):**
   - Clean title: **ASHA Voice Logbook** with subtitle *"AI-Assisted Community Health & High-Risk Triage"*.
   - Two large role cards:
     - **Login as ASHA Worker** (*Sunita Patil • Ward 4, Kalwa*) -> routes to `/(asha)/record`.
     - **Login as PHC Supervisor** (*Dr. R. Deshmukh • Medical Officer / ANM*) -> routes to `/(supervisor)/triage`.
   - Role switcher button in header to toggle roles anytime during a demo.
3. **ASHA Worker Tabs (`app/(asha)/`):**
   - **Tab 1 — Record Visit (`record.tsx`):** Stage 2 Voice Recorder + Stage 1 Editable Extraction Card + **"Save to SQLite Logbook"** CTA.
   - **Tab 2 — High-Risk Alerts (`alerts.tsx`):** Pinned queue of `riskLevel === "high"` and `"moderate"` visits with `followUpStatus === "pending"`, showing clinical flags, recommended action, and a 1-tap **"Mark Followed Up"** button.
   - **Tab 3 — My Logbook (`logbook.tsx`):** Searchable, category-filterable (`All`, `Pregnancy`, `Vaccination`, `Vitals`) patient visit history with risk badges and language tags.