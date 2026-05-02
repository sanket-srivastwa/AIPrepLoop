import { useCallback, useEffect, useRef, useState } from "react";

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
  onTranscript?: (text: string) => void;
}

export function useSpeechRecognition(options: UseSpeechRecognitionOptions = {}) {
  const { lang = "en-US", onTranscript } = options;
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  const sessionIdRef = useRef(0);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    setSupported(isSpeechRecognitionSupported());
  }, []);

const stop = useCallback(() => {
    sessionIdRef.current += 1; // invalidate current session
    const r = recognitionRef.current;
    if (r) {
      // Null out handlers FIRST so no late-firing events get through
      r.onresult = null;
      r.onerror = null;
      r.onend = null;
      try { r.stop(); } catch { /* ignore */ }
      recognitionRef.current = null;
    }
    setListening(false);
  }, []);

  const start = useCallback(async () => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setError("Speech recognition is not supported in this browser.");
      return;
    }

  // Stop any existing session first — null handlers before stopping
    if (recognitionRef.current) {
      recognitionRef.current.onresult = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.onend = null;
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
      recognitionRef.current = null;
    }

    // Ask mic permission
    try {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      }
    } catch {
      setError("Microphone permission denied. Please allow access and try again.");
      return;
    }

    setError(null);

    // New session — increment ID so stale callbacks are ignored
    sessionIdRef.current += 1;
    const thisSession = sessionIdRef.current;

    // These track ONLY this session's transcript
    let sessionFinal = "";
    let sessionInterim = "";

    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      // Ignore if this session was cancelled
      if (sessionIdRef.current !== thisSession) return;

      sessionFinal = "";
      sessionInterim = "";

      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0].transcript;
        if (result.isFinal) {
          sessionFinal += text;
        } else {
          sessionInterim += text;
        }
      }

      const combined = (sessionFinal + sessionInterim).trimStart();
      onTranscriptRef.current?.(combined);
    };

    recognition.onerror = (e) => {
      if (sessionIdRef.current !== thisSession) return;
      if (e.error === "no-speech" || e.error === "aborted") return;
      setError(`Speech recognition error: ${e.error}`);
      setListening(false);
    };

    recognition.onend = () => {
      if (sessionIdRef.current !== thisSession) return;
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
  }, [lang]);

  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      const r = recognitionRef.current;
      if (r) { try { r.stop(); } catch { /* ignore */ } }
    };
  }, []);

  return { listening, error, supported, start, stop };
}
