import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Play, RotateCcw, Star, Volume2 } from 'lucide-react';
import { MicStatus, TunerReading } from '../../audio/useTunerEngine';
import { tunerSynth } from '../../audio/synth';
import {
  StringNoteDef,
  TUNING_PRESETS,
  calculateRawCents,
  quarterStepToFrequency,
  toPersianDigits,
} from '../../music/tunings';

interface BowingTunnelGameProps {
  strings: StringNoteDef[];
  a4Hz: number;
  micStatus: MicStatus;
  reading: TunerReading;
  onRequestMic: () => void;
  onReward: (reward: {
    score?: number;
    stars?: number;
    completedSession?: boolean;
  }) => void;
}

interface TunnelSample {
  /** Progress along stroke [0..1] */
  t: number;
  /** Cents deviation clamped [-35..+35] */
  cents: number;
  /** Raw RMS volume */
  rms: number;
  /** Whether frame had a valid sustained bow signal */
  hasSignal: boolean;
}

interface BowingResult {
  smoothnessScore: number;
  pitchScore: number;
  volumeScore: number;
  stars: number;
  feedback: string;
}

const DURATION_OPTIONS = [5, 7, 10] as const;

export function BowingTunnelGame({
  strings,
  a4Hz,
  micStatus,
  reading,
  onRequestMic,
  onReward,
}: BowingTunnelGameProps) {
  const availableStrings = useMemo(
    () => (strings.length === 4 ? strings : TUNING_PRESETS[0].strings),
    [strings]
  );

  const [selectedStringNum, setSelectedStringNum] = useState<4 | 3 | 2 | 1>(2);
  const [durationSec, setDurationSec] = useState<number>(7);
  const [phase, setPhase] = useState<'ready' | 'waiting-bow' | 'running' | 'result'>('ready');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [samples, setSamples] = useState<TunnelSample[]>([]);
  const [liveWarning, setLiveWarning] = useState<string | null>(null);
  const [result, setResult] = useState<BowingResult | null>(null);

  const selectedString =
    availableStrings.find((s) => s.stringNumber === selectedStringNum) ??
    availableStrings[0];
  const targetFreq = quarterStepToFrequency(selectedString.quarterStep, a4Hz);

  const startTimeRef = useRef<number>(0);
  const samplesRef = useRef<TunnelSample[]>([]);
  const readingRef = useRef(reading);
  useEffect(() => {
    readingRef.current = reading;
  }, [reading]);

  const finishStroke = useCallback(() => {
    const collected = samplesRef.current;
    if (collected.length < 5) {
      setResult({
        smoothnessScore: 0,
        pitchScore: 0,
        volumeScore: 0,
        stars: 0,
        feedback: 'صدای پیوسته‌ای دریافت نشد. کمی نزدیک‌تر به میکروفون آرشه بکشید.',
      });
      setPhase('result');
      return;
    }

    const activeFrames = collected.filter((s) => s.hasSignal);
    const continuityRatio = activeFrames.length / collected.length;

    // 1. Pitch steadiness score (0..100): penalize deviation beyond ±8c and pitch wobble
    let pitchAcc = 0;
    for (const s of activeFrames) {
      const absC = Math.abs(s.cents);
      if (absC <= 6) pitchAcc += 1;
      else if (absC <= 12) pitchAcc += 0.8;
      else if (absC <= 20) pitchAcc += 0.45;
      else pitchAcc += 0.1;
    }
    const rawPitchScore =
      activeFrames.length > 0 ? (pitchAcc / activeFrames.length) * 100 : 0;
    const pitchScore = Math.round(rawPitchScore * Math.min(1, continuityRatio * 1.1));

    // 2. RMS Volume consistency score (0..100): penalize dropouts & wild pressure swings
    const rmsValues = activeFrames.map((s) => s.rms);
    let volumeScore = 0;
    if (rmsValues.length > 2) {
      const meanRms =
        rmsValues.reduce((acc, v) => acc + v, 0) / rmsValues.length;
      const variance =
        rmsValues.reduce((acc, v) => acc + (v - meanRms) ** 2, 0) /
        rmsValues.length;
      const cv = meanRms > 0 ? Math.sqrt(variance) / meanRms : 1;
      // Lower coefficient of variation = steadier bow pressure
      const steadiness = Math.max(0, 1 - Math.max(0, cv - 0.12) * 1.35);
      volumeScore = Math.round(steadiness * continuityRatio * 100);
    }

    const smoothnessScore = Math.max(
      0,
      Math.min(100, Math.round(pitchScore * 0.55 + volumeScore * 0.45))
    );
    const stars =
      smoothnessScore >= 85 ? 3 : smoothnessScore >= 65 ? 2 : smoothnessScore >= 40 ? 1 : 0;

    let feedback = 'آرشه‌کشی بسیار یکنواخت و حرفه‌ای بود!';
    if (continuityRatio < 0.72) {
      feedback = 'در میان حرکت، افت صدا یا مکث داشتید؛ فشار آرشه را تا انتها یکنواخت نگه دارید.';
    } else if (volumeScore + 12 < pitchScore) {
      feedback = 'کوک خوب بود اما شدت صدا نوسان داشت؛ سرعت حرکت دست راست را یکنواخت‌تر کنید.';
    } else if (pitchScore + 10 < volumeScore) {
      feedback = 'فشار آرشه عالی بود؛ کمی روی ثابت نگه داشتن کوک و فشار یکنواخت آرشه تمرکز کنید.';
    } else if (smoothnessScore < 65) {
      feedback = 'برای کنترل بهتر، آرشه را آرام‌تر و موازی با خرک بکشید.';
    }

    setResult({
      smoothnessScore,
      pitchScore,
      volumeScore,
      stars,
      feedback,
    });
    setPhase('result');

    if (stars > 0) {
      tunerSynth.playComboSuccess(stars + 1);
      onReward({
        score: smoothnessScore * 2,
        stars,
        completedSession: true,
      });
    }
  }, [onReward]);

  // Begin waiting for the user's bow stroke
  const startChallenge = useCallback(() => {
    if (micStatus !== 'listening') {
      onRequestMic();
    }
    samplesRef.current = [];
    setSamples([]);
    setElapsedSec(0);
    setResult(null);
    setLiveWarning(null);
    setPhase('waiting-bow');
  }, [micStatus, onRequestMic]);

  // Transition from waiting-bow -> running as soon as a clear bowed note enters
  useEffect(() => {
    if (phase !== 'waiting-bow') return;
    if (reading.hasSignal && reading.detectedFreq) {
      startTimeRef.current = performance.now();
      samplesRef.current = [];
      setPhase('running');
    }
  }, [phase, reading.hasSignal, reading.detectedFreq]);

  // Sample pitch + RMS at ~20Hz during the active bow stroke
  useEffect(() => {
    if (phase !== 'running') return;

    const interval = window.setInterval(() => {
      const now = performance.now();
      const elapsed = (now - startTimeRef.current) / 1000;
      const progress = Math.min(1, elapsed / durationSec);
      setElapsedSec(elapsed);

      const cur = readingRef.current;
      let cents = 0;
      let valid = false;

      if (cur.hasSignal && cur.detectedFreq) {
        const rawCents = calculateRawCents(cur.detectedFreq, targetFreq);
        if (Math.abs(rawCents) <= 180) {
          cents = Math.max(-35, Math.min(35, rawCents));
          valid = true;
        }
      }

      const sample: TunnelSample = {
        t: progress,
        cents,
        rms: cur.rms,
        hasSignal: valid,
      };
      samplesRef.current = [...samplesRef.current, sample];
      setSamples(samplesRef.current);

      // Live coaching alert
      if (!valid || cur.rms < 0.015) {
        setLiveWarning('افت فشار آرشه — صدا قطع نشود!');
      } else if (Math.abs(cents) > 12) {
        setLiveWarning(cents < 0 ? 'لرزش کوک (بم شد)' : 'لرزش کوک (زیر شد)');
      } else {
        setLiveWarning(null);
      }

      if (elapsed >= durationSec) {
        window.clearInterval(interval);
        finishStroke();
      }
    }, 55);

    return () => window.clearInterval(interval);
  }, [phase, durationSec, targetFreq, finishStroke]);

  // SVG Tunnel dimensions
  const svgW = 360;
  const svgH = 152;
  const midY = svgH / 2;
  // ±10 cents emerald corridor height
  const corridorHalfH = (10 / 35) * (svgH * 0.42);

  // Build SVG polyline segments from collected samples
  const trailPoints = samples
    .filter((s) => s.hasSignal)
    .map((s) => {
      const x = 14 + s.t * (svgW - 28);
      // Higher pitch (positive cents) goes upward (smaller Y)
      const y = midY - (s.cents / 35) * (svgH * 0.42);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const latestSample = samples[samples.length - 1] ?? null;
  const headX = latestSample ? 14 + latestSample.t * (svgW - 28) : 14;
  const headY =
    latestSample && latestSample.hasSignal
      ? midY - (latestSample.cents / 35) * (svgH * 0.42)
      : midY;
  const headInCorridor =
    latestSample !== null &&
    latestSample.hasSignal &&
    Math.abs(latestSample.cents) <= 10;

  return (
    <div className="flex flex-col gap-3">
      {/* String & Duration Selector Card */}
      <div className="rounded-2xl bg-[#1A1D23] border border-white/[0.08] p-3.5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-zinc-300">انتخاب سیم تمرین</span>
          <button
            type="button"
            onClick={() => tunerSynth.playReferenceTone(targetFreq)}
            className="min-h-[34px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>شنیدن {selectedString.persianNoteWithOctave}</span>
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {availableStrings.map((s) => {
            const active = s.stringNumber === selectedString.stringNumber;
            return (
              <button
                key={s.stringNumber}
                type="button"
                disabled={phase === 'running'}
                onClick={() => setSelectedStringNum(s.stringNumber)}
                className={`min-h-[44px] rounded-xl border text-center px-1 py-1 transition-all cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-emerald-500/20 border-emerald-400/75 text-emerald-200'
                    : 'bg-[#111317] border-white/[0.07] text-zinc-300 hover:bg-white/[0.04]'
                }`}
              >
                <div className="text-[10px] text-zinc-400">
                  سیم {toPersianDigits(s.stringNumber)}
                </div>
                <div className="text-xs font-extrabold">{s.persianNoteWithOctave}</div>
              </button>
            );
          })}
        </div>

        {/* Duration Pills (5s / 7s / 10s) */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
          <span className="text-xs text-zinc-400">مدت کشش آرشه:</span>
          <div className="flex items-center gap-1.5">
            {DURATION_OPTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                disabled={phase === 'running'}
                onClick={() => setDurationSec(sec)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                  durationSec === sec
                    ? 'bg-[#21C993] border-emerald-300 text-[#08130F]'
                    : 'bg-[#111317] border-white/[0.08] text-zinc-300'
                }`}
              >
                {toPersianDigits(sec)} ثانیه
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Horizontal Scrolling Ribbon Tunnel */}
      <div className="rounded-3xl bg-[#1A1D23] border border-white/[0.08] p-3.5">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-bold text-zinc-200">تونل کنترل آرشه</span>
          <span className="font-mono text-emerald-400 font-bold tabular-nums">
            {phase === 'running'
              ? `${toPersianDigits(Math.max(0, durationSec - elapsedSec).toFixed(1))} ثانیه`
              : `${toPersianDigits(durationSec)} ثانیه`}
          </span>
        </div>

        <div className="w-full rounded-2xl bg-[#111317] border border-white/[0.07] p-2 overflow-hidden" dir="ltr">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-[146px]"
            role="img"
            aria-label="تونل کنترل یکنواختی آرشه"
          >
            <defs>
              <linearGradient id="tunnelCorridor" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.06" />
                <stop offset="50%" stopColor="#10B981" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.06" />
              </linearGradient>
              <filter id="ribbonGlow" x="-20%" y="-40%" width="140%" height="180%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Safe Emerald Tunnel Corridor (±10 cents) */}
            <rect
              x="12"
              y={midY - corridorHalfH}
              width={svgW - 24}
              height={corridorHalfH * 2}
              rx="8"
              fill="url(#tunnelCorridor)"
              stroke="#10B981"
              strokeOpacity="0.4"
              strokeWidth="1"
              strokeDasharray="4 4"
            />

            {/* Perfect Zero Center Line */}
            <line
              x1="12"
              y1={midY}
              x2={svgW - 12}
              y2={midY}
              stroke="#2EE6A8"
              strokeOpacity="0.35"
              strokeWidth="1"
            />

            {/* RMS Volume envelope ribbon under the trail */}
            {samples.map((s, idx) => {
              if (!s.hasSignal || idx % 2 !== 0) return null;
              const x = 14 + s.t * (svgW - 28);
              const y = midY - (s.cents / 35) * (svgH * 0.42);
              const thickness = Math.min(18, Math.max(3, s.rms * 140));
              const inZone = Math.abs(s.cents) <= 10;
              return (
                <line
                  key={idx}
                  x1={x}
                  y1={y - thickness / 2}
                  x2={x}
                  y2={y + thickness / 2}
                  stroke={inZone ? '#2DD4BF' : '#F59E0B'}
                  strokeOpacity="0.28"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              );
            })}

            {/* Continuous Pitch Trail Line */}
            {trailPoints && (
              <polyline
                points={trailPoints}
                fill="none"
                stroke="#2EE6A8"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#ribbonGlow)"
              />
            )}

            {/* Live Bow Head Indicator */}
            {phase === 'running' && (
              <g>
                <circle
                  cx={headX}
                  cy={headY}
                  r="6"
                  fill={headInCorridor ? '#2EE6A8' : '#F59E0B'}
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                  filter="url(#ribbonGlow)"
                />
              </g>
            )}
          </svg>
        </div>

        {/* Live Volume & Pitch Status Row */}
        <div className="mt-2.5 flex items-center justify-between gap-2 min-h-[24px]">
          <div className="flex items-center gap-2 flex-1">
            <span className="text-[11px] text-zinc-400 shrink-0">فشار آرشه:</span>
            <div className="flex-1 max-w-[130px] h-1.5 rounded-full bg-[#111317] overflow-hidden" dir="ltr">
              <div
                className="h-full bg-[#2DD4BF] transition-all duration-75"
                style={{ width: `${Math.round(reading.inputLevel * 100)}%` }}
              />
            </div>
          </div>
          {liveWarning ? (
            <span className="text-[11px] font-bold text-amber-300">{liveWarning}</span>
          ) : phase === 'waiting-bow' ? (
            <span className="text-[11px] font-bold text-emerald-300">
              آرشه را روی سیم {selectedString.persianName} بکشید...
            </span>
          ) : phase === 'running' ? (
            <span className="text-[11px] font-bold text-emerald-400">
              عالی! یکنواخت ادامه دهید
            </span>
          ) : null}
        </div>
      </div>

      {/* Result Card OR Start Action */}
      {phase === 'result' && result ? (
        <div className="rounded-3xl bg-[#1A1D23] border border-emerald-500/30 p-4 text-center">
          <div className="flex items-center justify-center gap-1.5 mb-2">
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`w-7 h-7 ${
                  n <= result.stars
                    ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.45)]'
                    : 'text-zinc-700'
                }`}
              />
            ))}
          </div>

          <div className="text-3xl font-extrabold text-emerald-400 tabular-nums">
            {toPersianDigits(result.smoothnessScore)}٪
          </div>
          <div className="text-xs font-semibold text-zinc-400">
            امتیاز یکنواختی آرشه
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-[#111317] py-2 px-3">
              <div className="text-zinc-400">ثبات کوک (YIN)</div>
              <div className="font-bold text-zinc-100 mt-0.5 tabular-nums">
                {toPersianDigits(result.pitchScore)}٪
              </div>
            </div>
            <div className="rounded-xl bg-[#111317] py-2 px-3">
              <div className="text-zinc-400">یکنواختی صدا (RMS)</div>
              <div className="font-bold text-zinc-100 mt-0.5 tabular-nums">
                {toPersianDigits(result.volumeScore)}٪
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs text-zinc-300 leading-relaxed">{result.feedback}</p>

          <button
            type="button"
            onClick={startChallenge}
            className="mt-3.5 w-full min-h-[46px] rounded-2xl bg-[#1EC68E] hover:bg-[#25D69B] text-[#08130F] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>تمرین دوباره</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={startChallenge}
          disabled={phase === 'running'}
          className="w-full min-h-[50px] rounded-2xl bg-[#1EC68E] hover:bg-[#25D69B] disabled:opacity-60 text-[#08130F] text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(16,185,129,0.28)] cursor-pointer transition-all"
        >
          {micStatus !== 'listening' ? (
            <>
              <Mic className="w-4 h-4" />
              <span>فعال‌سازی میکروفون و شروع چالش</span>
            </>
          ) : phase === 'waiting-bow' ? (
            <span>در انتظار صدای آرشه شما...</span>
          ) : phase === 'running' ? (
            <span>در حال ثبت آرشه‌کشی...</span>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current" />
              <span>شروع کشش آرشه ({toPersianDigits(durationSec)} ثانیه)</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
