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

const EMPTY_SUBMISSIONS: StudentSubmission[] = [];

let cachedRaw: string | null = null;
let cachedParsed: StudentSubmission[] = EMPTY_SUBMISSIONS;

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

export function getEmptySubmissionsSnapshot(): StudentSubmission[] {
  return EMPTY_SUBMISSIONS;
}

export function loadSubmissions(): StudentSubmission[] {
  if (typeof window === "undefined") {
    return EMPTY_SUBMISSIONS;
  }

  let raw: string | null = null;
  try {
    raw = localStorage.getItem(SUBMISSIONS_STORAGE_KEY);
  } catch {
    return EMPTY_SUBMISSIONS;
  }

  if (!raw) {
    cachedRaw = null;
    cachedParsed = EMPTY_SUBMISSIONS;
    return EMPTY_SUBMISSIONS;
  }

  if (raw === cachedRaw) {
    return cachedParsed;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.every(isValidSubmission)) {
      const realOnly = parsed.filter((entry) => !entry.isMock);
      if (realOnly.length !== parsed.length) {
        writeRaw(realOnly);
        return realOnly;
      }
      cachedRaw = raw;
      cachedParsed = realOnly;
      return realOnly;
    }
  } catch {
    // Fall through to reset malformed storage cleanly.
  }

  writeRaw(EMPTY_SUBMISSIONS);
  return EMPTY_SUBMISSIONS;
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

export function clearSubmissions(): void {
  writeRaw(EMPTY_SUBMISSIONS);
}

export function subscribeSubmissions(callback: () => void): () => void {
  window.addEventListener(SUBMISSIONS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SUBMISSIONS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
