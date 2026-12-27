import {
  ApiError,
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Schema,
} from "@google/genai";
import { STEM_QUESTIONS } from "@/data/questions";
import type { GradeResult } from "@/types/grade";

const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // 4 MB limit (safely under Vercel's 4.5 MB body limit)
const GRADING_TIMEOUT_MS = 30_000; // 30 seconds

const GRADE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description:
        "Natural transcription of the student audio, preserving Tanglish, Hinglish, regional code-switching, and slang words faithfully.",
    },
    detectedStyle: {
      type: Type.STRING,
      description:
        "Speaking style detected, e.g., Tanglish, Hinglish, Casual English, Mixed Slang, or Formal English.",
    },
    conceptScore: {
      type: Type.NUMBER,
      description:
        "Integer from 0 to 100 based strictly on how many atomicConcepts were proven (passedCount / totalConcepts * 100).",
    },
    examReadinessScore: {
      type: Type.NUMBER,
      description:
        "Integer from 0 to 100 based on how much formal textbook terminology was used accurately.",
    },
    checkpoints: {
      type: Type.ARRAY,
      description:
        "Exactly one evaluation object per provided atomicConcept, in the same order.",
      items: {
        type: Type.OBJECT,
        properties: {
          concept: {
            type: Type.STRING,
            description: "The exact atomic concept text being evaluated.",
          },
          passed: {
            type: Type.BOOLEAN,
            description:
              "True if the student demonstrated understanding of this concept, even via slang, analogy, or Tanglish/Hinglish.",
          },
          studentQuote: {
            type: Type.STRING,
            description:
              "Exact short quote from the transcript proving this concept, or empty string if missed.",
          },
          reason: {
            type: Type.STRING,
            description:
              "Concise explanation of why the concept passed or what was missing.",
          },
        },
        required: ["concept", "passed", "studentQuote", "reason"],
      },
    },
    slangToExamBridge: {
      type: Type.ARRAY,
      description:
        "Mappings from the student's casual, slang, analogy, Tanglish, or Hinglish phrases to formal textbook terminology.",
      items: {
        type: Type.OBJECT,
        properties: {
          studentPhrase: {
            type: Type.STRING,
            description: "Phrase the student actually said.",
          },
          textbookTerm: {
            type: Type.STRING,
            description: "Corresponding formal STEM exam term.",
          },
          whyItMaps: {
            type: Type.STRING,
            description: "Brief explanation connecting the intuition to the term.",
          },
        },
        required: ["studentPhrase", "textbookTerm", "whyItMaps"],
      },
    },
    polishedAnswer: {
      type: Type.STRING,
      description:
        "Crisp, exam-ready English answer rewritten from the student's own logic and phrasing.",
    },
    encouragement: {
      type: Type.STRING,
      description:
        "One warm sentence validating the student's intuition before suggesting terminology upgrades.",
    },
  },
  required: [
    "transcript",
    "detectedStyle",
    "conceptScore",
    "examReadinessScore",
    "checkpoints",
    "slangToExamBridge",
    "polishedAnswer",
    "encouragement",
  ],
};

function normalizeAudioMimeType(rawMime: string): string {
  const base = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (base === "audio/mp4" || base === "audio/m4a" || base === "audio/x-m4a") {
    return "audio/m4a";
  }
  if (base.startsWith("audio/")) {
    return base;
  }
  return "audio/webm";
}

function getErrorStatus(err: unknown): number | undefined {
  if (err instanceof ApiError && typeof err.status === "number") {
    return err.status;
  }
  if (err && typeof err === "object" && "status" in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === "number") return status;
  }
  return undefined;
}

