"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Loader2,
  Mic,
  RotateCcw,
  Square,
} from "lucide-react";

type RecorderState = "idle" | "recording" | "recorded" | "submitting" | "graded";

const MAX_RECORDING_SECONDS = 90;
const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // 4 MB upload limit
const TARGET_AUDIO_BITRATE = 32_000; // 32 kbps keeps 90s well under 1 MB

export interface VoiceRecorderProps {
  questionId: string;
  questionTitle?: string;
  apiEndpoint?: string;
  disabled?: boolean;
  onGraded?: (result: unknown) => void;
  onError?: (message: string) => void;
  onBusyChange?: (busy: boolean) => void;
}

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
] as const;

function getSupportedMimeType(): string {
  if (
    typeof window === "undefined" ||
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function"
  ) {
    return "";
  }

  for (const candidate of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }

  return "";
}

function normalizeMimeType(mimeType: string): "audio/webm" | "audio/mp4" {
  return mimeType.toLowerCase().includes("mp4") ? "audio/mp4" : "audio/webm";
}

function startElapsedTimer(
  onTick: (seconds: number) => void,
  onLimitReached: () => void,
): number {
  const startedAt = Date.now();
  return window.setInterval(() => {
    const seconds = Math.floor((Date.now() - startedAt) / 1000);
    if (seconds >= MAX_RECORDING_SECONDS) {
      onLimitReached();
      return;
    }
    onTick(seconds);
  }, 250);
}

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function VoiceRecorder({
  questionId,
  questionTitle,
  apiEndpoint = "/api/grade",
  disabled = false,
  onGraded,
  onError,
  onBusyChange,
}: VoiceRecorderProps) {
  const [status, setStatus] = useState<RecorderState>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [autoStopped, setAutoStopped] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioMimeType, setAudioMimeType] = useState<"audio/webm" | "audio/mp4">(
    "audio/webm",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const isUnmountedRef = useRef(false);
  const startingRef = useRef(false);

  const isBusy = status === "recording" || status === "submitting";

  useEffect(() => {
    onBusyChange?.(isBusy);
    return () => {
      onBusyChange?.(false);
    };
  }, [isBusy, onBusyChange]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const revokePreviewUrl = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const reportError = useCallback(
    (message: string) => {
      if (isUnmountedRef.current) return;
      setErrorMessage(message);
      onError?.(message);
    },
    [onError],
  );

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
      clearTimer();
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        try {
          recorder.stop();
        } catch {
          // Ignore errors when stopping during unmount.
        }
      }
      mediaRecorderRef.current = null;
      stopTracks();
      revokePreviewUrl();
    };
  }, [clearTimer, revokePreviewUrl, stopTracks]);

  const startRecording = async () => {
    if (
      startingRef.current ||
      disabled ||
      status === "recording" ||
      status === "submitting"
    ) {
      return;
    }

    setErrorMessage(null);
    setAutoStopped(false);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      reportError(
        "Audio recording isn't supported in this browser. Please try Chrome, Edge, Firefox, or Safari.",
      );
      return;
    }

    startingRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (isUnmountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const preferredMime = getSupportedMimeType();
      const optionCandidates: Array<MediaRecorderOptions | undefined> = [];
      if (preferredMime) {
        optionCandidates.push({
          mimeType: preferredMime,
          audioBitsPerSecond: TARGET_AUDIO_BITRATE,
        });
        optionCandidates.push({ mimeType: preferredMime });
      }
      optionCandidates.push({ audioBitsPerSecond: TARGET_AUDIO_BITRATE });
      optionCandidates.push(undefined);

      let recorder: MediaRecorder | null = null;
      for (const options of optionCandidates) {
        try {
          recorder = options
            ? new MediaRecorder(stream, options)
            : new MediaRecorder(stream);
          break;
        } catch {
          // Try the next safer MediaRecorder configuration.
        }
      }

      if (!recorder) {
        stream.getTracks().forEach((track) => track.stop());
        reportError("Could not initialize the audio recorder in this browser.");
        return;
      }

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      revokePreviewUrl();
      setAudioUrl(null);
      setAudioBlob(null);
      setElapsedSeconds(0);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        clearTimer();
        stopTracks();
        mediaRecorderRef.current = null;
        if (!isUnmountedRef.current) {
          setStatus("idle");
          reportError("Something went wrong while recording. Please try again.");
        }
      };

      const activeRecorder = recorder;
      activeRecorder.onstop = () => {
        clearTimer();
        stopTracks();
        mediaRecorderRef.current = null;

        if (isUnmountedRef.current) return;

        const actualMime = normalizeMimeType(
          activeRecorder.mimeType || preferredMime || "audio/webm",
        );
        const blob = new Blob(chunksRef.current, { type: actualMime });
        chunksRef.current = [];

        if (blob.size === 0) {
          setStatus("idle");
          reportError("No audio was captured. Please try recording again.");
          return;
        }

        const nextUrl = URL.createObjectURL(blob);
        audioUrlRef.current = nextUrl;
        setAudioMimeType(actualMime);
        setAudioBlob(blob);
        setAudioUrl(nextUrl);
        setStatus("recorded");
      };

      activeRecorder.start();
      setStatus("recording");

      timerRef.current = startElapsedTimer(
        (seconds) => {
          setElapsedSeconds(seconds);
        },
        () => {
          clearTimer();
          setElapsedSeconds(MAX_RECORDING_SECONDS);
          setAutoStopped(true);
          if (activeRecorder.state === "recording") {
            activeRecorder.stop();
          }
        },
      );
    } catch (err) {
      stopTracks();
      mediaRecorderRef.current = null;

      if (err instanceof DOMException) {
        if (
          err.name === "NotAllowedError" ||
          err.name === "PermissionDeniedError"
        ) {
          reportError(
            "Microphone access was denied. Please allow microphone permissions and try again.",
          );
          return;
        }
        if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
          reportError(
            "No microphone was found. Please connect a microphone and try again.",
          );
          return;
        }
      }

      reportError("Could not start audio recording. Please try again.");
    } finally {
      startingRef.current = false;
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== "recording") return;
    clearTimer();
    recorder.stop();
  };

  const handleToggleRecording = () => {
    if (status === "recording") {
      stopRecording();
    } else {
      void startRecording();
    }
  };

  const handleReset = () => {
    if (status === "recording" || status === "submitting") return;
    revokePreviewUrl();
    setAudioUrl(null);
    setAudioBlob(null);
    setElapsedSeconds(0);
    setAutoStopped(false);
    setErrorMessage(null);
    setStatus("idle");
  };

  const handleGrade = async () => {
    if (
      !audioBlob ||
      status === "submitting" ||
      status === "graded" ||
      disabled
    ) {
      return;
    }

    if (audioBlob.size > MAX_AUDIO_BYTES) {
      reportError(
        "Recording is larger than the 4 MB upload limit. Please re-record a shorter explanation.",
      );
      return;
    }

    setErrorMessage(null);
    setStatus("submitting");

    const extension = audioMimeType === "audio/mp4" ? "mp4" : "webm";
    const formData = new FormData();
    formData.append("audio", audioBlob, `explanation.${extension}`);
    formData.append("questionId", questionId);

    try {
      const response = await fetch(apiEndpoint, {
        method: "POST",
        body: formData,
      });

      const contentType = response.headers.get("content-type") ?? "";
      const payload = contentType.includes("application/json")
        ? await response.json()
        : null;

      if (!response.ok) {
        const serverMessage =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : response.status === 404
              ? `Grading endpoint (${apiEndpoint}) isn't available yet.`
              : `Failed to grade explanation (HTTP ${response.status}).`;
        throw new Error(serverMessage);
      }

      if (!isUnmountedRef.current) {
        setStatus("graded");
        onGraded?.(payload);
      }
    } catch (err) {
      if (!isUnmountedRef.current) {
        setStatus("recorded");
        const message =
          err instanceof Error
            ? err.message
            : "Network error while sending your explanation for grading.";
        reportError(message);
      }
    }
  };

  const isRecording = status === "recording";
  const isSubmitting = status === "submitting";
  const isGraded = status === "graded";
  const remainingSeconds = Math.max(0, MAX_RECORDING_SECONDS - elapsedSeconds);
  const hasRecording =
    (status === "recorded" || status === "submitting" || status === "graded") &&
    audioUrl !== null;

  const statusLabel = isRecording
    ? "Recording"
    : isSubmitting
      ? "Grading"
      : isGraded
        ? "Graded"
        : hasRecording
          ? "Ready to grade"
          : "Voice studio";

  return (
    <section
      aria-label="Voice studio"
      className="flex h-full flex-col justify-between gap-10"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
        <p
          aria-live="polite"
          className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted"
        >
          <span
            aria-hidden="true"
            className={`inline-block h-2 w-2 rounded-full ${
              isRecording ? "bg-clay" : "bg-ink/35"
            }`}
          />
          <span className={isRecording ? "font-medium text-clay" : "text-ink"}>
            {statusLabel}
          </span>
        </p>

        <p className="flex items-center gap-3 font-mono text-xs tabular-nums text-ink-muted">
          {hasRecording && (
            <span className="border-r border-hairline pr-3 uppercase tracking-[0.12em]">
              {audioMimeType === "audio/mp4" ? "m4a" : "webm"}
            </span>
          )}
          <time>
            {formatDuration(elapsedSeconds)} /{" "}
            {formatDuration(MAX_RECORDING_SECONDS)}
          </time>
        </p>
      </header>

      {!hasRecording ? (
        <figure className="flex flex-1 flex-col items-center justify-center py-10 text-center lg:py-14">
          <span className="relative mb-8 inline-flex h-44 w-44 items-center justify-center">
            {isRecording ? (
              <>
                <span
                  aria-hidden="true"
                  className="animate-clay-pulse absolute inset-4 rounded-full border border-clay"
                />
                <span
                  aria-hidden="true"
                  className="absolute inset-4 rounded-full border border-clay/45"
                />
              </>
            ) : (
              <span
                aria-hidden="true"
                className="absolute inset-3 rounded-full border border-hairline"
              />
            )}

            <button
              type="button"
              onClick={handleToggleRecording}
              disabled={disabled}
              aria-pressed={isRecording}
              aria-label={isRecording ? "Stop recording" : "Start recording"}
              className={`relative z-10 flex h-28 w-28 cursor-pointer items-center justify-center rounded-full bg-clay text-clay-ink transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-4 focus-visible:ring-offset-canvas active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
                isRecording ? "bg-ink text-button-ink" : ""
              }`}
            >
              {isRecording ? (
                <Square className="h-8 w-8 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="h-10 w-10 stroke-[1.6]" aria-hidden="true" />
              )}
            </button>
          </span>

          <figcaption className="max-w-sm space-y-2">
            <p className="font-serif text-3xl leading-tight text-ink">
              {isRecording ? (
                "Listening closely…"
              ) : questionTitle ? (
                <>
                  Explain <em>{questionTitle}</em> aloud
                </>
              ) : (
                "Begin your explanation"
              )}
            </p>
            <p className="text-sm leading-relaxed text-ink-muted">
              {isRecording
                ? `${remainingSeconds}s remaining before auto-stop. Tap to finish when ready.`
                : "One tap to record, one tap to stop. Casual language, Tanglish, Hinglish, and analogies all count."}
            </p>
          </figcaption>
        </figure>
      ) : (
        <figure className="flex flex-1 flex-col justify-center gap-8 py-6 lg:py-10">
          <figcaption className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
              Captured take · {formatDuration(elapsedSeconds)}
            </p>
            <p className="font-serif text-3xl leading-tight text-ink">
              Review before grading
            </p>
          </figcaption>

          <audio
            controls
            preload="metadata"
            src={audioUrl}
            className="w-full rounded-sm border border-hairline bg-surface p-1"
          />

          {autoStopped && (
            <p className="border-l-2 border-clay pl-3 font-mono text-xs text-ink-muted">
              Reached the 90-second cap — recording stopped automatically.
            </p>
          )}

          <menu className="flex flex-wrap items-center gap-6 pt-2">
            <li>
              <button
                type="button"
                onClick={() => void handleGrade()}
                disabled={disabled || isSubmitting || isGraded}
                className="inline-flex cursor-pointer items-center gap-2.5 rounded-sm bg-ink px-6 py-3.5 text-sm font-medium tracking-wide text-button-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-55"
              >
                {isSubmitting ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    Grading Explanation…
                  </>
                ) : isGraded ? (
                  <>
                    <Check className="h-4 w-4 text-clay" aria-hidden="true" />
                    Explanation Graded
                  </>
                ) : (
                  "Grade Explanation"
                )}
              </button>
            </li>

            <li>
              <button
                type="button"
                onClick={handleReset}
                disabled={disabled || isSubmitting}
                className="inline-flex cursor-pointer items-center gap-2 border-b border-hairline-strong pb-1 font-mono text-xs uppercase tracking-[0.14em] text-ink-muted transition-colors hover:border-ink hover:text-ink focus-visible:outline-none focus-visible:text-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Re-record
              </button>
            </li>
          </menu>
        </figure>
      )}

      {errorMessage ? (
        <aside
          role="alert"
          className="flex items-start gap-2.5 border-l-2 border-clay bg-clay-soft/60 px-4 py-3 text-sm leading-relaxed text-ink"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-clay"
            aria-hidden="true"
          />
          <span>{errorMessage}</span>
        </aside>
      ) : (
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-4 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
          <span>32 kbps · max 90s / 4 mb</span>
          <span>Audio stays private until graded</span>
        </footer>
      )}
    </section>
  );
}
