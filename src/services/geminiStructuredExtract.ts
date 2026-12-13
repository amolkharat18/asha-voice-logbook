import { evaluateRiskRules } from "@/domain/riskEngine";
import type {
  ExtractionResult,
  PregnancyDetails,
  VaccinationDetails,
  VisitCategory,
  VisitRecord,
  VitalsDetails,
} from "@/domain/types";

export interface SampleNote {
  id: string;
  label: string;
  languageBadge: string;
  expectedRiskHint: "high" | "normal";
  text: string;
}

export const SAMPLE_NOTES: readonly SampleNote[] = [
  {
    id: "mr-high-anc",
    label: "Marathi High-Risk ANC",
    languageBadge: "MR + EN",
    expectedRiskHint: "high",
    text: "आज मीरा जाधव, वय २६, सातवा महिना ANC तपासणी केली. BP 152/96 आहे, Hb 8.4 आणि तीव्र डोकेदुखी व पायावर सूज आहे.",
  },
  {
    id: "hi-normal-anc",
    label: "Hindi Normal ANC",
    languageBadge: "HI + EN",
    expectedRiskHint: "normal",
    text: "सुनीता देवी, उम्र 24, दूसरा तिमाही ANC विजिट। BP 118/76, Hb 11.2, कोई तकलीफ नहीं, IFA की गोलियां दीं।",
  },
  {
    id: "mr-aefi-vax",
    label: "Marathi/EN AEFI Vax",
    languageBadge: "MR + EN",
    expectedRiskHint: "high",
    text: "बाळ आरव पाटील, 14 weeks, Pentavalent 3 आणि OPV 3 दिली. लसीकरणानंतर खूप ताप 102.6 F आणि सतत रडणे चालू आहे.",
  },
  {
    id: "hi-routine-vax",
    label: "Hindi Routine Vax",
    languageBadge: "HI + EN",
    expectedRiskHint: "normal",
    text: "रवि कुमार का बच्चा, 9 महीने का, MR पहला डोज और Vitamin A दिया। अगली विजिट 16 महीने पर।",
  },
  {
    id: "en-acute-vitals",
    label: "EN/MR Acute Vitals",
    languageBadge: "EN + MR",
    expectedRiskHint: "high",
    text: "Home visit for Ramesh Shinde, age 62. Complaining of breathlessness. SpO2 91%, Pulse 112, Temp 100.4 F, BP 148/92.",
  },
  {
    id: "mr-normal-vitals",
    label: "MR/HI Normal Vitals",
    languageBadge: "MR + EN",
    expectedRiskHint: "normal",
    text: "कविता बाई, वय 45, सामान्य तपासणी. BP 124/80, तापमान 98.6 F, SpO2 98%. सर्व नॉर्मल आहे.",
  },
];

const DEVANAGARI_DIGITS = "०१२३४५६७८९";

export function normalizeDigits(input: string): string {
  return input.replace(/[०-९]/g, (digit) =>
    String(DEVANAGARI_DIGITS.indexOf(digit)),
  );
}

const EXTRACTION_SYSTEM_PROMPT = `You are a clinical data extraction assistant for India's ASHA (Accredited Social Health Activist) health workers.
Extract structured JSON from home-visit notes written in Marathi, Hindi, English, or code-mixed speech (Marathlish/Hinglish).
Understand ASHA terminology:
- Pregnancy: ANC, PNC, तिमाही, महिना (सातवा महिना = trimester 3, दूसरा तिमाही = trimester 2), Hb, IFA, डोकेदुखी/सिरदर्द (headache), सूज/सूजन (swelling/edema), रक्तस्त्राव/खून (bleeding), चक्कर (dizziness).
- Vaccination: BCG, OPV, Pentavalent, MR, JE, Vitamin A, लसीकरण, डोज, ताप/बुखार (fever), रडणे (crying), AEFI / adverse reaction.
- Vitals: BP (systolic/diastolic), Temp/तापमान/ताप/बुखार (in Fahrenheit), SpO2, Pulse.
Convert Devanagari numerals (०-९) to standard numbers.
Return null for unknown numeric/string fields and [] for empty arrays. Do not invent measurements that are not stated.`;

const GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    patientName: { type: "STRING" },
    patientAge: { type: "NUMBER", nullable: true },
    category: {
      type: "STRING",
      enum: ["pregnancy", "vaccination", "general_vitals"],
    },
    detectedLanguages: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
    pregnancy: {
      type: "OBJECT",
      nullable: true,
      properties: {
        trimester: { type: "INTEGER", nullable: true },
        ancVisitNumber: { type: "INTEGER", nullable: true },
        hemoglobin: { type: "NUMBER", nullable: true },
        symptoms: {
          type: "ARRAY",
          items: { type: "STRING" },
        },
      },
      required: ["trimester", "ancVisitNumber", "hemoglobin", "symptoms"],
    },
    vaccination: {
      type: "OBJECT",
      nullable: true,
      properties: {
        childName: { type: "STRING" },
        childAgeMonths: { type: "NUMBER", nullable: true },
        vaccinesGiven: {
          type: "ARRAY",
          items: { type: "STRING" },
        },
        nextDueDate: { type: "STRING", nullable: true },
        adverseReaction: { type: "BOOLEAN" },
        reactionNotes: { type: "STRING", nullable: true },
      },
      required: [
        "childName",
        "childAgeMonths",
        "vaccinesGiven",
        "nextDueDate",
        "adverseReaction",
        "reactionNotes",
      ],
    },
    vitals: {
      type: "OBJECT",
      nullable: true,
      properties: {
        bpSystolic: { type: "NUMBER", nullable: true },
        bpDiastolic: { type: "NUMBER", nullable: true },
        temperatureF: { type: "NUMBER", nullable: true },
        spo2: { type: "NUMBER", nullable: true },
        pulse: { type: "NUMBER", nullable: true },
      },
      required: ["bpSystolic", "bpDiastolic", "temperatureF", "spo2", "pulse"],
    },
  },
  required: ["patientName", "patientAge", "category", "detectedLanguages"],
};

function generateTempId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `draft-${Date.now()}-${rand}`;
}

function toFiniteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalizeTrimester(value: unknown): 1 | 2 | 3 | null {
  if (value === 1 || value === 2 || value === 3) {
    return value;
  }
  return null;
}

function detectLanguages(text: string): string[] {
  const langs: string[] = [];
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasMarathiCue =
    /(?:वय|आहे|आणि|केली|तपासणी|बाळ|दिली|लसीकरण|खूप|डोकेदुखी|सूज|पायावर|महिना|सातवा|सर्व|बाई|रडणे|चालू)/.test(
      text,
    );
  const hasHindiCue =
    /(?:उम्र|तिमाही|विजिट|कोई|तकलीफ|नहीं|गोलियां|दीं|बच्चा|महीने|पहला|डोज|और|दिया|अगली|बुखार|सिरदर्द|सूजन)/.test(
      text,
    );
  const hasEnglishCue = /[A-Za-z]{2,}/.test(text);

  if (hasMarathiCue) {
    langs.push("mr");
  }
  if (hasHindiCue) {
    langs.push("hi");
  }
  if (hasDevanagari && !hasMarathiCue && !hasHindiCue) {
    langs.push("mr");
  }
  if (hasEnglishCue) {
    langs.push("en");
  }
  return langs.length > 0 ? langs : ["en"];
}

function detectCategory(normalizedText: string): VisitCategory {
  const lower = normalizedText.toLowerCase();

  const vaccinationPattern =
    /\b(pentavalent|opv|bcg|mr|je|dpt|rotavirus|pcv|ipv|tt|vitamin\s*a|vaccin\w*|immuniz\w*)\b|लसीकरण|टीका|डोज|बाळ|बच्चा/i;
  if (vaccinationPattern.test(normalizedText)) {
    return "vaccination";
  }

  const pregnancyPattern =
    /\b(anc|pnc|pregnan\w*|trimester|hb|hemoglobin|ifa)\b|तिमाही|गर्भवती|महिना|डोकेदुखी|रक्तस्त्राव/i;
  if (pregnancyPattern.test(lower)) {
    return "pregnancy";
  }

  return "general_vitals";
}

