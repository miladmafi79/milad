import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FrequencyMovingAverage,
  YIN_BUFFER_SIZE,
  YinPitchDetector,
} from './yin';
import { tunerSynth } from './synth';
import {
  ChromaticScaleMode,
  ResolvedNote,
  StringNoteDef,
  TuningPreset,
  calculateRawCents,
  clampCents,
  findClosestChromaticNote12TET,
  findClosestChromaticNote24TET,
  findClosestString,
  stringDefToResolvedNote,
} from '../music/tunings';

export type TunerMode = 'auto' | 'manual';

export type MicStatus = 'idle' | 'requesting' | 'listening' | 'error';

export type TuningDirection = 'idle' | 'flat' | 'sharp' | 'in-tune';

export const WAVEFORM_BAR_COUNT = 56;
export const DEFAULT_RMS_GATE = 0.015;

export interface TunerReading {
  /** Smoothed detected frequency in Hz (null if silent/below noise gate) */
  detectedFreq: number | null;
  /** Currently active target note (auto-detected or manually selected) */
  targetNote: ResolvedNote | null;
  /** Clamped cent deviation ([-25, +25] in Persian 24-TET mode, [-50, +50] otherwise) */
  cents: number;
  /** Raw unclamped cent deviation */
  rawCents: number;
  /** Pitch clarity in [0, 1] */
  confidence: number;
  /** Normalized input level in [0, 1] */
  inputLevel: number;
  /** Raw RMS amplitude of current audio frame */
  rms: number;
  /** Live downsampled waveform amplitudes [0..1] for the turquoise SVG visualizer */
  waveformBars: number[];
  /** Whether a valid note is actively being tracked */
  hasSignal: boolean;
  /** Tuning guidance state */
  direction: TuningDirection;
  /** True when held within ±4 cents for >= 300ms */
  isLockedInTune: boolean;
  /** Progress [0, 1] toward the 300ms in-tune confirmation lock */
  lockProgress: number;
}

interface UseTunerEngineParams {
  preset: TuningPreset;
  /** Active 4 strings (including any manual-mode user customizations) */
  activeStrings: StringNoteDef[];
  /** Chromatic scale: Persian 24-TET quarter-tones vs Standard 12-TET */
  chromaticScale: ChromaticScaleMode;
  a4Hz: number;
  mode: TunerMode;
  selectedStringNumber: 4 | 3 | 2 | 1;
  chimeEnabled: boolean;
  rmsGate?: number;
}

const IN_TUNE_CENTS_THRESHOLD = 4;
const IN_TUNE_HOLD_MS = 300;
const CHIME_COOLDOWN_MS = 1800;
const SIGNAL_HOLD_MS = 420;

const ZERO_BARS = new Array<number>(WAVEFORM_BAR_COUNT).fill(0);

function extractWaveformBars(
  buffer: Float32Array,
  prevBars: number[],
  barCount: number = WAVEFORM_BAR_COUNT
): number[] {
  const next = new Array<number>(barCount);
  const step = Math.floor(buffer.length / barCount);

  for (let i = 0; i < barCount; i++) {
    let peak = 0;
    const start = i * step;
    for (let j = 0; j < step; j += 4) {
      const val = Math.abs(buffer[start + j]);
      if (val > peak) peak = val;
    }
    const normalizedPos = (i / (barCount - 1)) * 2 - 1;
    const edgeTaper = Math.max(0.28, 1 - Math.pow(Math.abs(normalizedPos), 2.1) * 0.65);
    const boosted = Math.min(1, Math.pow(peak * 4.8, 0.78) * edgeTaper);
    const prev = prevBars[i] ?? 0;
    next[i] = boosted > prev ? prev * 0.35 + boosted * 0.65 : prev * 0.72 + boosted * 0.28;
  }

  return next;
}

