import {
  AudioModule,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from "expo-audio";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { SAMPLE_NOTES } from "@/services/geminiStructuredExtract";

export type LiveTranscribeMode = "live" | "simulated";

export type LanguageHint = "auto" | "mr" | "hi";

export interface FinalTranscriptPayload {
  text: string;
  detectedLanguages: string[];
  mode: LiveTranscribeMode;
}

export interface LiveTranscribeCallbacks {
  onPartialTranscript: (text: string, detectedLanguages: string[]) => void;
  onFinalTranscript: (payload: FinalTranscriptPayload) => void;
  onModeChange?: (mode: LiveTranscribeMode, notice?: string) => void;
  onError?: (message: string) => void;
}

export interface StartLiveTranscriptionOptions {
  callbacks: LiveTranscribeCallbacks;
  simulate?: boolean;
  sampleIndex?: number;
  wordIntervalMs?: number;
  languageHint?: LanguageHint;
}

export interface LiveTranscribeSession {
  stop: () => Promise<void>;
  cancel: () => void;
}

const BASE_TRANSCRIBE_SYSTEM_INSTRUCTION = `You are a medical speech-to-text transcriber for India's ASHA (Accredited Social Health Activist) health workers.
STRICT SCRIPT-PRESERVATION RULES:
1. Always output all Hindi and Marathi spoken words in Devanagari script (देवनागरी). NEVER translate Hindi or Marathi into English, and NEVER Romanize Hindi or Marathi words into Latin script.
2. Keep English medical terms, clinical abbreviations, units, and digits in English/Arabic characters as spoken: ASHA, ANM, ANC, PNC, BP, Hb, SpO2, Pulse, Temp, IFA, BCG, OPV, Pentavalent, MR, JE, DPT, Vitamin A, AEFI, PHC, FRU.
3. Preserve code-switching naturally within the same sentence exactly as spoken.

FEW-SHOT EXAMPLES:
- Marathi + English: "मीरा जाधव, सातवा महिना ANC तपासणी केली. BP 152/96 आहे, Hb 8.4 आणि तीव्र डोकेदुखी व पायावर सूज आहे."
- Hindi + English: "सुनीता देवी, उम्र 24, दूसरा तिमाही ANC विजिट. BP 146/94 है, Hb 8.1 और तेज सिरदर्द व पैरों में सूजन है."
- Hindi + English Vaccination: "रवि का बच्चा, 9 months, MR first dose और Vitamin A दिया है. बुखार 102.4 F है."`;

export function buildTranscribeSystemInstruction(
  languageHint: LanguageHint = "auto",
): string {
  if (languageHint === "mr") {
    return `${BASE_TRANSCRIBE_SYSTEM_INSTRUCTION}\n\nPRIMARY LANGUAGE HINT: Speaker is primarily dictating in Marathi + English (मराठी + EN). Prefer Marathi Devanagari vocabulary and grammar when acoustic cues are ambiguous, while keeping English medical terms in English.`;
  }
  if (languageHint === "hi") {
    return `${BASE_TRANSCRIBE_SYSTEM_INSTRUCTION}\n\nPRIMARY LANGUAGE HINT: Speaker is primarily dictating in Hindi + English (हिंदी + EN). Prefer Hindi Devanagari vocabulary and grammar when acoustic cues are ambiguous, while keeping English medical terms in English.`;
  }
  return `${BASE_TRANSCRIBE_SYSTEM_INSTRUCTION}\n\nPRIMARY LANGUAGE HINT: Auto-detect seamlessly across Marathi, Hindi, and English code-mixed speech.`;
}

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * Pure-JS Uint8Array -> Base64 encoder safe across React Native Hermes, Web, and Jest.
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let output = "";
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < len;
    const hasB2 = i + 2 < len;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    output += BASE64_CHARS[(triplet >> 18) & 0x3f];
    output += BASE64_CHARS[(triplet >> 12) & 0x3f];
    output += hasB1 ? BASE64_CHARS[(triplet >> 6) & 0x3f] : "=";
    output += hasB2 ? BASE64_CHARS[triplet & 0x3f] : "=";
  }
  return output;
}

