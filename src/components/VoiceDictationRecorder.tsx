import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import {
  type FinalTranscriptPayload,
  type LanguageHint,
  type LiveTranscribeMode,
  type LiveTranscribeSession,
  startLiveTranscription,
} from "@/services/geminiLiveTranscribe";
import { SAMPLE_NOTES } from "@/services/geminiStructuredExtract";

interface VoiceDictationRecorderProps {
  onTranscriptFinalized: (payload: FinalTranscriptPayload) => void;
}

const LANGUAGE_HINT_OPTIONS: { key: LanguageHint; label: string }[] = [
  { key: "auto", label: "Auto (Marathi/Hindi/English)" },
  { key: "mr", label: "मराठी + EN" },
  { key: "hi", label: "हिंदी + EN" },
];

const LANGUAGE_PILLS: { code: string; label: string }[] = [
  { code: "mr", label: "मराठी" },
  { code: "hi", label: "हिंदी" },
  { code: "en", label: "English" },
];

function resolveSampleIndexForHint(
  hint: LanguageHint,
  currentIdx: number,
): number {
  if (hint === "mr") {
    const mrIndices = [0, 2, 5];
    return mrIndices.includes(currentIdx) ? currentIdx : 0;
  }
  if (hint === "hi") {
    const hiIndices = [1, 3];
    return hiIndices.includes(currentIdx) ? currentIdx : 1;
  }
  return currentIdx % SAMPLE_NOTES.length;
}

