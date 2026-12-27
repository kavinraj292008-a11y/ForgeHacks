import type { StemSubject } from "@/data/questions";

export const SUBMISSIONS_STORAGE_KEY = "slang2stem-submissions-v1";
const SUBMISSIONS_EVENT = "slang2stem-submissions-change";

export type QuadrantKey =
  | "strong-science"
  | "exam-ready"
  | "needs-support"
  | "rote-memorizer";

export interface StudentSubmission {
  id: string;
  studentName: string;
  questionId: string;
  questionTitle: string;
  subject: StemSubject;
  conceptScore: number;
  examReadinessScore: number;
  detectedStyle: string;
  createdAt: string;
  isMock?: boolean;
}

export interface QuadrantMeta {
  key: QuadrantKey;
  label: string;
  shortLabel: string;
  description: string;
  highlighted?: boolean;
}

export const QUADRANT_META: Record<QuadrantKey, QuadrantMeta> = {
  "strong-science": {
    key: "strong-science",
    label: "Strong Science, Needs Vocabulary",
    shortLabel: "Needs Vocabulary",
    description: "Understands the core idea — coach formal exam terms.",
    highlighted: true,
  },
  "exam-ready": {
    key: "exam-ready",
    label: "Exam Ready",
    shortLabel: "Exam Ready",
    description: "Solid concept intuition backed by precise terminology.",
  },
  "needs-support": {
    key: "needs-support",
    label: "Needs 1-on-1 Support",
    shortLabel: "1-on-1 Support",
    description: "Revisit the core mental model together before vocabulary.",
  },
  "rote-memorizer": {
    key: "rote-memorizer",
    label: "Rote Memorizer",
    shortLabel: "Rote Memorizer",
    description: "Uses formal words, but core intuition needs checking.",
  },
};

export function getQuadrantKey(
  conceptScore: number,
  examReadinessScore: number,
): QuadrantKey {
  if (conceptScore >= 50 && examReadinessScore < 50) return "strong-science";
  if (conceptScore >= 50 && examReadinessScore >= 50) return "exam-ready";
  if (conceptScore < 50 && examReadinessScore >= 50) return "rote-memorizer";
  return "needs-support";
}

export const SEED_SUBMISSIONS: StudentSubmission[] = [
  {
    id: "seed-priya",
    studentName: "Priya K.",
    questionId: "osmosis",
    questionTitle: "Osmosis",
    subject: "Biology",
    conceptScore: 100,
    examReadinessScore: 28,
    detectedStyle: "Tanglish",
    createdAt: "2026-12-27T09:15:00.000Z",
    isMock: true,
  },
  {
    id: "seed-rohan",
    studentName: "Rohan M.",
    questionId: "newtons-third-law",
    questionTitle: "Newton's Third Law",
    subject: "Physics",
    conceptScore: 75,
    examReadinessScore: 34,
    detectedStyle: "Hinglish",
    createdAt: "2026-12-27T09:42:00.000Z",
    isMock: true,
  },
  {
    id: "seed-kavya",
    studentName: "Kavya R.",
    questionId: "recursion",
    questionTitle: "Recursion",
    subject: "Computer Science",
    conceptScore: 100,
    examReadinessScore: 42,
    detectedStyle: "Casual English",
    createdAt: "2026-12-27T10:05:00.000Z",
    isMock: true,
  },
  {
    id: "seed-ananya",
    studentName: "Ananya S.",
    questionId: "osmosis",
    questionTitle: "Osmosis",
    subject: "Biology",
    conceptScore: 100,
    examReadinessScore: 91,
    detectedStyle: "Formal English",
    createdAt: "2026-12-27T10:20:00.000Z",
    isMock: true,
  },
  {
    id: "seed-daniel",
    studentName: "Daniel O.",
    questionId: "recursion",
    questionTitle: "Recursion",
    subject: "Computer Science",
    conceptScore: 75,
    examReadinessScore: 84,
    detectedStyle: "Formal English",
    createdAt: "2026-12-27T10:48:00.000Z",
    isMock: true,
  },
  {
    id: "seed-marcus",
    studentName: "Marcus T.",
    questionId: "newtons-third-law",
    questionTitle: "Newton's Third Law",
    subject: "Physics",
    conceptScore: 25,
    examReadinessScore: 82,
    detectedStyle: "Formal English",
    createdAt: "2026-12-27T11:10:00.000Z",
    isMock: true,
  },
  {
    id: "seed-sneha",
    studentName: "Sneha P.",
    questionId: "osmosis",
    questionTitle: "Osmosis",
    subject: "Biology",
    conceptScore: 25,
    examReadinessScore: 68,
    detectedStyle: "Formal English",
    createdAt: "2026-12-27T11:32:00.000Z",
    isMock: true,
  },
  {
    id: "seed-arjun",
    studentName: "Arjun V.",
    questionId: "recursion",
    questionTitle: "Recursion",
    subject: "Computer Science",
    conceptScore: 25,
    examReadinessScore: 24,
    detectedStyle: "Casual English",
    createdAt: "2026-12-27T11:55:00.000Z",
    isMock: true,
  },
];

let cachedRaw: string | null = null;
let cachedParsed: StudentSubmission[] = SEED_SUBMISSIONS;

function isValidSubmission(item: unknown): item is StudentSubmission {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Partial<StudentSubmission>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.studentName === "string" &&
    typeof candidate.questionId === "string" &&
    typeof candidate.questionTitle === "string" &&
    typeof candidate.conceptScore === "number" &&
    typeof candidate.examReadinessScore === "number" &&
    typeof candidate.createdAt === "string" &&
    candidate.createdAt.trim().length > 0 &&
    !Number.isNaN(Date.parse(candidate.createdAt))
  );
}

function writeRaw(submissions: StudentSubmission[]) {
  const serialized = JSON.stringify(submissions);
  let persisted = false;
  try {
    localStorage.setItem(SUBMISSIONS_STORAGE_KEY, serialized);
    persisted = true;
  } catch {
    // Ignore storage quota/access errors and avoid dispatching update loops.
  }
  cachedParsed = submissions;
  if (persisted) {
    cachedRaw = serialized;
    window.dispatchEvent(new Event(SUBMISSIONS_EVENT));
  }
}

export function loadSubmissions(): StudentSubmission[] {
  if (typeof window === "undefined") {
    return SEED_SUBMISSIONS;
  }

  let raw: string | null = null;
  try {
    raw = localStorage.getItem(SUBMISSIONS_STORAGE_KEY);
  } catch {
    return SEED_SUBMISSIONS;
  }

  if (!raw) {
    writeRaw(SEED_SUBMISSIONS);
    return cachedParsed;
  }

  if (raw === cachedRaw) {
    return cachedParsed;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isValidSubmission)) {
      cachedRaw = raw;
      cachedParsed = parsed;
      return cachedParsed;
    }
  } catch {
    // Fall through to re-seed corrupted storage.
  }

  writeRaw(SEED_SUBMISSIONS);
  return cachedParsed;
}

export function saveSubmission(
  entry: Omit<StudentSubmission, "id" | "createdAt" | "isMock">,
): StudentSubmission {
  const existing = loadSubmissions();
  const nextSubmission: StudentSubmission = {
    ...entry,
    id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    isMock: false,
  };
  writeRaw([nextSubmission, ...existing]);
  return nextSubmission;
}

export function resetSubmissionsToSeed(): void {
  writeRaw(SEED_SUBMISSIONS);
}

export function subscribeSubmissions(callback: () => void): () => void {
  window.addEventListener(SUBMISSIONS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SUBMISSIONS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