const MARATHI_MARKERS = new Set([
  "आहे",
  "नाही",
  "आणि",
  "वय",
  "बाळ",
  "तपासणी",
  "डोकेदुखी",
  "सूज",
  "केली",
  "दिली",
  "वर",
  "सातवा",
  "महिना",
  "पायावर",
  "रडणे",
  "चालू",
  "बाई",
  "सर्व",
  "लसीकरणानंतर",
]);

const HINDI_MARKERS = new Set([
  "है",
  "हैं",
  "नहीं",
  "और",
  "उम्र",
  "बच्चा",
  "जांच",
  "बुखार",
  "सिरदर्द",
  "सूजन",
  "की",
  "दी",
  "दीं",
  "दिया",
  "तिमाही",
  "महीने",
  "विजिट",
  "गोलियां",
  "डोज",
  "अगली",
  "कोई",
  "तकलीफ",
  "पैरों",
  "तेज",
  "का",
]);

/**
 * Detects all languages present in a transcript ("mr", "hi", "en").
 * Defaults unmarked Devanagari text to ["hi", "mr"] (or the selected hint)
 * rather than falling back to English-only.
 */
export function detectLanguages(
  text: string,
  languageHint: LanguageHint = "auto",
): string[] {
  const trimmed = text.trim();
  if (!trimmed) {
    return [];
  }

  const langs: string[] = [];
  const hasDevanagari = /[\u0900-\u097F]/.test(trimmed);
  const devanagariTokens = trimmed.split(/[^\u0900-\u097F]+/).filter(Boolean);

  const hasMarathiCue = devanagariTokens.some(
    (token) => MARATHI_MARKERS.has(token) || token.endsWith("वर"),
  );
  const hasHindiCue = devanagariTokens.some((token) =>
    HINDI_MARKERS.has(token),
  );
  const hasEnglishCue = /[a-zA-Z]{2,}/.test(trimmed);

  if (hasMarathiCue) {
    langs.push("mr");
  }
  if (hasHindiCue) {
    langs.push("hi");
  }
  if (hasDevanagari && !hasMarathiCue && !hasHindiCue) {
    if (languageHint === "mr") {
      langs.push("mr");
    } else if (languageHint === "hi") {
      langs.push("hi");
    } else {
      langs.push("hi", "mr");
    }
  }
  if (hasEnglishCue) {
    langs.push("en");
  }

  return langs.length > 0 ? langs : ["en"];
}

export function detectTranscriptLanguages(
  text: string,
  languageHint: LanguageHint = "auto",
): string[] {
  return detectLanguages(text, languageHint);
}

export function buildLiveSetupMessage(
  model: string,
  languageHint: LanguageHint = "auto",
) {
  const normalizedModel = model.startsWith("models/")
    ? model
    : `models/${model}`;

  return {
    setup: {
      model: normalizedModel,
      generationConfig: {
        responseModalities: ["TEXT"],
      },
      systemInstruction: {
        parts: [{ text: buildTranscribeSystemInstruction(languageHint) }],
      },
      inputAudioTranscription: {},
    },
  };
}

export function buildAudioChunkMessage(base64Pcm: string, sampleRate = 16000) {
  return {
    realtimeInput: {
      audio: {
        mimeType: `audio/pcm;rate=${sampleRate}`,
        data: base64Pcm,
      },
    },
  };
}

