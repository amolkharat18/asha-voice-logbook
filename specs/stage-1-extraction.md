# Stage 1 Specification — Trilingual Extraction & Risk Engine Workbench

## 1. Objective
Validate structured clinical extraction and deterministic risk flagging across Marathi, Hindi, and English code-mixed notes before wiring live audio or SQLite.

## 2. Deliverables
1. **`src/domain/riskEngine.ts`:** Pure TypeScript function `evaluateRiskRules(draft: Partial<VisitRecord>)` implementing all rules in `00-master-spec.md`.
2. **`src/services/geminiStructuredExtract.ts`:** Calls Gemini structured JSON API (`EXPO_PUBLIC_GEMINI_EXTRACT_MODEL=gemini-3.5-flash-lite`) with a system prompt trained on Marathi/Hindi/English ASHA terminology (ANC, PNC, Hb, BP, BCG, OPV, Pentavalent, MR, JE, ताप/बुखार, डोकेदुखी/सिरदर्द, सूज/सूजन), then passes the parsed output through `evaluateRiskRules()`.
3. **Stage 1 Workbench Screen (`app/index.tsx` temporarily):**
   - 6 one-tap sample chips covering Marathi, Hindi, and English (normal + high-risk cases):
     1. *Marathi High-Risk ANC:* "आज मीरा जाधव, वय २६, सातवा महिना ANC तपासणी केली. BP 152/96 आहे, Hb 8.4 आणि तीव्र डोकेदुखी व पायावर सूज आहे."
     2. *Hindi Normal ANC:* "सुनीता देवी, उम्र 24, दूसरा तिमाही ANC विजिट। BP 118/76, Hb 11.2, कोई तकलीफ नहीं, IFA की गोलियां दीं।"
     3. *Marathi/English AEFI Vaccination:* "बाळ आरव पाटील, 14 weeks, Pentavalent 3 आणि OPV 3 दिली. लसीकरणानंतर खूप ताप 102.6 F आणि सतत रडणे चालू आहे."
     4. *Hindi Routine Vaccination:* "रवि कुमार का बच्चा, 9 महीने का, MR पहला डोज और Vitamin A दिया। अगली विजिट 16 महीने पर।"
     5. *English/Marathi Acute Vitals:* "Home visit for Ramesh Shinde, age 62. Complaining of breathlessness. SpO2 91%, Pulse 112, Temp 100.4 F, BP 148/92."
     6. *Marathi/Hindi Normal Vitals:* "कविता बाई, वय 45, सामान्य तपासणी. BP 124/80, तापमान 98.6 F, SpO2 98%. सर्व नॉर्मल आहे."
   - Editable structured preview card allowing the ASHA worker to tap and correct extracted numbers/symptoms before confirming.
   - High-contrast Risk Banner (`HIGH RISK` in crimson, `MODERATE` in amber, `NORMAL` in emerald) listing exact triggered flags and recommended PHC action.
4. **Unit Tests (`__tests__/riskEngine.test.ts`):** Boundary tests for BP `139/89` vs `140/90`, Hb `6.9` vs `7.0` vs `9.9` vs `10.0`, SpO2 `93` vs `94`, and Marathi/Hindi danger keywords.