function extractVitals(normalizedText: string): VitalsDetails | null {
  const bpMatch = normalizedText.match(
    /(?:BP|रक्तदाब)\s*[:\-]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i,
  );
  const tempMatch = normalizedText.match(
    /(?:Temp(?:erature)?|तापमान|ताप|बुखार)\s*[:\-]?\s*(\d{2,3}(?:\.\d+)?)\s*(?:°?\s*F)?/i,
  );
  const spo2Match = normalizedText.match(
    /SpO2\s*[:\-]?\s*(\d{2,3})\s*%?/i,
  );
  const pulseMatch = normalizedText.match(
    /(?:Pulse|नाडी|नब्ज)\s*[:\-]?\s*(\d{2,3})/i,
  );

  const bpSystolic = bpMatch ? Number(bpMatch[1]) : null;
  const bpDiastolic = bpMatch ? Number(bpMatch[2]) : null;
  const temperatureF = tempMatch ? Number(tempMatch[1]) : null;
  const spo2 = spo2Match ? Number(spo2Match[1]) : null;
  const pulse = pulseMatch ? Number(pulseMatch[1]) : null;

  if (
    bpSystolic === null &&
    bpDiastolic === null &&
    temperatureF === null &&
    spo2 === null &&
    pulse === null
  ) {
    return null;
  }

  return {
    bpSystolic,
    bpDiastolic,
    temperatureF,
    spo2,
    pulse,
  };
}