export function extractTranscriptFromServerMessage(
  raw: unknown,
): { text: string; isFinal: boolean } | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const msg = raw as {
    serverContent?: {
      interimInputTranscription?: { text?: string };
      inputTranscription?: { text?: string };
      modelTurn?: { parts?: { text?: string }[] };
    };
  };

  const sc = msg.serverContent;
  if (!sc) {
    return null;
  }

  if (
    sc.inputTranscription &&
    typeof sc.inputTranscription.text === "string" &&
    sc.inputTranscription.text.length > 0
  ) {
    return { text: sc.inputTranscription.text, isFinal: true };
  }

  if (
    sc.interimInputTranscription &&
    typeof sc.interimInputTranscription.text === "string" &&
    sc.interimInputTranscription.text.length > 0
  ) {
    return { text: sc.interimInputTranscription.text, isFinal: false };
  }

  if (Array.isArray(sc.modelTurn?.parts)) {
    const joined = sc.modelTurn.parts
      .map((p) => (typeof p?.text === "string" ? p.text : ""))
      .join("");
    if (joined.trim()) {
      return { text: joined, isFinal: true };
    }
  }

  return null;
}

function mergeCommittedText(existing: string, incoming: string): string {
  const next = incoming.trim();
  if (!next) {
    return existing;
  }
  if (!existing) {
    return next;
  }
  if (next.startsWith(existing)) {
    return next;
  }
  if (existing.endsWith(next)) {
    return existing;
  }
  return `${existing} ${next}`;
}

function startSimulatedSession(
  callbacks: LiveTranscribeCallbacks,
  sampleIndex = 0,
  wordIntervalMs = 150,
  notice?: string,
  languageHint: LanguageHint = "auto",
): LiveTranscribeSession {
  const safeIndex =
    ((sampleIndex % SAMPLE_NOTES.length) + SAMPLE_NOTES.length) %
    SAMPLE_NOTES.length;
  const fullText = SAMPLE_NOTES[safeIndex].text;
  const tokens = fullText.split(/\s+/).filter(Boolean);

  let cursor = 0;
  let currentText = "";
  let stopped = false;
  let cancelled = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  callbacks.onModeChange?.("simulated", notice);

  const finalize = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (stopped || cancelled) {
      return;
    }
    stopped = true;
    const finalOut = currentText || fullText;
    callbacks.onFinalTranscript({
      text: finalOut,
      detectedLanguages: detectLanguages(finalOut, languageHint),
      mode: "simulated",
    });
  };

  timer = setInterval(() => {
    if (stopped || cancelled) {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      return;
    }

    if (cursor >= tokens.length) {
      finalize();
      return;
    }

    currentText = tokens.slice(0, cursor + 1).join(" ");
    cursor += 1;
    callbacks.onPartialTranscript(
      currentText,
      detectLanguages(currentText, languageHint),
    );

    if (cursor >= tokens.length) {
      finalize();
    }
  }, wordIntervalMs);

  return {
    stop: async () => {
      if (stopped || cancelled) {
        return;
      }
      if (!currentText) {
        currentText = fullText;
      }
      finalize();
    },
    cancel: () => {
      cancelled = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
}

interface AudioCaptureHandle {
  stop: () => void;
}

async function startWebPcmCapture(
  onPcmChunk: (base64: string, sampleRate: number) => void,
): Promise<AudioCaptureHandle> {
  const nav = globalThis.navigator as
    | {
        mediaDevices?: {
          getUserMedia: (constraints: unknown) => Promise<MediaStream>;
        };
      }
    | undefined;

  if (!nav?.mediaDevices?.getUserMedia) {
    throw new Error("Browser microphone capture API is unavailable.");
  }

  const mediaStream = await nav.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      sampleRate: 16000,
      echoCancellation: true,
      noiseSuppression: true,
    },
  });

  const AudioCtx =
    (globalThis as unknown as { AudioContext?: typeof AudioContext })
      .AudioContext ||
    (globalThis as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) {
    mediaStream.getTracks().forEach((track) => track.stop());
    throw new Error("Web AudioContext is unavailable.");
  }

  const ctx = new AudioCtx({ sampleRate: 16000 });
  const source = ctx.createMediaStreamSource(mediaStream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);

  processor.onaudioprocess = (event) => {
    const float32 = event.inputBuffer.getChannelData(0);
    const int16 = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i += 1) {
      const clamped = Math.max(-1, Math.min(1, float32[i]));
      int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }
    const base64 = uint8ArrayToBase64(new Uint8Array(int16.buffer));
    onPcmChunk(base64, ctx.sampleRate || 16000);
  };

  source.connect(processor);
  processor.connect(ctx.destination);

  return {
    stop: () => {
      try {
        processor.disconnect();
        source.disconnect();
        mediaStream.getTracks().forEach((track) => track.stop());
        void ctx.close();
      } catch {
        // Ignore cleanup errors
      }
    },
  };
}

