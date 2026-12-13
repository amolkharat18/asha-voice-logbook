import { AudioModule } from "expo-audio";
import { formatElapsedTime } from "@/components/VoiceDictationRecorder";
import {
  buildAudioChunkMessage,
  buildLiveSetupMessage,
  detectLanguages,
  detectTranscriptLanguages,
  extractTranscriptFromServerMessage,
  startLiveTranscription,
  uint8ArrayToBase64,
} from "@/services/geminiLiveTranscribe";
import {
  extractStructuredVisit,
  SAMPLE_NOTES,
} from "@/services/geminiStructuredExtract";

const mockRequestPermissions = jest.fn();

jest.mock("expo-audio", () => ({
  AudioModule: {
    AudioStream: jest.fn(),
    AudioRecorder: jest.fn(),
  },
  RecordingPresets: {
    HIGH_QUALITY: {},
  },
  requestRecordingPermissionsAsync: (...args: unknown[]) =>
    mockRequestPermissions(...args),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("expo-file-system", () => ({
  File: jest.fn().mockImplementation(() => ({
    arrayBuffer: jest.fn().mockResolvedValue(new ArrayBuffer(8)),
  })),
}));

describe("geminiLiveTranscribe helpers", () => {
  it("encodes Uint8Array PCM bytes into Base64", () => {
    const bytes = new Uint8Array([0x00, 0xff, 0x10, 0x20]);
    expect(uint8ArrayToBase64(bytes)).toBe("AP8QIA==");
  });

  it("detects Marathi+English, Hindi+English, mixed, and unmarked Devanagari accurately", () => {
    expect(detectLanguages(SAMPLE_NOTES[0].text)).toEqual(["mr", "en"]);
    expect(detectLanguages(SAMPLE_NOTES[1].text)).toEqual(["hi", "en"]);
    expect(
      detectLanguages(
        "सुनीता देवी, उम्र 24, दूसरा तिमाही ANC विजिट. BP 146/94 है, Hb 8.1 और तेज सिरदर्द व पैरों में सूजन है.",
      ),
    ).toEqual(["hi", "en"]);
    expect(
      detectLanguages(
        "रवि का बच्चा, 9 months, MR first dose और Vitamin A दिया है. बुखार 102.4 F है.",
      ),
    ).toEqual(["hi", "en"]);
    expect(
      detectLanguages("मीरा जाधव, तपासणी केली आहे और बुखार 101 F है, BP 120/80"),
    ).toEqual(["mr", "hi", "en"]);
    expect(detectLanguages("मीरा जाधव BP 120/80")).toEqual(["hi", "mr", "en"]);
    expect(detectLanguages("मीरा जाधव BP 120/80", "mr")).toEqual(["mr", "en"]);
    expect(detectLanguages("मीरा जाधव BP 120/80", "hi")).toEqual(["hi", "en"]);
    expect(detectLanguages("मीरा जाधव")).toEqual(["hi", "mr"]);
    expect(
      detectTranscriptLanguages("Home visit for patient, SpO2 95%"),
    ).toEqual(["en"]);
  });

  it("builds Gemini Live setup payload with Devanagari script rules, few-shots, and hints", () => {
    const setup = buildLiveSetupMessage("gemini-transcribe-live-1");
    expect(setup.setup.model).toBe("models/gemini-transcribe-live-1");
    expect(setup.setup.generationConfig.responseModalities).toEqual(["TEXT"]);
    const instruction = setup.setup.systemInstruction.parts[0].text;
    expect(instruction).toContain("Devanagari script (देवनागरी)");
    expect(instruction).toContain("NEVER Romanize Hindi or Marathi");
    expect(instruction).toContain("BP 152/96 आहे, Hb 8.4 आणि तीव्र डोकेदुखी");
    expect(instruction).toContain("BP 146/94 है, Hb 8.1 और तेज सिरदर्द");
    expect(instruction).toContain("MR first dose और Vitamin A दिया है");
    expect(instruction).toContain("Pentavalent");
    expect(instruction).toContain("AEFI");

    const mrSetup = buildLiveSetupMessage("gemini-transcribe-live-1", "mr");
    expect(mrSetup.setup.systemInstruction.parts[0].text).toContain(
      "Marathi + English (मराठी + EN)",
    );

    const hiSetup = buildLiveSetupMessage("gemini-transcribe-live-1", "hi");
    expect(hiSetup.setup.systemInstruction.parts[0].text).toContain(
      "Hindi + English (हिंदी + EN)",
    );
  });

  it("builds 16kHz PCM audio chunk payload", () => {
    const msg = buildAudioChunkMessage("AAAA", 16000);
    expect(msg.realtimeInput.audio.mimeType).toBe("audio/pcm;rate=16000");
    expect(msg.realtimeInput.audio.data).toBe("AAAA");
  });

  it("extracts interim and final transcription payloads from server messages", () => {
    expect(
      extractTranscriptFromServerMessage({
        serverContent: {
          interimInputTranscription: { text: "आज मीरा" },
        },
      }),
    ).toEqual({ text: "आज मीरा", isFinal: false });

    expect(
      extractTranscriptFromServerMessage({
        serverContent: {
          inputTranscription: { text: "आज मीरा जाधव" },
        },
      }),
    ).toEqual({ text: "आज मीरा जाधव", isFinal: true });
  });
});

describe("Simulated and fallback live transcription", () => {
  const originalKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

  beforeEach(() => {
    jest.useFakeTimers();
    mockRequestPermissions.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    if (originalKey !== undefined) {
      process.env.EXPO_PUBLIC_GEMINI_API_KEY = originalKey;
    } else {
      delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    }
  });

  it("streams words incrementally and emits final transcript in simulate mode", async () => {
    const partials: string[] = [];
    let finalText = "";
    let finalLangs: string[] = [];
    let finalMode = "";

    const session = await startLiveTranscription({
      simulate: true,
      sampleIndex: 0,
      wordIntervalMs: 50,
      callbacks: {
        onPartialTranscript: (text) => partials.push(text),
        onFinalTranscript: (payload) => {
          finalText = payload.text;
          finalLangs = payload.detectedLanguages;
          finalMode = payload.mode;
        },
      },
    });

    jest.advanceTimersByTime(200);
    expect(partials.length).toBeGreaterThanOrEqual(3);
    expect(partials[0]).toBe("आज");

    jest.advanceTimersByTime(1500);
    await session.stop();
    expect(finalMode).toBe("simulated");
    expect(finalText).toBe(SAMPLE_NOTES[0].text);
    expect(finalLangs).toEqual(["mr", "en"]);
  });

  it("falls back to simulated mode automatically when API key is missing", async () => {
    delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    let modeNotice = "";
    let finalMode = "";

    const session = await startLiveTranscription({
      simulate: false,
      sampleIndex: 1,
      wordIntervalMs: 25,
      callbacks: {
        onModeChange: (_mode, notice) => {
          modeNotice = notice ?? "";
        },
        onPartialTranscript: jest.fn(),
        onFinalTranscript: (payload) => {
          finalMode = payload.mode;
        },
      },
    });

    jest.advanceTimersByTime(1500);
    await session.stop();

    expect(modeNotice).toContain("EXPO_PUBLIC_GEMINI_API_KEY missing");
    expect(finalMode).toBe("simulated");
  });

  it("falls back to simulated mode automatically when mic permission is denied", async () => {
    process.env.EXPO_PUBLIC_GEMINI_API_KEY = "test-key";
    mockRequestPermissions.mockResolvedValue({ granted: false });

    let modeNotice = "";
    let finalMode = "";

    const session = await startLiveTranscription({
      simulate: false,
      sampleIndex: 2,
      wordIntervalMs: 25,
      callbacks: {
        onModeChange: (_mode, notice) => {
          modeNotice = notice ?? "";
        },
        onPartialTranscript: jest.fn(),
        onFinalTranscript: (payload) => {
          finalMode = payload.mode;
        },
      },
    });

    jest.advanceTimersByTime(1500);
    await session.stop();

    expect(modeNotice).toContain("Microphone permission denied");
    expect(finalMode).toBe("simulated");
  });

  it("falls back to AudioRecorder + gemini-3.5-flash-lite when Live WebSocket rejects model", async () => {
    jest.useRealTimers();
    process.env.EXPO_PUBLIC_GEMINI_API_KEY = "test-key";
    mockRequestPermissions.mockResolvedValue({ granted: true });

    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const originalWs = globalThis.WebSocket;
    const originalFetch = globalThis.fetch;

    type MockWs = {
      readyState: number;
      onclose?: (ev: { code?: number; reason?: string }) => void;
      send: jest.Mock;
      close: jest.Mock;
    };
    let wsInstance: MockWs | null = null;

    (globalThis as unknown as { WebSocket: unknown }).WebSocket = jest
      .fn()
      .mockImplementation(() => {
        wsInstance = {
          readyState: 1,
          send: jest.fn(),
          close: jest.fn(),
        };
        return wsInstance;
      });

    const mockStop = jest.fn().mockResolvedValue(undefined);
    (AudioModule.AudioRecorder as unknown as jest.Mock).mockImplementation(
      () => ({
        uri: "file:///tmp/test.m4a",
        prepareToRecordAsync: jest.fn().mockResolvedValue(undefined),
        record: jest.fn(),
        stop: mockStop,
      }),
    );

    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: "सुनीता देवी, उम्र 24, BP 118/76 है." }],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    let surfacedError = "";
    let finalText = "";
    let finalLangs: string[] = [];

    try {
      const session = await startLiveTranscription({
        simulate: false,
        languageHint: "hi",
        callbacks: {
          onPartialTranscript: jest.fn(),
          onError: (msg) => {
            surfacedError = msg;
          },
          onFinalTranscript: (payload) => {
            finalText = payload.text;
            finalLangs = payload.detectedLanguages;
          },
        },
      });

      (wsInstance as MockWs | null)?.onclose?.({
        code: 1008,
        reason: "Model not found",
      });
      await new Promise((resolve) => setTimeout(resolve, 20));
      await session.stop();

      expect(surfacedError).toContain("code=1008");
      expect(surfacedError).toContain("Model not found");
      expect(warnSpy).toHaveBeenCalled();
      expect(finalText).toBe("सुनीता देवी, उम्र 24, BP 118/76 है.");
      expect(finalLangs).toEqual(["hi", "en"]);
    } finally {
      (globalThis as unknown as { WebSocket: unknown }).WebSocket = originalWs;
      globalThis.fetch = originalFetch;
      warnSpy.mockRestore();
    }
  });

  it("surfaces underlying HTTP status and Gemini error details in extractStructuredVisit", async () => {
    process.env.EXPO_PUBLIC_GEMINI_API_KEY = "test-key";
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const originalFetch = globalThis.fetch;

    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      statusText: "Bad Request",
      text: async () =>
        JSON.stringify({ error: { message: "API key not valid." } }),
    }) as unknown as typeof fetch;

    try {
      const res = await extractStructuredVisit(SAMPLE_NOTES[0].text);
      expect(res.source).toBe("fallback");
      expect(res.warning).toContain("HTTP 400");
      expect(res.warning).toContain("API key not valid.");
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
      warnSpy.mockRestore();
    }
  });
});

describe("VoiceDictationRecorder helpers", () => {
  it("formats elapsed seconds as MM:SS", () => {
    expect(formatElapsedTime(0)).toBe("00:00");
    expect(formatElapsedTime(14)).toBe("00:14");
    expect(formatElapsedTime(75)).toBe("01:15");
  });
});
