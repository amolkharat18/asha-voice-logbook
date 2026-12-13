# ASHA Voice Logbook — Master Specification

## 1. Product Vision & Scope
A mobile-first prototype for India's Accredited Social Health Activist (ASHA) program. ASHA workers dictate home-visit notes in **Marathi, Hindi, English, or code-mixed speech** (e.g., Marathlish/Hinglish with clinical abbreviations). The app streams audio via **Gemini Transcribe Live 1**, converts transcripts into structured health records, applies deterministic clinical risk rules, persists data locally in **SQLite (`expo-sqlite`)**, and provides separate views for **ASHA Workers** and **PHC Supervisors (ANM / Medical Officer)**.

## 2. Tech Stack & Constraints
- **Framework:** React Native with Expo (TypeScript, Expo Router).
- **Database:** `expo-sqlite` (local relational storage, pre-seeded with realistic demo data on first launch).
- **Speech-to-Text:** Gemini Transcribe Live 1 (`EXPO_PUBLIC_GEMINI_TRANSCRIBE_MODEL=gemini-transcribe-live-1`) via Gemini Multimodal Live WebSocket / streaming audio API.
- **Structured Extraction:** Gemini structured JSON output (`EXPO_PUBLIC_GEMINI_EXTRACT_MODEL=gemini-3.5-flash-lite`) with strict schema enforcement.
- **Demo Authentication:** Fast 1-tap role login screen (no external OAuth dependency for hackathon demo) supporting two distinct roles:
  1. `asha_worker` — e.g., **Sunita Patil** (ASHA Worker, Ward 4 - Kalwa)
  2. `phc_supervisor` — e.g., **Dr. Rajesh Deshmukh / ANM Kavita** (PHC Supervisor, Thane Rural Block)

## 3. Canonical Domain Model (`src/domain/types.ts`)
- **UserRole:** `"asha_worker" | "phc_supervisor"`
- **VisitCategory:** `"pregnancy" | "vaccination" | "general_vitals"`
- **RiskLevel:** `"normal" | "moderate" | "high"`
- **FollowUpStatus:** `"pending" | "followed_up" | "escalated_to_phc"`
- **VisitRecord:**
  - `id`: string (UUID)
  - `createdAt`: string (ISO 8601)
  - `recordedByWorkerId`: string
  - `recordedByWorkerName`: string
  - `wardOrVillage`: string
  - `patientName`: string
  - `patientAge`: number | null
  - `category`: VisitCategory
  - `detectedLanguages`: string[] (e.g., `["mr", "en"]`, `["hi", "en"]`)
  - `rawTranscript`: string
  - `pregnancy`: `{ trimester: 1 | 2 | 3 | null; ancVisitNumber: number | null; hemoglobin: number | null; symptoms: string[] } | null`
  - `vaccination`: `{ childName: string; childAgeMonths: number | null; vaccinesGiven: string[]; nextDueDate: string | null; adverseReaction: boolean; reactionNotes: string | null } | null`
  - `vitals`: `{ bpSystolic: number | null; bpDiastolic: number | null; temperatureF: number | null; spo2: number | null; pulse: number | null } | null`
  - `riskLevel`: RiskLevel
  - `riskFlags`: string[]
  - `recommendedAction`: string
  - `followUpStatus`: FollowUpStatus
  - `supervisorNotes`: string | null

## 4. SQLite Database Schema (`src/db/schema.ts`)
- Table `visit_records`:
  - `id TEXT PRIMARY KEY NOT NULL`
  - `created_at TEXT NOT NULL`
  - `worker_id TEXT NOT NULL`
  - `worker_name TEXT NOT NULL`
  - `ward_or_village TEXT NOT NULL`
  - `patient_name TEXT NOT NULL`
  - `patient_age INTEGER`
  - `category TEXT NOT NULL`
  - `detected_languages TEXT NOT NULL` (JSON array string)
  - `raw_transcript TEXT NOT NULL`
  - `structured_payload TEXT NOT NULL` (JSON string storing `pregnancy`, `vaccination`, `vitals`)
  - `risk_level TEXT NOT NULL`
  - `risk_flags TEXT NOT NULL` (JSON array string)
  - `recommended_action TEXT NOT NULL`
  - `follow_up_status TEXT NOT NULL DEFAULT 'pending'`
  - `supervisor_notes TEXT`

## 5. Deterministic Hybrid Clinical Risk Engine (`evaluateRiskRules`)
LLM extraction populates clinical fields, then `evaluateRiskRules(record)` deterministically computes and overrides `riskLevel`, `riskFlags`, and `recommendedAction`:
1. **Severe Pregnancy Hypertension (High):** `category === "pregnancy"` AND (`bpSystolic >= 140` OR `bpDiastolic >= 90`) -> Flag: `"High BP in Pregnancy (Pre-eclampsia Risk)"` -> `riskLevel = "high"`.
2. **Severe Anemia (High):** `hemoglobin !== null` AND `hemoglobin < 7.0` -> Flag: `"Severe Anemia (Hb < 7.0 g/dL)"` -> `riskLevel = "high"`.
3. **Moderate Anemia in Pregnancy (Moderate):** `category === "pregnancy"` AND `hemoglobin >= 7.0` AND `hemoglobin < 10.0` -> Flag: `"Moderate Anemia in Pregnancy (Hb 7.0-9.9 g/dL)"` -> escalate to at least `"moderate"`.
4. **Maternal Danger Signs (High):** `pregnancy.symptoms` matches any of `["bleeding", "blurred vision", "severe headache", "swelling", "edema", "reduced fetal movement", "convulsions", "रक्तस्त्राव", "डोकेदुखी", "सूज", "चक्कर", "खून", "सिरदर्द"]` -> Flag: `"Maternal Danger Sign Reported"` -> `riskLevel = "high"`.
5. **Acute Vitals Alert (High):** `temperatureF >= 102.0` OR (`spo2 !== null` AND `spo2 < 94`) OR `bpSystolic >= 160` -> Flag: `"Critical Vital Sign Threshold Exceeded"` -> `riskLevel = "high"`.
6. **Childhood AEFI (High):** `vaccination?.adverseReaction === true` -> Flag: `"Adverse Event Following Immunization (AEFI)"` -> `riskLevel = "high"`.
7. **Default Normal:** If no flags trigger -> `riskLevel = "normal"`, `recommendedAction = "Routine home visit follow-up per schedule."`.