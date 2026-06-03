"use client";

import { useCallback, useRef, useState } from "react";
import type { MouthShape } from "@/types";

export function useLipSync(): {
  mouthShape: MouthShape;
  startSpeaking: (utterance: SpeechSynthesisUtterance) => void;
  startSpeakingFromBuffer: (arrayBuffer: ArrayBuffer, onEnd: () => void) => void;
  startSpeakingFromAudio: (audio: HTMLAudioElement, onEnd: () => void) => void;
  startListening: (stream: MediaStream) => void;
  stop: () => void;
} {
  const [mouthShape, setMouthShape] = useState<MouthShape>("close");
  const audioContext = useRef<AudioContext | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const source = useRef<AudioNode | null>(null);
  const frameId = useRef<number | null>(null);
  const speakingStartedAt = useRef<number | null>(null);
  const lastShapeChangedAt = useRef(0);
  const smoothedVolume = useRef(0);
  const currentMouthShape = useRef<MouthShape>("close");

  const stop = useCallback(() => {
    if (frameId.current !== null) {
      cancelAnimationFrame(frameId.current);
      frameId.current = null;
    }

    source.current?.disconnect();
    source.current = null;
    analyser.current?.disconnect();
    analyser.current = null;
    void audioContext.current?.close();
    audioContext.current = null;
    speakingStartedAt.current = null;
    lastShapeChangedAt.current = 0;
    smoothedVolume.current = 0;
    currentMouthShape.current = "close";
    setMouthShape("close");
  }, []);

  const startLoop = useCallback(
    (fallbackVolume?: () => number) => {
      const buffer = new Uint8Array(
        analyser.current?.fftSize ?? 0,
      ) as Uint8Array<ArrayBuffer>;

      const tick = () => {
        const volume = analyser.current
          ? getAnalyserVolume(analyser.current, buffer)
          : (fallbackVolume?.() ?? 0);

        const nextShape = volumeToMouthShape(
          volume,
          smoothedVolume,
          currentMouthShape.current,
          lastShapeChangedAt,
          performance.now(),
          speakingStartedAt.current,
        );

        if (nextShape !== currentMouthShape.current) {
          currentMouthShape.current = nextShape;
          setMouthShape(nextShape);
        }

        frameId.current = requestAnimationFrame(tick);
      };

      tick();
    },
    [],
  );

  const startListening = useCallback(
    (stream: MediaStream) => {
      stop();

      const context = new AudioContext();
      const nextAnalyser = context.createAnalyser();

      nextAnalyser.fftSize = 256;
      audioContext.current = context;
      analyser.current = nextAnalyser;
      source.current = context.createMediaStreamSource(stream);
      source.current.connect(nextAnalyser);
      startLoop();
    },
    [startLoop, stop],
  );

  const startSpeaking = useCallback(
    (utterance: SpeechSynthesisUtterance) => {
      stop();

      const context = new AudioContext();
      const nextAnalyser = context.createAnalyser();
      const handleEnd = utterance.onend;
      const handleError = utterance.onerror;

      nextAnalyser.fftSize = 256;
      audioContext.current = context;
      analyser.current = nextAnalyser;
      speakingStartedAt.current = performance.now();

      utterance.onend = (event) => {
        handleEnd?.call(utterance, event);
        stop();
      };
      utterance.onerror = (event) => {
        handleError?.call(utterance, event);
        stop();
      };
      speechSynthesis.speak(utterance);

      // Web Speech output cannot be directly routed into Web Audio in browsers,
      // so this keeps the same analyser loop and uses a speech-timed envelope.
      startLoop(() => getSyntheticSpeechVolume(speakingStartedAt.current));
    },
    [startLoop, stop],
  );

  const startSpeakingFromBuffer = useCallback(
    (arrayBuffer: ArrayBuffer, onEnd: () => void) => {
      stop();

      const context = new AudioContext();
      const nextAnalyser = context.createAnalyser();
      nextAnalyser.fftSize = 256;
      audioContext.current = context;
      analyser.current = nextAnalyser;
      speakingStartedAt.current = null;

      context.resume().then(() =>
        context.decodeAudioData(arrayBuffer.slice(0))
      ).then((decoded) => {
        const bufferSource = context.createBufferSource();
        bufferSource.buffer = decoded;
        bufferSource.connect(nextAnalyser);
        nextAnalyser.connect(context.destination);
        bufferSource.onended = () => {
          stop();
          onEnd();
        };
        bufferSource.start();
        speakingStartedAt.current = performance.now();
        startLoop();
      }).catch(() => {
        stop();
        onEnd();
      });
    },
    [startLoop, stop],
  );

  const startSpeakingFromAudio = useCallback(
    (audio: HTMLAudioElement, onEnd: () => void) => {
      stop();

      const context = new AudioContext();
      const nextAnalyser = context.createAnalyser();

      nextAnalyser.fftSize = 512;
      nextAnalyser.smoothingTimeConstant = 0.35;
      audioContext.current = context;
      analyser.current = nextAnalyser;
      source.current = context.createMediaElementSource(audio);
      source.current.connect(nextAnalyser);
      nextAnalyser.connect(context.destination);
      speakingStartedAt.current = performance.now();

      const handleEnded = audio.onended;
      const handleError = audio.onerror;

      audio.onended = (event) => {
        handleEnded?.call(audio, event);
        stop();
        onEnd();
      };
      audio.onerror = (event) => {
        handleError?.call(audio, event);
        stop();
        onEnd();
      };

      void context.resume();
      startLoop();
    },
    [startLoop, stop],
  );

  return {
    mouthShape,
    startSpeaking,
    startSpeakingFromBuffer,
    startSpeakingFromAudio,
    startListening,
    stop,
  };
}