function extractPregnancy(normalizedText: string): PregnancyDetails {
  const hbMatch = normalizedText.match(
    /(?:Hb|Hemoglobin|हिमोग्लोबिन)\s*[:\-]?\s*(\d{1,2}(?:\.\d+)?)/i,
  );
  const ancMatch = normalizedText.match(
    /(?:ANC\s*(?:visit|#|no\.?)?\s*(\d+)|(\d+)(?:st|nd|rd|th)\s+ANC)/i,
  );

  let trimester: 1 | 2 | 3 | null = null;
  if (/(\b1st\b|\b1\b.*trimester|पहला\s+तिमाही|पहिला\s+महिना|दूसरा\s+महिना|तिसरा\s+महिना)/i.test(normalizedText)) {
    trimester = 1;
  } else if (/(\b2nd\b|\b2\b.*trimester|दूसरा\s+तिमाही|चौथा\s+महिना|पाचवा\s+महिना|सहावा\s+महिना)/i.test(normalizedText)) {
    trimester = 2;
  } else if (/(\b3rd\b|\b3\b.*trimester|तीसरा\s+तिमाही|सातवा\s+महिना|आठवा\s+महिना|नववा\s+महिना)/i.test(normalizedText)) {
    trimester = 3;
  }

  const symptomMatchers: { pattern: RegExp; label: string }[] = [
    { pattern: /तीव्र\s+डोकेदुखी/i, label: "तीव्र डोकेदुखी" },
    { pattern: /पायावर\s+सूज/i, label: "पायावर सूज" },
    { pattern: /रक्तस्त्राव/i, label: "रक्तस्त्राव" },
    { pattern: /चक्कर/i, label: "चक्कर" },
    { pattern: /सिरदर्द/i, label: "सिरदर्द" },
    { pattern: /खून/i, label: "खून" },
    { pattern: /सूजन/i, label: "सूजन" },
    { pattern: /\bbleeding\b/i, label: "bleeding" },
    { pattern: /\bblurred vision\b/i, label: "blurred vision" },
    { pattern: /\bsevere headache\b/i, label: "severe headache" },
    { pattern: /\breduced fetal movement\b/i, label: "reduced fetal movement" },
    { pattern: /\bconvulsions\b/i, label: "convulsions" },
    { pattern: /\bedema\b/i, label: "edema" },
    { pattern: /\bswelling\b/i, label: "swelling" },
  ];

  const symptoms: string[] = [];
  const hasExplicitNoComplaint = /कोई\s+तकलीफ\s+नहीं|no\s+complaints?|सर्व\s+नॉर्मल/i.test(
    normalizedText,
  );

  if (!hasExplicitNoComplaint) {
    for (const { pattern, label } of symptomMatchers) {
      if (pattern.test(normalizedText) && !symptoms.includes(label)) {
        symptoms.push(label);
      }
    }
    if (
      /डोकेदुखी/i.test(normalizedText) &&
      !symptoms.some((s) => s.includes("डोकेदुखी"))
    ) {
      symptoms.push("डोकेदुखी");
    }
    if (
      /सूज/i.test(normalizedText) &&
      !symptoms.some((s) => s.includes("सूज"))
    ) {
      symptoms.push("सूज");
    }
  }

  return {
    trimester,
    ancVisitNumber: ancMatch ? Number(ancMatch[1] ?? ancMatch[2]) : null,
    hemoglobin: hbMatch ? Number(hbMatch[1]) : null,
    symptoms,
  };
}

function extractVaccination(
  normalizedText: string,
  childNameFallback: string,
): VaccinationDetails {
  const weeksMatch = normalizedText.match(
    /(\d+(?:\.\d+)?)\s*(?:weeks?|आठवडे|सप्ताह)/i,
  );
  const monthsMatch = normalizedText.match(
    /(\d+(?:\.\d+)?)\s*(?:months?|महिने|महीने|माह)/i,
  );

  let childAgeMonths: number | null = null;
  if (monthsMatch) {
    childAgeMonths = Number(monthsMatch[1]);
  } else if (weeksMatch) {
    childAgeMonths = Math.round((Number(weeksMatch[1]) / 4.345) * 10) / 10;
  }

  const vaccinePatterns: { pattern: RegExp; name: (m: RegExpMatchArray) => string }[] = [
    { pattern: /\b(Pentavalent\s*\d?)\b/i, name: (m) => m[1].trim() },
    { pattern: /\b(OPV\s*\d?)\b/i, name: (m) => m[1].trim() },
    { pattern: /\b(BCG)\b/i, name: (m) => m[1].trim() },
    { pattern: /\bMR\s*पहला\s*डोज/i, name: () => "MR 1" },
    { pattern: /\b(MR\s*\d?)\b/i, name: (m) => m[1].trim() },
    { pattern: /\b(JE\s*\d?)\b/i, name: (m) => m[1].trim() },
    { pattern: /\b(Vitamin\s*A)\b/i, name: (m) => m[1].trim() },
    { pattern: /\b(DPT\s*\d?)\b/i, name: (m) => m[1].trim() },
    { pattern: /\b(Rotavirus\s*\d?)\b/i, name: (m) => m[1].trim() },
    { pattern: /\b(PCV\s*\d?)\b/i, name: (m) => m[1].trim() },
  ];

  const vaccinesGiven: string[] = [];
  for (const item of vaccinePatterns) {
    const match = normalizedText.match(item.pattern);
    if (match) {
      const label = item.name(match);
      if (!vaccinesGiven.includes(label)) {
        vaccinesGiven.push(label);
      }
    }
  }

  const nextVisitMatch = normalizedText.match(
    /(?:अगली\s+विजिट|पुढील\s+भेट|next\s+(?:visit|due)(?:\s+date)?)\s*[:\-]?\s*([^।.\n]+)/i,
  );
  const nextDueDate = nextVisitMatch ? nextVisitMatch[1].trim() : null;

  const tempMatch = normalizedText.match(
    /(?:Temp(?:erature)?|तापमान|ताप|बुखार)\s*[:\-]?\s*(\d{2,3}(?:\.\d+)?)/i,
  );
  const tempVal = tempMatch ? Number(tempMatch[1]) : null;
  const adverseCue =
    /(?:खूप\s+ताप|तेज\s+बुखार|high\s+fever|सतत\s+रडणे|incessant\s+crying|adverse|aefi|लसीकरणानंतर.*ताप|reaction|convulsion)/i.test(
      normalizedText,
    ) ||
    (tempVal !== null && tempVal >= 100.4);

  let reactionNotes: string | null = null;
  if (adverseCue) {
    const afterReactionMatch = normalizedText.match(
      /(लसीकरणानंतर[^।.\n]+|adverse[^.\n]+|fever[^.\n]+|रडणे[^।.\n]+)/i,
    );
    reactionNotes = afterReactionMatch
      ? afterReactionMatch[1].trim()
      : "Post-vaccination fever/adverse event reported";
  }

  return {
    childName: childNameFallback,
    childAgeMonths,
    vaccinesGiven,
    nextDueDate,
    adverseReaction: adverseCue,
    reactionNotes,
  };
}

function extractPatientNameAndAge(normalizedText: string): {
  patientName: string;
  patientAge: number | null;
} {
  const ageMatch = normalizedText.match(
    /(?:वय|उम्र|age)\s*[:\-]?\s*(\d{1,3})/i,
  );
  const patientAge = ageMatch ? Number(ageMatch[1]) : null;

  const englishVisitMatch = normalizedText.match(
    /(?:home\s+visit\s+for|patient\s*[:\-]?|visit\s+for)\s+([^,.\n]+?)(?:,|\s+age\b|\s+वय\b|\s+उम्र\b|$)/i,
  );
  if (englishVisitMatch) {
    return {
      patientName: englishVisitMatch[1].trim(),
      patientAge,
    };
  }

  const firstClause = normalizedText.split(/[,।.\n]/)[0]?.trim() ?? "";
  let cleanedName = firstClause
    .replace(/^(?:आज|today|बाळ|baby|child)\s+/i, "")
    .trim();

  if (!cleanedName || /\d/.test(cleanedName)) {
    cleanedName = cleanedName.replace(/\s*\d+.*$/, "").trim();
  }

  return {
    patientName: cleanedName || "Unknown Patient",
    patientAge,
  };
}

function finalizeVisitRecord(
  rawTranscript: string,
  partial: Partial<VisitRecord>,
): VisitRecord {
  const baseDraft: Partial<VisitRecord> = {
    id: generateTempId(),
    createdAt: new Date().toISOString(),
    recordedByWorkerId: "asha-01",
    recordedByWorkerName: "Sunita Patil",
    wardOrVillage: "Ward 4 - Kalwa",
    patientName: partial.patientName?.trim() || "Unknown Patient",
    patientAge: toFiniteOrNull(partial.patientAge),
    category: partial.category ?? "general_vitals",
    detectedLanguages:
      Array.isArray(partial.detectedLanguages) && partial.detectedLanguages.length > 0
        ? partial.detectedLanguages
        : ["en"],
    rawTranscript,
    pregnancy: partial.pregnancy ?? null,
    vaccination: partial.vaccination ?? null,
    vitals: partial.vitals ?? null,
    followUpStatus: "pending",
    supervisorNotes: null,
  };

  const risk = evaluateRiskRules(baseDraft);

  return {
    ...(baseDraft as Omit<VisitRecord, "riskLevel" | "riskFlags" | "recommendedAction">),
    riskLevel: risk.riskLevel,
    riskFlags: risk.riskFlags,
    recommendedAction: risk.recommendedAction,
  };
}

/**
 * Deterministic local trilingual parser used when Gemini API key is absent or offline.
 */
export function parseVisitNoteLocally(noteText: string): VisitRecord {
  const normalizedText = normalizeDigits(noteText.trim());
  const category = detectCategory(normalizedText);
  const detectedLanguages = detectLanguages(normalizedText);
  const { patientName, patientAge } = extractPatientNameAndAge(normalizedText);
  const vitals = extractVitals(normalizedText);
  const pregnancy =
    category === "pregnancy" ? extractPregnancy(normalizedText) : null;
  const vaccination =
    category === "vaccination"
      ? extractVaccination(normalizedText, patientName)
      : null;

  return finalizeVisitRecord(noteText, {
    patientName,
    patientAge,
    category,
    detectedLanguages,
    pregnancy,
    vaccination,
    vitals,
  });
}

function sanitizeGeminiPayload(payload: Record<string, unknown>): Partial<VisitRecord> {
  const category: VisitCategory =
    payload.category === "pregnancy" ||
    payload.category === "vaccination" ||
    payload.category === "general_vitals"
      ? payload.category
      : "general_vitals";

  const rawPreg =
    payload.pregnancy && typeof payload.pregnancy === "object"
      ? (payload.pregnancy as Record<string, unknown>)
      : null;
  const pregnancy: PregnancyDetails | null = rawPreg
    ? {
        trimester: normalizeTrimester(rawPreg.trimester),
        ancVisitNumber: toFiniteOrNull(rawPreg.ancVisitNumber),
        hemoglobin: toFiniteOrNull(rawPreg.hemoglobin),
        symptoms: Array.isArray(rawPreg.symptoms)
          ? rawPreg.symptoms.filter((s): s is string => typeof s === "string")
          : [],
      }
    : null;

  const rawVax =
    payload.vaccination && typeof payload.vaccination === "object"
      ? (payload.vaccination as Record<string, unknown>)
      : null;
  const vaccination: VaccinationDetails | null = rawVax
    ? {
        childName:
          typeof rawVax.childName === "string" && rawVax.childName.trim()
            ? rawVax.childName.trim()
            : typeof payload.patientName === "string"
              ? payload.patientName
              : "Child",
        childAgeMonths: toFiniteOrNull(rawVax.childAgeMonths),
        vaccinesGiven: Array.isArray(rawVax.vaccinesGiven)
          ? rawVax.vaccinesGiven.filter((s): s is string => typeof s === "string")
          : [],
        nextDueDate:
          typeof rawVax.nextDueDate === "string" ? rawVax.nextDueDate : null,
        adverseReaction: Boolean(rawVax.adverseReaction),
        reactionNotes:
          typeof rawVax.reactionNotes === "string" ? rawVax.reactionNotes : null,
      }
    : null;

  const rawVitals =
    payload.vitals && typeof payload.vitals === "object"
      ? (payload.vitals as Record<string, unknown>)
      : null;
  const vitals: VitalsDetails | null = rawVitals
    ? {
        bpSystolic: toFiniteOrNull(rawVitals.bpSystolic),
        bpDiastolic: toFiniteOrNull(rawVitals.bpDiastolic),
        temperatureF: toFiniteOrNull(rawVitals.temperatureF),
        spo2: toFiniteOrNull(rawVitals.spo2),
        pulse: toFiniteOrNull(rawVitals.pulse),
      }
    : null;

  return {
    patientName:
      typeof payload.patientName === "string"
        ? payload.patientName
        : "Unknown Patient",
    patientAge: toFiniteOrNull(payload.patientAge),
    category,
    detectedLanguages: Array.isArray(payload.detectedLanguages)
      ? payload.detectedLanguages.filter((l): l is string => typeof l === "string")
      : ["en"],
    pregnancy,
    vaccination,
    vitals,
  };
}

/**
 * Extracts structured clinical fields using Gemini structured JSON output (or local
 * deterministic fallback if API key is missing/offline), then evaluates deterministic
 * clinical risk rules via evaluateRiskRules().
 */
export async function extractStructuredVisit(
  noteText: string,
): Promise<ExtractionResult> {
  const trimmed = noteText.trim();
  if (!trimmed) {
    return {
      record: finalizeVisitRecord("", {}),
      source: "fallback",
      warning: "Empty note provided.",
    };
  }

  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  const model =
    process.env.EXPO_PUBLIC_GEMINI_EXTRACT_MODEL?.trim() ||
    "gemini-3.5-flash-lite";

  if (!apiKey) {
    const missingMsg =
      "EXPO_PUBLIC_GEMINI_API_KEY is missing in runtime env; used offline parser.";
    console.warn(`[geminiStructuredExtract] ${missingMsg}`);
    return {
      record: parseVisitNoteLocally(trimmed),
      source: "fallback",
      warning: missingMsg,
    };
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: EXTRACTION_SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: trimmed }],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: GEMINI_RESPONSE_SCHEMA,
        },
      }),
    });

    if (!response.ok) {
      let detail = response.statusText || "Request failed";
      try {
        const rawErr = await response.text();
        if (rawErr) {
          try {
            const parsedErr = JSON.parse(rawErr) as {
              error?: { message?: string };
            };
            detail = parsedErr.error?.message || rawErr.slice(0, 180);
          } catch {
            detail = rawErr.slice(0, 180);
          }
        }
      } catch {
        // Ignore body read failure
      }
      throw new Error(`HTTP ${response.status} (${model}): ${detail}`);
    }

    const data = (await response.json()) as {
      candidates?: {
        content?: { parts?: { text?: string }[] };
      }[];
    };
    const jsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!jsonText) {
      throw new Error(`Gemini (${model}) returned empty extraction payload`);
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const sanitized = sanitizeGeminiPayload(parsed);

    return {
      record: finalizeVisitRecord(trimmed, sanitized),
      source: "gemini",
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error ?? "Network error");
    console.warn(`[geminiStructuredExtract] Gemini unavailable: ${message}`);
    return {
      record: parseVisitNoteLocally(trimmed),
      source: "fallback",
      warning: `Gemini unavailable (${message}); used offline parser.`,
    };
  }
}