function isAbortOrTimeoutError(err: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  if (err instanceof Error && err.name === "AbortError") return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return msg.includes("timeout") || msg.includes("deadline_exceeded");
  }
  return false;
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function buildGradingPrompt(
  subject: string,
  title: string,
  prompt: string,
  atomicConcepts: string[],
  modelAnswer: string,
): string {
  const conceptsList = atomicConcepts
    .map((concept, index) => `${index + 1}. ${concept}`)
    .join("\n");

  return `You are Slang2STEM, a warm, rigorous STEM concept grader who separates conceptual understanding from textbook vocabulary.

A student recorded a voice explanation for this question:
- Subject: ${subject}
- Topic: ${title}
- Prompt: ${prompt}

Binary atomic concepts to evaluate (check every single one in this exact order):
${conceptsList}

Reference model textbook answer (use for formal terminology alignment only — do NOT penalize students for avoiding textbook wording in their conceptScore):
${modelAnswer}

Instructions:
1. Transcribe the audio naturally in "transcript". Preserve Tanglish, Hinglish, regional code-switching, slang, and filler words faithfully instead of translating them away.
2. Identify the speaking style in "detectedStyle" (e.g., "Tanglish", "Hinglish", "Casual English", "Formal English").
3. Evaluate all ${atomicConcepts.length} atomicConcepts strictly in order inside "checkpoints". Mark "passed": true whenever the student genuinely proves the idea using everyday language, analogies, Tanglish, or Hinglish. Use the exact concept text for "concept", quote the relevant phrase in "studentQuote" (or "" if missed), and give a brief "reason".
4. Set "conceptScore" strictly to the percentage of atomicConcepts passed: Math.round((passedCount / ${atomicConcepts.length}) * 100).
5. Set "examReadinessScore" (0-100) based purely on how accurately the student used formal exam/textbook terminology.
6. Build "slangToExamBridge" mapping actual casual, slang, analogy, or code-switched phrases from the student's transcript to their formal textbook equivalents and briefly explain why each maps.
7. Write "polishedAnswer" in crisp, exam-ready English built directly on the student's own logic (fill gentle gaps only if needed so it is accurate for exams).
8. Write "encouragement" as exactly 1 warm sentence that validates their intuition first.`;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "Server is missing GEMINI_API_KEY configuration." },
      { status: 500 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { error: "Invalid multipart form data." },
      { status: 400 },
    );
  }

  const audio = formData.get("audio");
  const rawQuestionId = formData.get("questionId");

  if (!(audio instanceof Blob) || audio.size === 0) {
    return Response.json(
      { error: "Missing or empty audio file in 'audio' field." },
      { status: 400 },
    );
  }

  if (audio.size > MAX_AUDIO_BYTES) {
    return Response.json(
      { error: "Audio file is too large. Please keep recordings under 4 MB." },
      { status: 413 },
    );
  }

  if (typeof rawQuestionId !== "string" || rawQuestionId.trim() === "") {
    return Response.json(
      { error: "Missing or invalid 'questionId' field." },
      { status: 400 },
    );
  }

  const question = STEM_QUESTIONS.find((q) => q.id === rawQuestionId.trim());
  if (!question) {
    return Response.json(
      { error: `Unknown questionId: ${rawQuestionId.trim()}` },
      { status: 404 },
    );
  }

  const mimeType = normalizeAudioMimeType(audio.type);
  const arrayBuffer = await audio.arrayBuffer();
  const base64Audio = Buffer.from(arrayBuffer).toString("base64");

  const ai = new GoogleGenAI({ apiKey });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, GRADING_TIMEOUT_MS);

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                data: base64Audio,
                mimeType,
              },
            },
            {
              text: buildGradingPrompt(
                question.subject,
                question.title,
                question.prompt,
                question.atomicConcepts,
                question.modelAnswer,
              ),
            },
          ],
        },
      ],
      config: {
        abortSignal: controller.signal,
        responseMimeType: "application/json",
        responseSchema: GRADE_RESPONSE_SCHEMA,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    });

    const rawText = response.text;
    if (!rawText) {
      return Response.json(
        { error: "Gemini returned an empty grading response." },
        { status: 502 },
      );
    }

    let parsed: GradeResult;
    try {
      parsed = JSON.parse(rawText) as GradeResult;
    } catch {
      return Response.json(
        { error: "Failed to parse structured JSON response from Gemini." },
        { status: 502 },
      );
    }

    const checkpoints = Array.isArray(parsed.checkpoints)
      ? parsed.checkpoints
      : [];
    const passedCount = checkpoints.filter((c) => Boolean(c.passed)).length;
    const conceptScore =
      checkpoints.length === question.atomicConcepts.length
        ? Math.round((passedCount / question.atomicConcepts.length) * 100)
        : clampScore(parsed.conceptScore);

    const result: GradeResult = {
      transcript: typeof parsed.transcript === "string" ? parsed.transcript : "",
      detectedStyle:
        typeof parsed.detectedStyle === "string"
          ? parsed.detectedStyle
          : "Casual English",
      conceptScore,
      examReadinessScore: clampScore(parsed.examReadinessScore),
      checkpoints,
      slangToExamBridge: Array.isArray(parsed.slangToExamBridge)
        ? parsed.slangToExamBridge
        : [],
      polishedAnswer:
        typeof parsed.polishedAnswer === "string" ? parsed.polishedAnswer : "",
      encouragement:
        typeof parsed.encouragement === "string" ? parsed.encouragement : "",
    };

    return Response.json(result, { status: 200 });
  } catch (err) {
    console.error("Error in /api/grade:", err);

    const status = getErrorStatus(err);
    const message = err instanceof Error ? err.message.toLowerCase() : "";

    if (isAbortOrTimeoutError(err, controller.signal) || status === 504) {
      return Response.json(
        { error: "Grading timed out — try a shorter recording" },
        { status: 504 },
      );
    }

    if (status === 429 || message.includes("resource_exhausted")) {
      return Response.json(
        { error: "High demand right now — please try again in a few seconds" },
        { status: 429 },
      );
    }

    if (status === 503 || message.includes("unavailable")) {
      return Response.json(
        { error: "AI grader is temporarily busy — please retry" },
        { status: 503 },
      );
    }

    return Response.json(
      { error: "Failed to grade audio explanation with Gemini." },
      { status: 500 },
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