function getAnalyserVolume(
  analyser: AnalyserNode,
  buffer: Uint8Array<ArrayBuffer>,
) {
  analyser.getByteTimeDomainData(buffer);

  if (buffer.length === 0) {
    return 0;
  }

  const squareSum = buffer.reduce((total, value) => {
    const centered = value - 128;

    return total + centered * centered;
  }, 0);
  const rms = Math.sqrt(squareSum / buffer.length);

  return Math.min(255, rms * 4);
}

function getSyntheticSpeechVolume(startedAt: number | null) {
  if (startedAt === null) {
    return 0;
  }

  const elapsed = performance.now() - startedAt;
  const wave = Math.abs(Math.sin(elapsed / 90));

  return 25 + wave * 120;
}

function volumeToMouthShape(
  volume: number,
  smoothedVolume: { current: number },
  currentShape: MouthShape,
  lastShapeChangedAt: { current: number },
  now: number,
  startedAt: number | null,
): MouthShape {
  const attack = volume > smoothedVolume.current ? 0.38 : 0.16;
  smoothedVolume.current += (volume - smoothedVolume.current) * attack;

  const smoothed = smoothedVolume.current;
  const nextShape = getTargetMouthShape(smoothed, now, startedAt);
  const minHoldMs = nextShape === "close" ? 52 : 96;

  if (
    nextShape !== currentShape &&
    now - lastShapeChangedAt.current < minHoldMs
  ) {
    return currentShape;
  }

  if (nextShape !== currentShape) {
    lastShapeChangedAt.current = now;
  }

  return nextShape;
}

function getTargetMouthShape(
  volume: number,
  now: number,
  startedAt: number | null,
): MouthShape {
  if (volume <= 12) {
    return "close";
  }

  if (volume <= 36) {
    return "u";
  }

  if (volume <= 72) {
    return "a";
  }

  const elapsed = startedAt === null ? 0 : now - startedAt;
  const vowelBeat = Math.floor(elapsed / 150) % 5;

  if (vowelBeat === 1) {
    return "i";
  }

  if (vowelBeat === 3) {
    return "u";
  }

  return "a";
}