interface NativeAudioStreamInstance {
  start: () => Promise<void>;
  stop: () => void;
  addListener: (
    event: "audioStreamBuffer",
    cb: (buffer: { data: ArrayBuffer; sampleRate: number }) => void,
  ) => { remove: () => void };
}

type AudioStreamConstructor = new (options: {
  sampleRate: number;
  channels: number;
  encoding: string;
}) => NativeAudioStreamInstance;

async function startNativePcmCapture(
  onPcmChunk: (base64: string, sampleRate: number) => void,
): Promise<AudioCaptureHandle> {
  const AudioStreamCtor = (
    AudioModule as unknown as { AudioStream?: AudioStreamConstructor }
  )?.AudioStream;

  if (!AudioStreamCtor) {
    throw new Error("Native AudioStream is unavailable on this runtime.");
  }

  await setAudioModeAsync({
    allowsRecording: true,
    playsInSilentMode: true,
  });

  const stream = new AudioStreamCtor({
    sampleRate: 16000,
    channels: 1,
    encoding: "int16",
  });

  const sub = stream.addListener("audioStreamBuffer", (buffer) => {
    if (!buffer?.data || buffer.data.byteLength === 0) {
      return;
    }
    const base64 = uint8ArrayToBase64(new Uint8Array(buffer.data));
    onPcmChunk(base64, buffer.sampleRate || 16000);
  });

  await stream.start();

  return {
    stop: () => {
      try {
        sub.remove();
        stream.stop();
      } catch {
        // Ignore cleanup errors
      }
    },
  };
}

async function decodeWsData(data: unknown): Promise<string | null> {
  if (typeof data === "string") {
    return data;
  }
  if (typeof Blob !== "undefined" && data instanceof Blob) {
    return await data.text();
  }
  if (data instanceof ArrayBuffer && typeof TextDecoder !== "undefined") {
    return new TextDecoder().decode(new Uint8Array(data));
  }
  return null;
}

function inferAudioMimeType(uri: string): string {
  const lower = uri.toLowerCase();
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".webm")) return "audio/webm";
  if (lower.endsWith(".3gp")) return "audio/3gpp";
  if (lower.endsWith(".aac")) return "audio/aac";
  if (lower.endsWith(".mp3")) return "audio/mp3";
  return "audio/mp4";
}

async function readAudioUriAsBase64(uri: string): Promise<string> {
  if (Platform.OS !== "web") {
    try {
      const buf = await new File(uri).arrayBuffer();
      return uint8ArrayToBase64(new Uint8Array(buf));
    } catch {
      // Fall through to fetch fallback if URI scheme requires fetch
    }
  }
  const res = await fetch(uri);
  const buf = await res.arrayBuffer();
  return uint8ArrayToBase64(new Uint8Array(buf));
}

async function transcribeAudioWithFlash(
  audioUri: string,
  apiKey: string,
  languageHint: LanguageHint,
): Promise<string> {
  const extractModel =
    process.env.EXPO_PUBLIC_GEMINI_EXTRACT_MODEL?.trim() ||
    "gemini-3.5-flash-lite";
  const base64Audio = await readAudioUriAsBase64(audioUri);
  const mimeType = inferAudioMimeType(audioUri);

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    extractModel,
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildTranscribeSystemInstruction(languageHint) }],
      },
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Audio,
              },
            },
            {
              text: "Transcribe this spoken ASHA home-visit audio verbatim following the strict Devanagari script-preservation rules. Return only the transcript text.",
            },
          ],
        },
      ],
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
      // Ignore error body read failure
    }
    throw new Error(`HTTP ${response.status} (${extractModel}): ${detail}`);
  }

  const data = (await response.json()) as {
    candidates?: {
      content?: { parts?: { text?: string }[] };
    }[];
  };
  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim() ?? "";

  if (!text) {
    throw new Error(`${extractModel} returned an empty audio transcript`);
  }

  return text;
}