export function useTunerEngine({
  preset,
  activeStrings,
  chromaticScale,
  a4Hz,
  mode,
  selectedStringNumber,
  chimeEnabled,
  rmsGate = DEFAULT_RMS_GATE,
}: UseTunerEngineParams) {
  const [micStatus, setMicStatus] = useState<MicStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tunedStrings, setTunedStrings] = useState<Set<number>>(() => new Set());
  const [reading, setReading] = useState<TunerReading>({
    detectedFreq: null,
    targetNote: null,
    cents: 0,
    rawCents: 0,
    confidence: 0,
    inputLevel: 0,
    rms: 0,
    waveformBars: ZERO_BARS,
    hasSignal: false,
    direction: 'idle',
    isLockedInTune: false,
    lockProgress: 0,
  });

  // Live refs so the rAF DSP loop always reads latest settings without restarting the audio stream
  const presetRef = useRef(preset);
  const activeStringsRef = useRef(activeStrings);
  const chromaticScaleRef = useRef(chromaticScale);
  const a4HzRef = useRef(a4Hz);
  const modeRef = useRef(mode);
  const selectedStringRef = useRef(selectedStringNumber);
  const chimeEnabledRef = useRef(chimeEnabled);
  const rmsGateRef = useRef(rmsGate);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);
  useEffect(() => {
    activeStringsRef.current = activeStrings;
  }, [activeStrings]);
  useEffect(() => {
    chromaticScaleRef.current = chromaticScale;
  }, [chromaticScale]);
  useEffect(() => {
    a4HzRef.current = a4Hz;
  }, [a4Hz]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    selectedStringRef.current = selectedStringNumber;
  }, [selectedStringNumber]);
  useEffect(() => {
    chimeEnabledRef.current = chimeEnabled;
  }, [chimeEnabled]);
  useEffect(() => {
    rmsGateRef.current = rmsGate;
  }, [rmsGate]);

  // Reset tuned checkmarks when switching presets or recalibrating A4
  useEffect(() => {
    setTunedStrings(new Set());
  }, [preset.id, a4Hz]);

  const clearTunedForString = useCallback((stringNumber: 4 | 3 | 2 | 1) => {
    setTunedStrings((prev) => {
      if (!prev.has(stringNumber)) return prev;
      const next = new Set(prev);
      next.delete(stringNumber);
      return next;
    });
  }, []);

  // Audio pipeline refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const timeBufferRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const rafIdRef = useRef<number | null>(null);

  // DSP state refs
  const yinRef = useRef<YinPitchDetector | null>(null);
  const smootherRef = useRef<FrequencyMovingAverage>(new FrequencyMovingAverage(4));
  const prevBarsRef = useRef<number[]>(ZERO_BARS);
  const lastValidTimeRef = useRef<number>(0);
  const lastActiveStringRef = useRef<4 | 3 | 2 | 1 | null>(null);
  const inTuneSinceRef = useRef<number | null>(null);
  const inTuneQuarterStepRef = useRef<number | null>(null);
  const chimePlayedForHoldRef = useRef<boolean>(false);
  const lastChimeTimestampRef = useRef<number>(0);

  const stopMicrophone = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    smootherRef.current.reset();
    prevBarsRef.current = ZERO_BARS;
    inTuneSinceRef.current = null;
    inTuneQuarterStepRef.current = null;
    chimePlayedForHoldRef.current = false;
    lastActiveStringRef.current = null;

    setMicStatus('idle');
    setReading({
      detectedFreq: null,
      targetNote: null,
      cents: 0,
      rawCents: 0,
      confidence: 0,
      inputLevel: 0,
      rms: 0,
      waveformBars: ZERO_BARS,
      hasSignal: false,
      direction: 'idle',
      isLockedInTune: false,
      lockProgress: 0,
    });
  }, []);

  const startMicrophone = useCallback(async () => {
    setErrorMessage(null);
    setMicStatus('requesting');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicStatus('error');
      setErrorMessage('مرورگر شما از دسترسی به میکروفون پشتیبانی نمی‌کند.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = YIN_BUFFER_SIZE;
      analyser.smoothingTimeConstant = 0;

      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = audioCtx;
      analyserRef.current = analyser;
      timeBufferRef.current = new Float32Array(new ArrayBuffer(YIN_BUFFER_SIZE * 4));
      yinRef.current = new YinPitchDetector(YIN_BUFFER_SIZE);
      smootherRef.current.reset();
      prevBarsRef.current = ZERO_BARS;
      lastValidTimeRef.current = 0;
      inTuneSinceRef.current = null;
      chimePlayedForHoldRef.current = false;

      setMicStatus('listening');

      const sampleRate = audioCtx.sampleRate;
      let lastFrameTime = 0;

      const processFrame = (now: number) => {
        if (!analyserRef.current || !timeBufferRef.current || !yinRef.current) {
          return;
        }

        if (now - lastFrameTime >= 30) {
          lastFrameTime = now;
          const buffer = timeBufferRef.current;
          analyserRef.current.getFloatTimeDomainData(buffer);

          const activePreset = presetRef.current;
          const stringsList = activeStringsRef.current;
          const activeScale = chromaticScaleRef.current;
          const activeA4 = a4HzRef.current;
          const activeMode = modeRef.current;

          const detection = yinRef.current.detect(buffer, sampleRate, {
            minFreq: activePreset.isChromatic ? 75 : 120,
            maxFreq: activePreset.isChromatic ? 1350 : 1150,
            threshold: 0.12,
            rmsThreshold: rmsGateRef.current,
          });

          const normalizedLevel = Math.min(1, Math.pow(detection.rms / 0.14, 0.65));
          const bars = extractWaveformBars(buffer, prevBarsRef.current, WAVEFORM_BAR_COUNT);
          prevBarsRef.current = bars;

          if (detection.frequency !== null && detection.confidence >= 0.78) {
            const smoothedFreq = smootherRef.current.push(detection.frequency);
            lastValidTimeRef.current = now;

            let targetNote: ResolvedNote;
            const is24TetChromatic = activePreset.isChromatic && activeScale === '24tet';

            if (activePreset.isChromatic) {
              targetNote =
                activeScale === '24tet'
                  ? findClosestChromaticNote24TET(smoothedFreq, activeA4)
                  : findClosestChromaticNote12TET(smoothedFreq, activeA4);
            } else if (activeMode === 'manual') {
              const chosen =
                stringsList.find((s) => s.stringNumber === selectedStringRef.current) ??
                stringsList[0];
              targetNote = stringDefToResolvedNote(chosen, activeA4);
            } else {
              targetNote = findClosestString(
                smoothedFreq,
                stringsList,
                activeA4,
                lastActiveStringRef.current
              );
              lastActiveStringRef.current = targetNote.stringNumber ?? null;
            }

            const rawCents = calculateRawCents(smoothedFreq, targetNote.frequency);
            const maxGaugeRange = is24TetChromatic ? 25 : 50;
            const cents = clampCents(rawCents, maxGaugeRange);
            const absCents = Math.abs(rawCents);

            let direction: TuningDirection = 'in-tune';
            if (rawCents < -IN_TUNE_CENTS_THRESHOLD) {
              direction = 'flat';
            } else if (rawCents > IN_TUNE_CENTS_THRESHOLD) {
              direction = 'sharp';
            }

            let isLockedInTune = false;
            let lockProgress = 0;

            if (absCents <= IN_TUNE_CENTS_THRESHOLD) {
              if (
                inTuneSinceRef.current === null ||
                inTuneQuarterStepRef.current !== targetNote.quarterStep
              ) {
                inTuneSinceRef.current = now;
                inTuneQuarterStepRef.current = targetNote.quarterStep;
                chimePlayedForHoldRef.current = false;
              }
              const elapsed = now - inTuneSinceRef.current;
              lockProgress = Math.min(1, elapsed / IN_TUNE_HOLD_MS);

              if (elapsed >= IN_TUNE_HOLD_MS) {
                isLockedInTune = true;
                if (targetNote.stringNumber !== undefined) {
                  const lockedStr = targetNote.stringNumber;
                  setTunedStrings((prev) => {
                    if (prev.has(lockedStr)) return prev;
                    const next = new Set(prev);
                    next.add(lockedStr);
                    return next;
                  });
                }

                if (
                  !chimePlayedForHoldRef.current &&
                  chimeEnabledRef.current &&
                  now - lastChimeTimestampRef.current > CHIME_COOLDOWN_MS
                ) {
                  chimePlayedForHoldRef.current = true;
                  lastChimeTimestampRef.current = now;
                  tunerSynth.playInTuneChime();
                }
              }
            } else {
              inTuneSinceRef.current = null;
              inTuneQuarterStepRef.current = null;
              chimePlayedForHoldRef.current = false;
            }

            setReading({
              detectedFreq: smoothedFreq,
              targetNote,
              cents,
              rawCents,
              confidence: detection.confidence,
              inputLevel: normalizedLevel,
              rms: detection.rms,
              waveformBars: bars,
              hasSignal: true,
              direction,
              isLockedInTune,
              lockProgress,
            });
          } else {
            const silentMs = now - lastValidTimeRef.current;
            if (silentMs > SIGNAL_HOLD_MS) {
              smootherRef.current.reset();
              inTuneSinceRef.current = null;
              inTuneQuarterStepRef.current = null;
              chimePlayedForHoldRef.current = false;
              setReading((prev) => ({
                detectedFreq: null,
                targetNote: prev.targetNote,
                cents: 0,
                rawCents: 0,
                confidence: 0,
                inputLevel: normalizedLevel,
                rms: detection.rms,
                waveformBars: bars,
                hasSignal: false,
                direction: 'idle',
                isLockedInTune: false,
                lockProgress: 0,
              }));
            } else {
              setReading((prev) => ({
                ...prev,
                inputLevel: normalizedLevel,
                rms: detection.rms,
                waveformBars: bars,
              }));
            }
          }
        }

        rafIdRef.current = requestAnimationFrame(processFrame);
      };

      rafIdRef.current = requestAnimationFrame(processFrame);
      return true;
    } catch (err) {
      setMicStatus('error');
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setErrorMessage(
          'دسترسی به میکروفون مسدود شده است. لطفاً از تنظیمات مرورگر اجازه میکروفون را فعال کنید.'
        );
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setErrorMessage('هیچ میکروفونی روی دستگاه شما پیدا نشد.');
      } else {
        setErrorMessage('خطا در اتصال به میکروفون. لطفاً دوباره تلاش کنید.');
      }
      return false;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopMicrophone();
    };
  }, [stopMicrophone]);

  return {
    micStatus,
    errorMessage,
    reading,
    tunedStrings,
    clearTunedForString,
    startMicrophone,
    stopMicrophone,
  };
}
