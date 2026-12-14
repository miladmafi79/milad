import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Mic, Play, RotateCcw, Trophy, Volume2 } from 'lucide-react';
import { MicStatus, TunerReading } from '../../audio/useTunerEngine';
import { tunerSynth } from '../../audio/synth';
import {
  PERSIAN_NOTES_24TET,
  StringNoteDef,
  TUNING_PRESETS,
  calculateRawCents,
  quarterStepToFrequency,
  quarterStepToResolvedNote24TET,
  toPersianDigits,
} from '../../music/tunings';
import { AccidentalIcon } from '../AccidentalIcon';

interface NoteHunterGameProps {
  strings: StringNoteDef[];
  a4Hz: number;
  micStatus: MicStatus;
  reading: TunerReading;
  onRequestMic: () => void;
  onReward: (reward: {
    score?: number;
    combo?: number;
    stars?: number;
    completedSession?: boolean;
  }) => void;
}

interface FingerboardTarget {
  stringDef: StringNoteDef;
  /** Quarter-tone offset above open string (0..12 = open to fourth/fifth) */
  offsetQuarterSteps: number;
  quarterStep: number;
  persianName: string;
  accidental: 'natural' | 'sori' | 'koron' | 'sharp' | 'flat';
}

const SCALE_LENGTH_MM = 330; // Authentic Persian Kamancheh vibrating string length (~33 cm)
const MAX_OFFSET_QSTEPS = 12; // 6 semitones (tritone / 4th+) visible cleanly on upper neck
const HOLD_TARGET_MS = 400; // 0.4s within ±5 cents
const IN_TUNE_TOLERANCE_CENTS = 5;
const ROUND_DURATION_SEC = 60;

/** Physical distance from nut in millimeters for a given cent offset above open string */
function centsToMmFromNut(centsFromOpen: number): number {
  const clamped = Math.max(0, Math.min(750, centsFromOpen));
  return SCALE_LENGTH_MM * (1 - Math.pow(2, -clamped / 1200));
}

/** Normalized vertical Y position [0..1] along the displayed upper fingerboard */
function centsToBoardYRatio(centsFromOpen: number): number {
  const maxMm = centsToMmFromNut(MAX_OFFSET_QSTEPS * 50 + 50);
  const mm = centsToMmFromNut(centsFromOpen);
  return Math.max(0, Math.min(1, mm / maxMm));
}

function buildTargetPool(strings: StringNoteDef[]): FingerboardTarget[] {
  const pool: FingerboardTarget[] = [];
  // Include musical 1st-position offsets: open(0), 2nd(3=koron/4=nat), 3rd(6/7/8), 4th(10), and sori(1,5,11)
  const musicalOffsets = [0, 2, 3, 4, 5, 7, 8, 10, 11];
  for (const s of strings) {
    for (const off of musicalOffsets) {
      const qs = s.quarterStep + off;
      const stepIdx = ((qs % 24) + 24) % 24;
      const info = PERSIAN_NOTES_24TET[stepIdx];
      pool.push({
        stringDef: s,
        offsetQuarterSteps: off,
        quarterStep: qs,
        persianName: info.fa,
        accidental: info.accidental,
      });
    }
  }
  return pool;
}

