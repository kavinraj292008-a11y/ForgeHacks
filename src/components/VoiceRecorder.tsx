"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  RotateCcw,
  Send,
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

  return (
    <section
      aria-label="Voice recorder"
      className="relative flex flex-col items-center rounded-3xl border border-border bg-surface px-6 py-10 shadow-sm sm:px-10 sm:py-12"
    >
      <div
        className="flex h-7 items-center gap-2 rounded-full border border-border bg-surface-muted px-3 text-xs font-medium"
        aria-live="polite"
      >
        {isRecording ? (
          <>
            <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
            </span>
            <span className="text-rose-600 dark:text-rose-400">Recording</span>
            <span className="font-mono tabular-nums text-foreground">
              {formatDuration(elapsedSeconds)} / {formatDuration(MAX_RECORDING_SECONDS)}
            </span>
          </>
        ) : hasRecording ? (
          <>
            <span className="text-foreground">Recording ready</span>
            <span className="font-mono tabular-nums text-muted">
              {formatDuration(elapsedSeconds)}
            </span>
            <span className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted">
              {audioMimeType === "audio/mp4" ? "mp4" : "webm"}
            </span>
          </>
        ) : (
          <span className="text-muted">Ready to record</span>
        )}
      </div>

      {!hasRecording ? (
        <>
          <div className="relative my-8 flex items-center justify-center">
            {isRecording ? (
              <>
                <div
                  className="absolute h-44 w-44 animate-ping rounded-full bg-rose-500/15 [animation-duration:1800ms]"
                  aria-hidden="true"
                />
                <div
                  className="absolute h-36 w-36 rounded-full border border-rose-500/35 bg-rose-500/10"
                  aria-hidden="true"
                />
              </>
            ) : (
              <>
                <div
                  className="absolute h-44 w-44 rounded-full border border-accent/15"
                  aria-hidden="true"
                />
                <div
                  className="absolute h-36 w-36 rounded-full bg-accent/10"
                  aria-hidden="true"
                />
              </>
            )}

            <button
              type="button"
              onClick={handleToggleRecording}
              disabled={disabled}
              aria-pressed={isRecording}
              aria-label={isRecording ? "Stop recording" : "Start recording"}
              className={`relative z-10 flex h-24 w-24 items-center justify-center rounded-full shadow-lg transition-all focus-visible:outline-none focus-visible:ring-4 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
                isRecording
                  ? "bg-rose-600 text-white shadow-rose-500/30 hover:bg-rose-500 focus-visible:ring-rose-500/35"
                  : "bg-accent text-white shadow-accent/25 hover:scale-105 hover:brightness-105 focus-visible:ring-accent/35 dark:text-slate-950"
              }`}
            >
              {isRecording ? (
                <Square
                  className="h-9 w-9 fill-current"
                  aria-hidden="true"
                />
              ) : (
                <Mic className="h-10 w-10" aria-hidden="true" />
              )}
            </button>
          </div>

          <p className="text-center text-sm font-medium text-foreground">
            {isRecording ? (
              "Tap to stop when you're done"
            ) : questionTitle ? (
              <>
                Tap to explain{" "}
                <span className="text-accent-foreground">{questionTitle}</span>
              </>
            ) : (
              "Tap to record your explanation"
            )}
          </p>
          <p className="mt-1 text-center text-xs text-muted">
            {isRecording
              ? `${remainingSeconds}s left before the 90-second auto-stop.`
              : "One tap to start, one tap to stop (up to 90 seconds)."}
          </p>
        </>
      ) : (
        <div className="mt-7 w-full max-w-md space-y-5">
          <div className="rounded-2xl border border-border bg-surface-muted/60 p-4">
            <p className="mb-2 text-xs font-medium text-muted">
              Preview your recording
            </p>
            <audio
              controls
              preload="metadata"
              src={audioUrl}
              className="h-10 w-full"
            />
            {autoStopped && (
              <p className="mt-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                Reached the 90-second limit — recording stopped automatically.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => void handleGrade()}
              disabled={disabled || isSubmitting || isGraded}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-accent/20 transition-all hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-950"
            >
              {isSubmitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Grading...
                </>
              ) : isGraded ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Graded
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Grade My Explanation
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleReset}
              disabled={disabled || isSubmitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Re-record
            </button>
          </div>
        </div>
      )}

      {status === "graded" && (
        <div
          role="status"
          className="mt-5 flex w-full max-w-md items-center gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Explanation submitted and graded successfully.</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-5 flex w-full max-w-md items-start gap-2.5 rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-left text-xs leading-relaxed text-rose-700 dark:text-rose-300"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{errorMessage}</span>
        </div>
      )}
    </section>
  );
}
