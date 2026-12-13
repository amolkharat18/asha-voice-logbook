GOAL:    A viewer immediately grasps how ASHA Voice Logbook turns trilingual field speech into deterministic high-risk triage and PHC escalation.
OUTPUT:  HyperFrames, 1080 x 1920, 30 fps
TIME:    ~40-45 s x 30 fps (exact duration set from audio_meta.json voiceover + 2.5 s end card)
LOOK:    Ground #F1F5F9 with subtle radial teal wash (#E6F4F1 at 35% opacity);
         Ink #0F172A; Accent #0F766E (ASHA teal) and #DC2626 (High-Risk crimson, reserved for clinical risk moments) and #1D4ED8 (PHC Supervisor blue);
         Display face Inter 800, 56 px, -2% tracking; Body/caption face Inter 700, 44 px;
         Phone stage: 396 x 856 px matte slate bezel (#0F172A, 42 px radius, 12 px border) with 0 24px 60px rgba(15,23,42,0.22) contact shadow, positioned at top 326 px (inside 168-1330 px vertical safe band).
OBJECTS: Real captured Expo mobile screens (01-login.png through 08-supervisor-export.png) staged inside the phone screen slot, plus kinetic headline anchor and word-timed captions at top 1212 px.
MOTION:  Enter ease power3.out (14 frames), Move ease power2.inOut (12 frames), Exit ease power2.in (8 frames). One hero move per shot.
SHOTS:   7 sequential beats timed directly to the HeyGen narration word timestamps (hook -> login -> dictate -> risk -> sqlite -> supervisor -> outro).
BANNED:  Dark void background, neon glow/bloom/particles, purple/blue mesh gradients, floating 3-card rows, docked corner logos, text below 28 px, content outside y:168-1330 px, text under right action rail, same entrance on every beat.
QA:      Snapshot midpoint of every scene + frame 0 + end card; verify 80% title-safe margins, crisp readable phone screens, non-overlapping kinetic captions, and ffprobe audio LUFS/peak.