export function NoteHunterGame({
  strings,
  a4Hz,
  micStatus,
  reading,
  onRequestMic,
  onReward,
}: NoteHunterGameProps) {
  // If user is on Chromatic preset, fall back cleanly to the default 4-string Kamancheh layout
  const boardStrings = useMemo(
    () => (strings.length === 4 ? strings : TUNING_PRESETS[0].strings),
    [strings]
  );

  // Visual left-to-right order on the vertical fingerboard: String 4 (lowest) -> String 1 (highest)
  const orderedStrings = useMemo(
    () => [...boardStrings].sort((a, b) => b.stringNumber - a.stringNumber),
    [boardStrings]
  );

  const [subMode, setSubMode] = useState<'live' | 'hunter'>('hunter');
  const [gameActive, setGameActive] = useState(false);
  const [timeLeft, setTimeLeft] = useState(ROUND_DURATION_SEC);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestRoundCombo, setBestRoundCombo] = useState(0);
  const [hitsCount, setHitsCount] = useState(0);
  const [roundFinished, setRoundFinished] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [flashHit, setFlashHit] = useState(false);

  const targetPool = useMemo(() => buildTargetPool(orderedStrings), [orderedStrings]);
  const [target, setTarget] = useState<FingerboardTarget>(() => targetPool[3] ?? targetPool[0]);

  const holdStartRef = useRef<number | null>(null);
  const lastTargetKeyRef = useRef<string>('');

  const pickNextTarget = useCallback(
    (avoidKey: string): FingerboardTarget => {
      const candidates = targetPool.filter(
        (t) => `${t.stringDef.stringNumber}-${t.quarterStep}` !== avoidKey
      );
      const list = candidates.length > 0 ? candidates : targetPool;
      // Slightly prioritize Persian Koron/Sori and natural notes for rich training
      const pick = list[Math.floor(Math.random() * list.length)];
      lastTargetKeyRef.current = `${pick.stringDef.stringNumber}-${pick.quarterStep}`;
      return pick;
    },
    [targetPool]
  );

  // Keep target aligned if user changes Kamancheh tuning preset
  useEffect(() => {
    setTarget((prev) => {
      const stillValid = targetPool.some(
        (t) =>
          t.stringDef.stringNumber === prev.stringDef.stringNumber &&
          t.quarterStep === prev.quarterStep
      );
      return stillValid ? prev : pickNextTarget('');
    });
  }, [targetPool, pickNextTarget]);

  const startRound = useCallback(() => {
    if (micStatus !== 'listening') {
      onRequestMic();
    }
    setSubMode('hunter');
    setScore(0);
    setCombo(0);
    setBestRoundCombo(0);
    setHitsCount(0);
    setTimeLeft(ROUND_DURATION_SEC);
    setRoundFinished(false);
    setHoldProgress(0);
    holdStartRef.current = null;
    setTarget(pickNextTarget(''));
    setGameActive(true);
  }, [micStatus, onRequestMic, pickNextTarget]);

  // Countdown timer for Note Hunter mode
  useEffect(() => {
    if (!gameActive) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setGameActive(false);
          setRoundFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [gameActive]);

  // Save final session reward when round ends
  useEffect(() => {
    if (roundFinished && hitsCount > 0) {
      const stars = hitsCount >= 10 ? 3 : hitsCount >= 6 ? 2 : 1;
      onReward({
        score,
        combo: bestRoundCombo,
        stars,
        completedSession: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundFinished]);

  // Compute live pitch position on the fretless fingerboard
  const livePosition = useMemo(() => {
    if (!reading.hasSignal || !reading.detectedFreq) return null;

    // If playing Note Hunter, measure directly against the target string when within reasonable range
    let matchedString = orderedStrings[0];
    let matchedCentsFromOpen = 0;

    if (subMode === 'hunter' && gameActive) {
      const targetOpenFreq = quarterStepToFrequency(target.stringDef.quarterStep, a4Hz);
      const centsOnTarget = calculateRawCents(reading.detectedFreq, targetOpenFreq);
      if (centsOnTarget >= -60 && centsOnTarget <= MAX_OFFSET_QSTEPS * 50 + 90) {
        matchedString = target.stringDef;
        matchedCentsFromOpen = centsOnTarget;
      } else {
        // Otherwise pick the highest open string <= detectedFreq
        let bestStr = orderedStrings[0];
        let bestCents = Infinity;
        for (const s of orderedStrings) {
          const openFreq = quarterStepToFrequency(s.quarterStep, a4Hz);
          const c = calculateRawCents(reading.detectedFreq, openFreq);
          if (c >= -35 && c < bestCents) {
            bestCents = c;
            bestStr = s;
          }
        }
        matchedString = bestStr;
        matchedCentsFromOpen = Number.isFinite(bestCents)
          ? bestCents
          : calculateRawCents(
              reading.detectedFreq,
              quarterStepToFrequency(bestStr.quarterStep, a4Hz)
            );
      }
    } else {
      let bestStr = orderedStrings[0];
      let bestCents = Infinity;
      for (const s of orderedStrings) {
        const openFreq = quarterStepToFrequency(s.quarterStep, a4Hz);
        const c = calculateRawCents(reading.detectedFreq, openFreq);
        if (c >= -35 && c < bestCents) {
          bestCents = c;
          bestStr = s;
        }
      }
      matchedString = bestStr;
      matchedCentsFromOpen = Number.isFinite(bestCents)
        ? bestCents
        : calculateRawCents(
            reading.detectedFreq,
            quarterStepToFrequency(bestStr.quarterStep, a4Hz)
          );
    }

    // Nearest 24-TET quarter-tone note for Live Explorer feedback (or exact target in Hunter mode)
    const nearestQStep =
      subMode === 'hunter' && gameActive
        ? target.quarterStep
        : matchedString.quarterStep + Math.round(matchedCentsFromOpen / 50);

    const nearestNote = quarterStepToResolvedNote24TET(nearestQStep, a4Hz);
    const centsOff = calculateRawCents(reading.detectedFreq, nearestNote.frequency);

    // Real physical millimeter offset along the 330mm string scale
    const detectedMm = centsToMmFromNut(Math.max(0, matchedCentsFromOpen));
    const targetMm = centsToMmFromNut(
      Math.max(0, (nearestQStep - matchedString.quarterStep) * 50)
    );
    const mmDiff = detectedMm - targetMm; // > 0 means finger is too low/sharp; < 0 means too high/flat

    return {
      stringNumber: matchedString.stringNumber,
      centsFromOpen: matchedCentsFromOpen,
      yRatio: centsToBoardYRatio(Math.max(0, matchedCentsFromOpen)),
      nearestNote,
      centsOff,
      mmDiff,
      isInTune: Math.abs(centsOff) <= IN_TUNE_TOLERANCE_CENTS,
    };
  }, [reading.hasSignal, reading.detectedFreq, orderedStrings, subMode, gameActive, target, a4Hz]);

  // Track 0.4-second hold within ±5 cents in Note Hunter game mode
  useEffect(() => {
    if (!gameActive || subMode !== 'hunter') {
      holdStartRef.current = null;
      setHoldProgress(0);
      return;
    }

    const isMatchingTarget =
      livePosition !== null &&
      livePosition.stringNumber === target.stringDef.stringNumber &&
      Math.abs(livePosition.centsOff) <= IN_TUNE_TOLERANCE_CENTS;

    if (!isMatchingTarget) {
      holdStartRef.current = null;
      setHoldProgress(0);
      return;
    }

    const now = performance.now();
    if (holdStartRef.current === null) {
      holdStartRef.current = now;
    }

    const elapsed = now - holdStartRef.current;
    const progress = Math.min(1, elapsed / HOLD_TARGET_MS);
    setHoldProgress(progress);

    if (elapsed >= HOLD_TARGET_MS) {
      holdStartRef.current = null;
      setHoldProgress(0);
      const nextCombo = combo + 1;
      const pointsEarned = 100 + nextCombo * 25;
      setCombo(nextCombo);
      setBestRoundCombo((b) => Math.max(b, nextCombo));
      setScore((s) => s + pointsEarned);
      setHitsCount((h) => h + 1);
      tunerSynth.playComboSuccess(nextCombo);
      setFlashHit(true);
      window.setTimeout(() => setFlashHit(false), 320);
      setTarget(pickNextTarget(lastTargetKeyRef.current));
    }
  }, [livePosition, gameActive, subMode, target, combo, pickNextTarget]);

  // SVG Geometry for the vertical fretless Kamancheh fingerboard
  const boardW = 310;
  const boardH = 310;
  const nutY = 36;
  const boardBottomY = 294;
  const usableH = boardBottomY - nutY;
  // String X positions: Left=String 4 (thickest) -> Right=String 1 (thinnest)
  const stringX = [74, 128, 182, 236];

  const getStringX = (stringNumber: 4 | 3 | 2 | 1) => {
    const idx = orderedStrings.findIndex((s) => s.stringNumber === stringNumber);
    return stringX[idx >= 0 ? idx : 0];
  };

  // Visual guide offsets along each string (show key natural, Koron, and Sori positions)
  const guideOffsets = [0, 3, 4, 7, 8, 10, 11];

  return (
    <div className="flex flex-col gap-3">
      {/* Sub-mode Toggle: Note Hunter Game vs Live Fretless Explorer */}
      <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#1A1D23] border border-white/10 gap-1">
        <button
          type="button"
          onClick={() => setSubMode('hunter')}
          className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
            subMode === 'hunter'
              ? 'bg-[#21C993] text-[#08130F]'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          شکار نت (بازی امتیازی)
        </button>
        <button
          type="button"
          onClick={() => {
            setSubMode('live');
            setGameActive(false);
          }}
          className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
            subMode === 'live'
              ? 'bg-[#21C993] text-[#08130F]'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          دسته زنده کمانچه (آزاد)
        </button>
      </div>

      {/* Target Prompt Card (Note Hunter) OR Live Pitch Feedback Card (Live Mode) */}
      {subMode === 'hunter' ? (
        <div
          className={`rounded-2xl bg-[#1A1D23] border px-4 py-3 transition-all ${
            flashHit
              ? 'border-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.45)]'
              : 'border-white/[0.08]'
          }`}
        >
          {/* Stats Strip: Timer / Combo / Score */}
          <div className="flex items-center justify-between text-xs mb-2.5 pb-2 border-b border-white/[0.07]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-emerald-400 font-bold tabular-nums">
                <Trophy className="w-3.5 h-3.5" />
                {toPersianDigits(score)} امتیاز
              </span>
              <span className="inline-flex items-center gap-1 text-amber-300 font-bold tabular-nums">
                <Flame className="w-3.5 h-3.5" />
                کمبو ×{toPersianDigits(combo)}
              </span>
            </div>
            <span
              className={`font-mono font-bold tabular-nums ${
                timeLeft <= 10 && gameActive ? 'text-red-400' : 'text-zinc-300'
              }`}
            >
              {toPersianDigits(timeLeft)} ثانیه
            </span>
          </div>

          {roundFinished ? (
            <div className="py-2 text-center">
              <div className="text-base font-extrabold text-emerald-400">
                پایان دور شکار نت!
              </div>
              <p className="text-xs text-zinc-300 mt-1">
                {toPersianDigits(hitsCount)} نت دقیق · امتیاز {toPersianDigits(score)} ·
                بهترین کمبو ×{toPersianDigits(bestRoundCombo)}
              </p>
              <button
                type="button"
                onClick={startRound}
                className="mt-3 min-h-[42px] px-5 rounded-xl bg-[#1EC68E] hover:bg-[#25D69B] text-[#08130F] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>شروع دور جدید</span>
              </button>
            </div>
          ) : !gameActive ? (
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-white">
                  آماده شکار نت‌های کمانچه هستید؟
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  هر نت هدف را ۰.۴ ثانیه در بازه ±۵ سنت نگه دارید
                </p>
              </div>
              <button
                type="button"
                onClick={startRound}
                className="min-h-[42px] px-4 rounded-xl bg-[#1EC68E] hover:bg-[#25D69B] text-[#08130F] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>شروع بازی</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm sm:text-base font-extrabold text-white">
                    نت {target.persianName} روی سیم {target.stringDef.persianBase}
                  </span>
                  {target.accidental !== 'natural' && (
                    <AccidentalIcon
                      accidental={target.accidental}
                      className="w-4 h-5 text-[#2EE6A8]"
                    />
                  )}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5 flex items-center gap-2">
                  <span>
                    سیم {toPersianDigits(target.stringDef.stringNumber)} (
                    {target.stringDef.persianNoteWithOctave})
                  </span>
                  <span>·</span>
                  <span>
                    {target.offsetQuarterSteps === 0
                      ? 'سیم دست‌باز'
                      : `${toPersianDigits(Math.round(centsToMmFromNut(target.offsetQuarterSteps * 50)))} میلی‌متر از شیطانک`}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  tunerSynth.playPhraseNote(
                    quarterStepToFrequency(target.quarterStep, a4Hz),
                    1.1
                  )
                }
                className="min-h-[40px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>بشنو</span>
              </button>
            </div>
          )}

          {/* 0.4s Hold Progress Bar */}
          {gameActive && (
            <div className="mt-2.5 h-1.5 w-full rounded-full bg-[#111317] overflow-hidden" dir="ltr">
              <div
                className="h-full bg-[#2EE6A8] transition-all duration-75"
                style={{ width: `${Math.round(holdProgress * 100)}%` }}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#1A1D23] border border-white/[0.08] px-4 py-3 flex items-center justify-between gap-3">
          {livePosition ? (
            <>
              <div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-lg font-extrabold ${
                      livePosition.isInTune ? 'text-emerald-400' : 'text-white'
                    }`}
                  >
                    {livePosition.nearestNote.persianName}
                  </span>
                  {livePosition.nearestNote.accidental !== 'natural' && (
                    <AccidentalIcon
                      accidental={livePosition.nearestNote.accidental}
                      className="w-4 h-5 text-[#2EE6A8]"
                    />
                  )}
                  <span className="text-xs text-zinc-400">
                    (سیم {toPersianDigits(livePosition.stringNumber)})
                  </span>
                </div>
                <div className="text-xs mt-0.5 font-medium">
                  {livePosition.isInTune ? (
                    <span className="text-emerald-400">جای انگشت دقیق است (±۵ سنت)</span>
                  ) : livePosition.centsOff < 0 ? (
                    <span className="text-amber-300">
                      بم است — {toPersianDigits(Math.abs(livePosition.mmDiff).toFixed(1))} میلی‌متر
                      پایین‌تر (به سمت خرک)
                    </span>
                  ) : (
                    <span className="text-red-300">
                      زیر است — {toPersianDigits(Math.abs(livePosition.mmDiff).toFixed(1))} میلی‌متر
                      بالاتر (به سمت شیطانک)
                    </span>
                  )}
                </div>
              </div>
              <span
                dir="ltr"
                className={`font-mono text-xs font-bold tabular-nums ${
                  livePosition.isInTune ? 'text-emerald-400' : 'text-zinc-300'
                }`}
              >
                {livePosition.centsOff > 0 ? '+' : ''}
                {Math.round(livePosition.centsOff)}c
              </span>
            </>
          ) : (
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-400">
                {micStatus === 'listening'
                  ? 'روی هر سیم آرشه بکشید یا روی دسته ضربه بزنید تا صدا پخش شود'
                  : 'برای ردیابی زنده روی دسته، میکروفون را فعال کنید'}
              </span>
              {micStatus !== 'listening' && (
                <button
                  type="button"
                  onClick={onRequestMic}
                  className="min-h-[36px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>میکروفون</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Vertical Interactive Fretless Kamancheh Fingerboard */}
      <div className="rounded-3xl bg-[#1A1D23] border border-white/[0.08] px-3 py-3 flex flex-col items-center">
        {/* Live mm/cent offset mini-cue during Note Hunter */}
        {subMode === 'hunter' && gameActive && livePosition && (
          <div className="mb-2 text-xs font-semibold text-center">
            {livePosition.isInTune ? (
              <span className="text-emerald-400">
                دقیق! کمی نگه دارید ({toPersianDigits(Math.round(holdProgress * 100))}٪)
              </span>
            ) : livePosition.centsOff < 0 ? (
              <span className="text-amber-300">
                بم است ({toPersianDigits(Math.abs(Math.round(livePosition.centsOff)))}- سنت ·{' '}
                {toPersianDigits(Math.abs(livePosition.mmDiff).toFixed(1))} م‌م پایین‌تر)
              </span>
            ) : (
              <span className="text-red-300">
                زیر است ({toPersianDigits(Math.round(livePosition.centsOff))}+ سنت ·{' '}
                {toPersianDigits(Math.abs(livePosition.mmDiff).toFixed(1))} م‌م بالاتر)
              </span>
            )}
          </div>
        )}

        <div className="w-full max-w-[330px] select-none" dir="ltr">
          <svg
            viewBox={`0 0 ${boardW} ${boardH}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label="دسته بدون پرده کمانچه با راهنمای نت‌های بکار، کرن و سری"
          >
            <defs>
              <linearGradient id="neckWoodGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#3B210E" />
                <stop offset="22%" stopColor="#6B4221" />
                <stop offset="50%" stopColor="#8B5A2B" />
                <stop offset="78%" stopColor="#643C1C" />
                <stop offset="100%" stopColor="#2F190A" />
              </linearGradient>
              <filter id="dotGlow" x="-80%" y="-80%" width="260%" height="260%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Open String Headers above the nut */}
            {orderedStrings.map((s, i) => (
              <g key={`hdr-${s.stringNumber}`}>
                <text
                  x={stringX[i]}
                  y="14"
                  textAnchor="middle"
                  fill={
                    subMode === 'hunter' &&
                    gameActive &&
                    target.stringDef.stringNumber === s.stringNumber
                      ? '#2EE6A8'
                      : '#D4D4D8'
                  }
                  fontSize="12"
                  fontWeight="700"
                  style={{ fontFamily: 'Vazirmatn, sans-serif' }}
                >
                  {s.persianName}
                </text>
                <text
                  x={stringX[i]}
                  y="27"
                  textAnchor="middle"
                  fill="#71717A"
                  fontSize="9.5"
                  style={{ fontFamily: 'Vazirmatn, sans-serif' }}
                >
                  سیم {toPersianDigits(s.stringNumber)}
                </text>
              </g>
            ))}

            {/* Fretless Curved Walnut Fingerboard Neck */}
            <path
              d={`M 50 ${nutY} L 260 ${nutY} L 268 ${boardBottomY} L 42 ${boardBottomY} Z`}
              fill="url(#neckWoodGrad)"
              stroke="#4A2B13"
              strokeWidth="1.2"
            />

            {/* Bone Nut (شیطانک) */}
            <rect
              x="49"
              y={nutY - 3}
              width="212"
              height="6.5"
              rx="2"
              fill="#E7DBC7"
              stroke="#5A4632"
              strokeWidth="0.7"
            />

            {/* Subtle Fretless Acoustic Guide Lines (Natural, Koron, Sori) */}
            {guideOffsets.slice(1).map((off) => {
              const y = nutY + centsToBoardYRatio(off * 50) * usableH;
              const isQuarterGuide = off % 2 === 1;
              return (
                <line
                  key={`guide-${off}`}
                  x1="50"
                  y1={y}
                  x2="260"
                  y2={y}
                  stroke={isQuarterGuide ? '#2DD4BF' : '#F4E8D8'}
                  strokeOpacity={isQuarterGuide ? '0.22' : '0.16'}
                  strokeWidth={isQuarterGuide ? '0.9' : '1'}
                  strokeDasharray={isQuarterGuide ? '3 4' : undefined}
                />
              );
            })}

            {/* 4 Progressive-Thickness Kamancheh Strings */}
            {orderedStrings.map((s, i) => {
              const isTargetStr =
                subMode === 'hunter' &&
                gameActive &&
                target.stringDef.stringNumber === s.stringNumber;
              const thickness = 2.4 - i * 0.35;
              return (
                <line
                  key={`str-${s.stringNumber}`}
                  x1={stringX[i]}
                  y1={nutY}
                  x2={stringX[i]}
                  y2={boardBottomY}
                  stroke={isTargetStr ? '#6EE7B7' : '#D6C8B6'}
                  strokeOpacity={isTargetStr ? '0.95' : '0.82'}
                  strokeWidth={thickness}
                />
              );
            })}

            {/* Clickable Guide Markers on Every String (Natural, Koron, Sori) */}
            {orderedStrings.map((s, sIdx) =>
              guideOffsets.map((off) => {
                const qs = s.quarterStep + off;
                const stepInfo = PERSIAN_NOTES_24TET[((qs % 24) + 24) % 24];
                const y =
                  off === 0
                    ? nutY + 11
                    : nutY + centsToBoardYRatio(off * 50) * usableH;
                const x = stringX[sIdx];
                const isQuarter =
                  stepInfo.accidental === 'koron' || stepInfo.accidental === 'sori';
                const isCurrentTarget =
                  subMode === 'hunter' &&
                  gameActive &&
                  target.stringDef.stringNumber === s.stringNumber &&
                  target.offsetQuarterSteps === off;

                return (
                  <g
                    key={`pt-${s.stringNumber}-${off}`}
                    onClick={() =>
                      tunerSynth.playPhraseNote(
                        quarterStepToFrequency(qs, a4Hz),
                        0.95
                      )
                    }
                    className="cursor-pointer"
                  >
                    {isCurrentTarget ? (
                      <>
                        <circle
                          cx={x}
                          cy={y}
                          r="13"
                          fill="#10B981"
                          fillOpacity="0.22"
                          stroke="#2EE6A8"
                          strokeWidth="2"
                          filter="url(#dotGlow)"
                        />
                        <text
                          x={x}
                          y={y + 3.5}
                          textAnchor="middle"
                          fill="#ECFEFF"
                          fontSize="9.5"
                          fontWeight="800"
                          style={{ fontFamily: 'Vazirmatn, sans-serif' }}
                        >
                          {stepInfo.faBase}
                        </text>
                      </>
                    ) : (
                      <>
                        <circle
                          cx={x}
                          cy={y}
                          r={isQuarter ? '5.5' : '6'}
                          fill={isQuarter ? '#0D2A27' : '#1A130D'}
                          fillOpacity="0.82"
                          stroke={isQuarter ? '#2DD4BF' : '#B99F84'}
                          strokeOpacity={isQuarter ? '0.65' : '0.45'}
                          strokeWidth="1"
                        />
                        <text
                          x={x}
                          y={y + 3}
                          textAnchor="middle"
                          fill={isQuarter ? '#5EEAD4' : '#E7DBC7'}
                          fontSize="7.5"
                          fontWeight="600"
                          style={{ fontFamily: 'Vazirmatn, sans-serif' }}
                        >
                          {stepInfo.accidental === 'koron'
                            ? 'ک'
                            : stepInfo.accidental === 'sori'
                              ? 'س'
                              : stepInfo.faBase}
                        </text>
                      </>
                    )}
                  </g>
                );
              })
            )}

            {/* Live Pitch Tracker Dot (Glowing Emerald when within ±5 cents) */}
            {livePosition && (
              <g
                style={{
                  transform: `translate(${getStringX(livePosition.stringNumber)}px, ${(
                    nutY +
                    livePosition.yRatio * usableH
                  ).toFixed(1)}px)`,
                  transition: 'transform 85ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <circle
                  cx="0"
                  cy="0"
                  r="11"
                  fill={livePosition.isInTune ? '#10B981' : '#F59E0B'}
                  fillOpacity="0.3"
                  filter="url(#dotGlow)"
                />
                <circle
                  cx="0"
                  cy="0"
                  r="6.2"
                  fill={livePosition.isInTune ? '#2EE6A8' : '#FBBF24'}
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
              </g>
            )}
          </svg>
        </div>

        {/* Legend with crisp inline Sori & Koron SVGs */}
        <div className="mt-2 pt-2 border-t border-white/[0.06] w-full flex items-center justify-center gap-4 text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <AccidentalIcon accidental="koron" className="w-3 h-3.5 text-[#2EE6A8]" />
            <span>ک = کرن (-۵۰)</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <AccidentalIcon accidental="sori" className="w-3 h-3.5 text-[#2EE6A8]" />
            <span>س = سری (+۵۰)</span>
          </span>
          <span>لمس نت = پخش صدا</span>
        </div>
      </div>
    </div>
  );
}
