import { useCallback, useEffect, useRef, useState } from "react";

// Minimal types for the Web Speech API (not in TS DOM lib by default)
type SpeechRecognitionAlternativeLike = { transcript: string };
type SpeechRecognitionResultLike = {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
  length: number;
};
type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
};
type SpeechRecognitionErrorEventLike = { error: string };

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export interface UseSpeechRecognitionOptions {
  lang?: string;
  /** Called with the latest combined transcript (final + interim) on every update. */
  onTranscript?: (text: string) => void;
}

export function useSpeechRecognition(options: UseSpeechRecognitionOptions = {}) {
  const { lang = "en-US", onTranscript } = options;
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef<string>("");
  const baseTextRef = useRef<string>("");
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    setSupported(isSpeechRecognitionSupported());
  }, []);

  const stop = useCallback(() => {
    const r = recognitionRef.current;
    if (r) {
      try {
        r.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
  }, []);

  const start = useCallback(
    async (initialText: string = "") => {
      const Ctor = getRecognitionCtor();
      if (!Ctor) {
        setError("Speech recognition is not supported in this browser.");
        return;
      }

      // Ask for mic permission explicitly so the user gets a clear prompt.
      try {
        if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          // We don't need the stream itself — recognition will request its own.
          stream.getTracks().forEach((t) => t.stop());
        }
      } catch {
        setError("Microphone permission denied. Please allow access and try again.");
        return;
      }

      setError(null);
      finalTranscriptRef.current = "";
      // Always start fresh — don't append to previous input
      baseTextRef.current = "";

      const recognition = new Ctor();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        let interim = "";
        // Reset final transcript on each new result event to prevent accumulation
        let finalThisSession = "";
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0].transcript;
          if (result.isFinal) {
            finalThisSession += text;
          } else {
            interim += text;
          }
        }
        finalTranscriptRef.current = finalThisSession;
        const combined = (finalTranscriptRef.current + interim).trimStart();
        onTranscriptRef.current?.(combined);
      };

      recognition.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") return;
        setError(`Speech recognition error: ${e.error}`);
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
        setListening(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not start recording");
        setListening(false);
      }
    },
    [lang],
  );

  useEffect(() => {
    return () => {
      const r = recognitionRef.current;
      if (r) {
        try {
          r.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  return { listening, error, supported, start, stop };
}
