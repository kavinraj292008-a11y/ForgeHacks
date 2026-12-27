# Slang2STEM

Slang2STEM lets students explain core STEM concepts out loud in everyday language, slang, Tanglish, or Hinglish—separating **conceptual intuition** from **formal exam vocabulary**.

## Features

- **Voice Recorder (`/`)**: One-tap `MediaRecorder` capture (`audio/webm` with Safari `audio/mp4` fallback), `32 kbps` bitrate target, 90-second auto-stop, 4 MB upload guard, live timer, and audio preview.
- **Honest AI Grading (`/api/grade`)**: Uses `@google/genai` (`gemini-3.6-flash` with automatic `gemini-3.5-flash-lite` fallback, `ThinkingLevel.MINIMAL`, 18s timeout per attempt) with strict structured JSON output, prompt-injection guardrails, exact-quote checkpoint verification, deterministic `conceptScore` calculation, and `keyTerms`-based `examReadinessScore`.
- **Feedback & Slang-to-Exam Bridge**: Side-by-side **Concept Mastery** vs. **Exam Readiness** rings, phrase-to-textbook bridge cards, expandable atomic concept checklist, and an **Exam-Ready Answer** with browser `speechSynthesis` playback.
- **Teacher Diagnostic Matrix (`/teacher`)**: Recharts `ScatterChart` (Exam Readiness vs. Concept Mastery) with 4 labeled quadrants, highlighted **Strong Science, Needs Vocabulary** zone, topic filters, deterministic overlap jitter, and 8 pre-seeded demo submissions stored in `localStorage` alongside live student submissions.
- **Light / Dark Mode**: Optional theme toggle with pre-paint preference initialization.

## Topics Included

1. **Osmosis** (Biology)
2. **Newton's Third Law** (Physics)
3. **Recursion** (Computer Science)

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and add your Gemini API key:
   ```bash
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) for the student view and [http://localhost:3000/teacher](http://localhost:3000/teacher) for the teacher dashboard.

## Verification

```bash
npm run typecheck
npm run lint
npm run build
```

## Deploy to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket (confirm `.env.local` is not committed).
2. Import the project in Vercel.
3. Add the environment variable:
   - `GEMINI_API_KEY` — your Gemini API key (configured for Production and Preview).
4. Deploy. The `/api/grade` route runs on the Node.js runtime with `maxDuration = 60` and a 4 MB audio limit to stay safely under Vercel's 4.5 MB request body limit.

> **Note:** Student submissions shown on `/teacher` are stored in browser `localStorage` per device (pre-seeded with 8 demo students). For shared classroom persistence across devices, wire `src/lib/submissions.ts` to a database.