type AudioRecorderConstructor = new (
  options: typeof RecordingPresets.HIGH_QUALITY,
) => {
  uri: string | null;
  prepareToRecordAsync: () => Promise<void>;
  record: () => void;
  stop: () => Promise<void>;
};

async function startRecordedFlashSession(params: {
  apiKey: string;
  languageHint: LanguageHint;
  callbacks: LiveTranscribeCallbacks;
  reason: string;
  sampleIndex: number;
  wordIntervalMs: number;
}): Promise<LiveTranscribeSession> {
  const {
    apiKey,
    languageHint,
    callbacks,
    reason,
    sampleIndex,
    wordIntervalMs,
  } = params;

  const extractModel =
    process.env.EXPO_PUBLIC_GEMINI_EXTRACT_MODEL?.trim() ||
    "gemini-3.5-flash-lite";
  const RecorderCtor = (
    AudioModule as unknown as { AudioRecorder?: AudioRecorderConstructor }
  )?.AudioRecorder;

  if (!RecorderCtor) {
    throw new Error("AudioRecorder is unavailable on this runtime");
  }

  await setAudioModeAsync({
    allowsRecording: true,
    playsInSilentMode: true,
  });

  const recorder = new RecorderCtor(RecordingPresets.HIGH_QUALITY);
  await recorder.prepareToRecordAsync();
  recorder.record();

  const notice = `${reason} — recording mic audio for ${extractModel} fallback.`;
  console.warn(`[geminiLiveTranscribe] ${notice}`);
  callbacks.onModeChange?.("live", notice);
  callbacks.onPartialTranscript(
    `Recording audio (${extractModel} fallback)... Tap Stop to transcribe.`,
    [],
  );

  let stopped = false;
  let cancelled = false;

  return {
    stop: async () => {
      if (stopped || cancelled) {
        return;
      }
      stopped = true;
      try {
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) {
          throw new Error("Recorded audio URI is empty");
        }
        callbacks.onPartialTranscript(
          `Transcribing recorded audio with ${extractModel}...`,
          [],
        );
        const transcriptText = await transcribeAudioWithFlash(
          uri,
          apiKey,
          languageHint,
        );
        callbacks.onFinalTranscript({
          text: transcriptText,
          detectedLanguages: detectLanguages(transcriptText, languageHint),
          mode: "live",
        });
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : String(err ?? "Unknown error");
        console.warn(
          `[geminiLiveTranscribe] ${extractModel} audio fallback failed: ${errMsg}`,
        );
        callbacks.onError?.(
          `${extractModel} audio transcription failed (${errMsg}) — using simulated note.`,
        );
        const sim = startSimulatedSession(
          callbacks,
          sampleIndex,
          wordIntervalMs,
          `${extractModel} audio failed (${errMsg}) — switched to simulated live dictation.`,
          languageHint,
        );
        await sim.stop();
      }
    },
    cancel: () => {
      cancelled = true;
      void recorder.stop().catch(() => {});
    },
  };
}

/**
 * Starts a Gemini Transcribe Live 1 session (16kHz mono PCM over WebSocket),
 * falling back to AudioRecorder + gemini-3.5-flash-lite multimodal transcription if
 * the live WebSocket model/AudioStream is rejected, or simulated dictation if offline,
 * permission is denied, or EXPO_PUBLIC_GEMINI_API_KEY is missing.
 */
