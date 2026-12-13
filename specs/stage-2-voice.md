# Stage 2 Specification — Gemini Transcribe Live 1 Voice Pipeline

## 1. Objective
Enable real-time voice dictation in Marathi, Hindi, and English using **Gemini Transcribe Live 1**, streaming live text onto the screen and handing off the finalized transcript to Stage 1's extraction card.

## 2. Deliverables
1. **`src/services/geminiLiveTranscribe.ts`:**
   - Connects to Gemini Multimodal Live / Transcribe API configured with `gemini-transcribe-live-1`.
   - Captures microphone audio via `expo-audio` / `expo-av` (16kHz mono PCM / WAV chunk streaming).
   - Emits incremental `onPartialTranscript(text)` updates and final `onFinalTranscript({ text, detectedLanguages })`.
   - System instruction enforces strict **Devanagari (`देवनागरी`)** script preservation for both Marathi and Hindi speech (with explicit Marathi+English and Hindi+English few-shot examples), while preserving English medical terms, digits, and abbreviations (`ASHA`, `ANM`, `ANC`, `PNC`, `Hb`, `BP`, `SpO2`, `Pulse`, `Temp`, `Pentavalent`, `OPV`, `BCG`, `MR`, `IFA`, `AEFI`) in English without forced translation or Romanization.
   - Multi-language detection (`detectLanguages`) returns all detected languages (`["mr", "en"]`, `["hi", "en"]`, `["hi", "mr", "en"]`), defaulting unmarked Devanagari text to `["hi", "mr"]` (or the selected primary language hint).
2. **Voice Dictation Component (`src/components/VoiceDictationRecorder.tsx`):**
   - Optional language hint toggle row (`Auto (Marathi/Hindi/English)` | `मराठी + EN` | `हिंदी + EN`) above the microphone button to bias the live transcription prompt when desired.
   - Large 88px circular microphone button with animated pulse ring and elapsed timer (`00:14`).
   - Live streaming transcript box showing words as the user speaks.
   - Language indicator pills (`मराठी` / `हिंदी` / `English`).
   - **"Extract Record"** button on stop, automatically triggering Stage 1 extraction.
3. **Hackathon Demo Resilience Mode:**
   - If `EXPO_PUBLIC_GEMINI_API_KEY` is missing or network/WebSocket fails, gracefully surface a non-blocking banner and allow a **"Simulate Live Voice Dictation"** mode that streams one of the 6 trilingual transcripts word-by-word so live demos never stall.