export function formatElapsedTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VoiceDictationRecorder({
  onTranscriptFinalized,
}: VoiceDictationRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [simulateMode, setSimulateMode] = useState(
    !process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim(),
  );
  const [languageHint, setLanguageHint] = useState<LanguageHint>("auto");
  const [sampleIndex, setSampleIndex] = useState(0);
  const [activeMode, setActiveMode] = useState<LiveTranscribeMode>("live");
  const [notice, setNotice] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [detectedLanguages, setDetectedLanguages] = useState<string[]>([]);
  const [isFinalized, setIsFinalized] = useState(false);

  const sessionRef = useRef<LiveTranscribeSession | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [pulseAnim] = useState(() => new Animated.Value(0));
  const onFinalizedRef = useRef(onTranscriptFinalized);

  useEffect(() => {
    onFinalizedRef.current = onTranscriptFinalized;
  }, [onTranscriptFinalized]);

  useEffect(() => {
    if (!isRecording) {
      pulseAnim.stopAnimation();
      pulseAnim.setValue(0);
      return;
    }

    const useNativeDriver = Platform.OS !== "web";
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          useNativeDriver,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 900,
          useNativeDriver,
        }),
      ]),
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [isRecording, pulseAnim]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      sessionRef.current?.cancel();
      sessionRef.current = null;
    };
  }, []);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleToggleRecording = async () => {
    if (isRecording) {
      stopTimer();
      setIsRecording(false);
      const activeSession = sessionRef.current;
      sessionRef.current = null;
      if (activeSession) {
        await activeSession.stop();
      }
      return;
    }

    setTranscript("");
    setDetectedLanguages([]);
    setIsFinalized(false);
    setNotice(null);
    setElapsedSeconds(0);
    setIsRecording(true);

    stopTimer();
    timerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    const currentSampleIdx = resolveSampleIndexForHint(
      languageHint,
      sampleIndex,
    );

    const session = await startLiveTranscription({
      simulate: simulateMode,
      sampleIndex: currentSampleIdx,
      languageHint,
      callbacks: {
        onModeChange: (mode, modeNotice) => {
          setActiveMode(mode);
          if (modeNotice) {
            setNotice(modeNotice);
          }
        },
        onPartialTranscript: (text, langs) => {
          setTranscript(text);
          setDetectedLanguages(langs);
        },
        onFinalTranscript: (payload) => {
          stopTimer();
          sessionRef.current = null;
          setIsRecording(false);
          setActiveMode(payload.mode);
          setTranscript(payload.text);
          setDetectedLanguages(payload.detectedLanguages);
          setIsFinalized(true);

          if (payload.mode === "simulated") {
            setSampleIndex((prev) => (prev + 1) % SAMPLE_NOTES.length);
          }

          if (payload.text.trim()) {
            onFinalizedRef.current(payload);
          }
        },
        onError: (msg) => {
          setNotice(msg);
        },
      },
    });

    sessionRef.current = session;
  };

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.32],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 0],
  });

  const activeSample =
    SAMPLE_NOTES[resolveSampleIndexForHint(languageHint, sampleIndex)];

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={styles.eyebrow}>STAGE 2 LIVE VOICE DICTATION</Text>
          <Text style={styles.title}>Gemini Transcribe Live 1</Text>
        </View>
        <View style={styles.timerPill}>
          <View
            style={[
              styles.timerDot,
              isRecording ? styles.timerDotActive : styles.timerDotIdle,
            ]}
          />
          <Text testID="recorder-timer" style={styles.timerText}>
            {formatElapsedTime(elapsedSeconds)}
          </Text>
        </View>
      </View>

      <View style={styles.simToggleRow}>
        <View style={styles.simLabelWrap}>
          <Text style={styles.simTitle}>Simulate Live Voice Dictation</Text>
          <Text style={styles.simSubtitle}>
            {simulateMode
              ? !process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim()
                ? `API key missing in runtime env • Next demo: ${activeSample.label}`
                : `Next demo note: ${activeSample.label}`
              : "Live 16kHz PCM microphone streaming"}
          </Text>
        </View>
        <Switch
          testID="simulate-toggle"
          value={simulateMode}
          disabled={isRecording}
          onValueChange={(next) => {
            setSimulateMode(next);
            setNotice(null);
          }}
          trackColor={{ false: "#CBD5E1", true: "#99F6E4" }}
          thumbColor={simulateMode ? "#0F766E" : "#F8FAFC"}
        />
      </View>

      {notice ? (
        <View style={styles.noticeBanner}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}

      <View style={styles.hintSection}>
        <Text style={styles.hintCaption}>Speech Language Bias</Text>
        <View style={styles.hintRow}>
          {LANGUAGE_HINT_OPTIONS.map((option) => {
            const active = languageHint === option.key;
            return (
              <Pressable
                key={option.key}
                testID={`lang-hint-${option.key}`}
                disabled={isRecording}
                onPress={() => {
                  setLanguageHint(option.key);
                  setSampleIndex((prev) =>
                    resolveSampleIndexForHint(option.key, prev),
                  );
                }}
                style={[
                  styles.hintPill,
                  active && styles.hintPillActive,
                  isRecording && styles.hintPillDisabled,
                ]}
              >
                <Text
                  style={[
                    styles.hintPillText,
                    active && styles.hintPillTextActive,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.micStage}>
        <View style={styles.micWrapper}>
          {isRecording ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulseRing,
                {
                  transform: [{ scale: pulseScale }],
                  opacity: pulseOpacity,
                },
              ]}
            />
          ) : null}
          <Pressable
            testID="mic-button"
            onPress={() => void handleToggleRecording()}
            style={({ pressed }) => [
              styles.micButton,
              isRecording ? styles.micButtonRecording : styles.micButtonIdle,
              pressed && styles.micButtonPressed,
            ]}
          >
            {isRecording ? (
              <View style={styles.stopSquare} />
            ) : (
              <Text style={styles.micGlyph}>🎙️</Text>
            )}
          </Pressable>
        </View>

        <Text style={styles.micHint}>
          {isRecording
            ? activeMode === "simulated"
              ? "Streaming simulated speech... Tap to stop"
              : "Listening (Marathi / Hindi / English)... Tap to stop"
            : simulateMode
              ? "Tap to stream simulated trilingual voice note"
              : "Tap to dictate home-visit note"}
        </Text>
      </View>

      <View style={styles.languageRow}>
        <Text style={styles.langCaption}>Detected:</Text>
        {LANGUAGE_PILLS.map((pill) => {
          const active = detectedLanguages.includes(pill.code);
          return (
            <View
              key={pill.code}
              style={[styles.langPill, active && styles.langPillActive]}
            >
              <Text
                style={[styles.langText, active && styles.langTextActive]}
              >
                {pill.label}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.previewBox}>
        <Text style={styles.previewLabel}>Live Streaming Transcript</Text>
        <Text testID="live-transcript-preview" style={styles.previewText}>
          {transcript ||
            "Spoken Marathi, Hindi, and English clinical terms will stream here in real time..."}
        </Text>
      </View>

      {isFinalized && transcript.trim() ? (
        <Pressable
          testID="extract-record-button"
          onPress={() =>
            onFinalizedRef.current({
              text: transcript,
              detectedLanguages,
              mode: activeMode,
            })
          }
          style={({ pressed }) => [
            styles.extractRecordBtn,
            pressed && styles.micButtonPressed,
          ]}
        >
          <Text style={styles.extractRecordText}>Extract Record</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: "800",
    color: "#0F766E",
    letterSpacing: 0.7,
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  timerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  timerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  timerDotIdle: {
    backgroundColor: "#94A3B8",
  },
  timerDotActive: {
    backgroundColor: "#DC2626",
  },
  timerText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    fontVariant: ["tabular-nums"],
  },
  simToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  simLabelWrap: {
    flex: 1,
    gap: 2,
  },
  simTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1E293B",
  },
  simSubtitle: {
    fontSize: 11,
    color: "#64748B",
  },
  noticeBanner: {
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FCD34D",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  noticeText: {
    fontSize: 12,
    color: "#92400E",
    fontWeight: "600",
  },
  hintSection: {
    gap: 6,
  },
  hintCaption: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  hintRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  hintPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  hintPillActive: {
    backgroundColor: "#0F766E",
    borderColor: "#0F766E",
  },
  hintPillDisabled: {
    opacity: 0.6,
  },
  hintPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  hintPillTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  micStage: {
    alignItems: "center",
    paddingVertical: 8,
    gap: 10,
  },
  micWrapper: {
    width: 116,
    height: 116,
    alignItems: "center",
    justifyContent: "center",
  },
  pulseRing: {
    position: "absolute",
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#DC2626",
  },
  micButton: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0F172A",
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  micButtonIdle: {
    backgroundColor: "#0F766E",
  },
  micButtonRecording: {
    backgroundColor: "#DC2626",
  },
  micButtonPressed: {
    opacity: 0.85,
  },
  micGlyph: {
    fontSize: 32,
  },
  stopSquare: {
    width: 24,
    height: 24,
    borderRadius: 4,
    backgroundColor: "#FFFFFF",
  },
  micHint: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
    textAlign: "center",
  },
  languageRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  langCaption: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
    marginRight: 2,
  },
  langPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  langPillActive: {
    backgroundColor: "#CCFBF1",
    borderColor: "#0F766E",
  },
  langText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  langTextActive: {
    color: "#0F766E",
    fontWeight: "800",
  },
  previewBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12,
    minHeight: 74,
    gap: 4,
  },
  previewLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  previewText: {
    fontSize: 14,
    lineHeight: 20,
    color: "#0F172A",
  },
  extractRecordBtn: {
    backgroundColor: "#0F766E",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  extractRecordText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