export async function startLiveTranscription(
  options: StartLiveTranscriptionOptions,
): Promise<LiveTranscribeSession> {
  const {
    callbacks,
    simulate = false,
    sampleIndex = 0,
    wordIntervalMs = 150,
    languageHint = "auto",
  } = options;

  if (simulate) {
    return startSimulatedSession(
      callbacks,
      sampleIndex,
      wordIntervalMs,
      undefined,
      languageHint,
    );
  }

  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const msg =
      "EXPO_PUBLIC_GEMINI_API_KEY missing in runtime env — running simulated live dictation.";
    console.warn(`[geminiLiveTranscribe] ${msg}`);
    return startSimulatedSession(
      callbacks,
      sampleIndex,
      wordIntervalMs,
      msg,
      languageHint,
    );
  }

  try {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      const msg =
        "Microphone permission denied — running simulated live dictation.";
      console.warn(`[geminiLiveTranscribe] ${msg}`);
      return startSimulatedSession(
        callbacks,
        sampleIndex,
        wordIntervalMs,
        msg,
        languageHint,
      );
    }
  } catch (err) {
    const errMsg =
      err instanceof Error ? err.message : String(err ?? "Permission error");
    const msg = `Microphone permission check failed (${errMsg}) — running simulated live dictation.`;
    console.warn(`[geminiLiveTranscribe] ${msg}`);
    return startSimulatedSession(
      callbacks,
      sampleIndex,
      wordIntervalMs,
      msg,
      languageHint,
    );
  }

  const model =
    process.env.EXPO_PUBLIC_GEMINI_TRANSCRIBE_MODEL?.trim() ||
    "gemini-transcribe-live-1";
  const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(
    apiKey,
  )}`;

  let committedText = "";
  let interimText = "";
  let setupReady = false;
  let stopped = false;
  let cancelled = false;
  let fellBack = false;
  let captureHandle: AudioCaptureHandle | null = null;
  let fallbackSession: LiveTranscribeSession | null = null;
  let fallbackPromise: Promise<void> | null = null;
  let ws: WebSocket | null = null;

  const cleanupLiveResources = () => {
    captureHandle?.stop();
    captureHandle = null;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.close();
      } catch {
        // Ignore close error
      }
    }
  };

  const triggerFallback = (reason: string) => {
    if (fellBack || stopped || cancelled) {
      return;
    }
    fellBack = true;
    cleanupLiveResources();
    console.warn(`[geminiLiveTranscribe] Live WS fallback: ${reason}`);
    callbacks.onError?.(reason);

    fallbackPromise = startRecordedFlashSession({
      apiKey,
      languageHint,
      callbacks,
      reason,
      sampleIndex,
      wordIntervalMs,
    })
      .then((flashSession) => {
        if (cancelled) {
          flashSession.cancel();
          return;
        }
        fallbackSession = flashSession;
        if (stopped) {
          return flashSession.stop();
        }
      })
      .catch((recorderErr) => {
        const recMsg =
          recorderErr instanceof Error
            ? recorderErr.message
            : String(recorderErr ?? "Recorder unavailable");
        const combinedMsg = `${reason}; audio recorder fallback failed (${recMsg}) — switched to simulated live dictation.`;
        console.warn(`[geminiLiveTranscribe] ${combinedMsg}`);
        fallbackSession = startSimulatedSession(
          callbacks,
          sampleIndex,
          wordIntervalMs,
          combinedMsg,
          languageHint,
        );
      });
  };

  try {
    ws = new WebSocket(wsUrl);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : String(err ?? "WebSocket init error");
    console.warn(`[geminiLiveTranscribe] WebSocket init failed: ${message}`);
    try {
      return await startRecordedFlashSession({
        apiKey,
        languageHint,
        callbacks,
        reason: `WebSocket init failed (${message})`,
        sampleIndex,
        wordIntervalMs,
      });
    } catch (recErr) {
      const recMsg =
        recErr instanceof Error ? recErr.message : String(recErr ?? "");
      return startSimulatedSession(
        callbacks,
        sampleIndex,
        wordIntervalMs,
        `WebSocket init failed (${message}); recorder failed (${recMsg}) — running simulated live dictation.`,
        languageHint,
      );
    }
  }

  callbacks.onModeChange?.("live");

  const setupTimeout = setTimeout(() => {
    if (!setupReady && !fellBack && !stopped && !cancelled) {
      triggerFallback(`Gemini Live (${model}) setup timed out after 6s`);
    }
  }, 6000);

  ws.onopen = () => {
    if (cancelled || stopped || fellBack) {
      return;
    }
    ws?.send(JSON.stringify(buildLiveSetupMessage(model, languageHint)));
  };

  ws.onmessage = async (event) => {
    if (cancelled || fellBack) {
      return;
    }

    const rawText = await decodeWsData(event.data);
    if (!rawText) {
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return;
    }

    if ("error" in parsed && parsed.error && typeof parsed.error === "object") {
      const apiErr = parsed.error as { code?: number; message?: string };
      const detail = apiErr.message || JSON.stringify(parsed.error);
      clearTimeout(setupTimeout);
      triggerFallback(
        `Gemini Live (${model}) error${apiErr.code ? ` ${apiErr.code}` : ""}: ${detail}`,
      );
      return;
    }

    if ("setupComplete" in parsed && !setupReady) {
      setupReady = true;
      clearTimeout(setupTimeout);

      const sendChunk = (base64: string, rate: number) => {
        if (!ws || ws.readyState !== WebSocket.OPEN || stopped || cancelled) {
          return;
        }
        ws.send(JSON.stringify(buildAudioChunkMessage(base64, rate)));
      };

      try {
        captureHandle =
          Platform.OS === "web"
            ? await startWebPcmCapture(sendChunk)
            : await startNativePcmCapture(sendChunk);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : String(err ?? "Audio capture failed");
        triggerFallback(`Audio stream capture error: ${msg}`);
      }
      return;
    }

    const extracted = extractTranscriptFromServerMessage(parsed);
    if (!extracted) {
      return;
    }

    if (extracted.isFinal) {
      committedText = mergeCommittedText(committedText, extracted.text);
      interimText = "";
    } else {
      interimText = extracted.text;
    }

    const combined = [committedText, interimText]
      .filter(Boolean)
      .join(" ")
      .trim();
    if (combined) {
      callbacks.onPartialTranscript(
        combined,
        detectLanguages(combined, languageHint),
      );
    }
  };

  ws.onerror = (event) => {
    clearTimeout(setupTimeout);
    const errMsg =
      (event as { message?: string } | undefined)?.message ||
      "WebSocket connection error";
    if (!setupReady || !committedText) {
      triggerFallback(`Gemini Live (${model}) WebSocket error: ${errMsg}`);
    }
  };

  ws.onclose = (event) => {
    clearTimeout(setupTimeout);
    if (!setupReady && !stopped && !cancelled && !fellBack) {
      const code = (event as { code?: number } | undefined)?.code;
      const reason = (event as { reason?: string } | undefined)?.reason;
      const detail = `code=${code ?? "unknown"}${reason ? `, reason=${reason}` : ""}`;
      triggerFallback(
        `Gemini Live (${model}) closed before setup (${detail})`,
      );
    }
  };

  return {
    stop: async () => {
      if (fallbackSession) {
        await fallbackSession.stop();
        return;
      }
      if (stopped || cancelled) {
        return;
      }
      stopped = true;
      clearTimeout(setupTimeout);
      if (fellBack) {
        if (fallbackPromise) {
          await fallbackPromise;
        }
        const resolvedFallback = fallbackSession as LiveTranscribeSession | null;
        if (resolvedFallback) {
          await resolvedFallback.stop();
        }
        return;
      }
      captureHandle?.stop();
      captureHandle = null;

      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
        } catch {
          // Ignore send failure on close
        }
        await new Promise((resolve) => setTimeout(resolve, 650));
      }

      cleanupLiveResources();
      const finalOut = [committedText, interimText]
        .filter(Boolean)
        .join(" ")
        .trim();
      callbacks.onFinalTranscript({
        text: finalOut,
        detectedLanguages: detectLanguages(finalOut, languageHint),
        mode: "live",
      });
    },
    cancel: () => {
      cancelled = true;
      clearTimeout(setupTimeout);
      if (fallbackSession) {
        fallbackSession.cancel();
        return;
      }
      cleanupLiveResources();
    },
  };
}
