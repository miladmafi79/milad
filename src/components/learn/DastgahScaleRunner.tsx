import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Mic, Pause, Play, RotateCcw, Star, Volume2 } from 'lucide-react';
import { MicStatus, TunerReading } from '../../audio/useTunerEngine';
import { tunerSynth } from '../../audio/synth';
import {
  DastgahId,
  PERSIAN_DASTGAHS,
  ScaleDirection,
  buildDastgahSequence,
} from '../../music/dastgahs';
import {
  ResolvedNote,
  calculateRawCents,
  toPersianDigits,
} from '../../music/tunings';
import { AccidentalIcon } from '../AccidentalIcon';

interface DastgahScaleRunnerProps {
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

interface NoteAttemptRecord {
  note: ResolvedNote;
  hit: boolean;
  avgCents: number;
}

const HIT_TOLERANCE_CENTS = 14;
const WAIT_HOLD_MS = 220;
const RHYTHM_STEP_SEC = 1.6;

export function DastgahScaleRunner({
  a4Hz,
  micStatus,
  reading,
  onRequestMic,
  onReward,
}: DastgahScaleRunnerProps) {
  const [dastgahId, setDastgahId] = useState<DastgahId>('shoor');
  const [direction, setDirection] = useState<ScaleDirection>('both');
  const [waitMode, setWaitMode] = useState<boolean>(true); // Default ON for beginners
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [scrollPos, setScrollPos] = useState<number>(0);
  const [holdRatio, setHoldRatio] = useState<number>(0);
  const [records, setRecords] = useState<NoteAttemptRecord[]>([]);
  const [finished, setFinished] = useState<boolean>(false);

  const dastgah =
    PERSIAN_DASTGAHS.find((d) => d.id === dastgahId) ?? PERSIAN_DASTGAHS[0];

  const sequence = useMemo(
    () => buildDastgahSequence(dastgah, direction, a4Hz),
    [dastgah, direction, a4Hz]
  );

  const currentTarget = sequence[currentIdx] ?? sequence[0];

  const holdStartRef = useRef<number | null>(null);
  const centsAccumulatorRef = useRef<number[]>([]);
  const recordsRef = useRef<NoteAttemptRecord[]>([]);
  const readingRef = useRef(reading);
  useEffect(() => {
    readingRef.current = reading;
  }, [reading]);

  const startRun = useCallback(() => {
    if (micStatus !== 'listening') {
      onRequestMic();
    }
    setCurrentIdx(0);
    setScrollPos(0);
    setHoldRatio(0);
    setRecords([]);
    recordsRef.current = [];
    holdStartRef.current = null;
    centsAccumulatorRef.current = [];
    setFinished(false);
    setIsRunning(true);
    // Play first target note softly so musician hears starting anchor
    if (sequence[0]) {
      tunerSynth.playPhraseNote(sequence[0].frequency, 0.75);
    }
  }, [micStatus, onRequestMic, sequence]);

  // Reset run cleanly if user switches Dastgah or direction
  useEffect(() => {
    setIsRunning(false);
    setFinished(false);
    setCurrentIdx(0);
    setScrollPos(0);
    setRecords([]);
    recordsRef.current = [];
  }, [dastgahId, direction]);

  const completeRun = useCallback(
    (finalRecords: NoteAttemptRecord[]) => {
      setIsRunning(false);
      setFinished(true);
      const hitCount = finalRecords.filter((r) => r.hit).length;
      const accuracy =
        finalRecords.length > 0
          ? Math.round((hitCount / finalRecords.length) * 100)
          : 0;
      const stars = accuracy >= 88 ? 3 : accuracy >= 68 ? 2 : accuracy >= 40 ? 1 : 0;
      if (stars > 0) {
        tunerSynth.playComboSuccess(stars + 1);
        onReward({
          score: hitCount * 40 + accuracy,
          stars,
          completedSession: true,
        });
      }
    },
    [onReward]
  );

  // Main animation & pitch-checking loop (supports both Wait Mode & Continuous Rhythm Run)
  useEffect(() => {
    if (!isRunning) return;

    let rafId = 0;
    let lastTime = performance.now();
    let localScroll = currentIdx;

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const targetNote = sequence[currentIdx];
      if (!targetNote) {
        completeRun(recordsRef.current);
        return;
      }

      const cur = readingRef.current;
      let centsOff = 999;
      if (cur.hasSignal && cur.detectedFreq) {
        centsOff = calculateRawCents(cur.detectedFreq, targetNote.frequency);
      }

      const isHitNow = Math.abs(centsOff) <= HIT_TOLERANCE_CENTS;

      if (isHitNow) {
        centsAccumulatorRef.current.push(centsOff);
      }

      if (waitMode) {
        // Smoothly glide visual lane to currentIdx and wait until user plays the note accurately
        localScroll += (currentIdx - localScroll) * Math.min(1, dtSec * 12);
        setScrollPos(localScroll);

        if (isHitNow) {
          if (holdStartRef.current === null) holdStartRef.current = now;
          const held = now - holdStartRef.current;
          setHoldRatio(Math.min(1, held / WAIT_HOLD_MS));

          if (held >= WAIT_HOLD_MS) {
            const samples = centsAccumulatorRef.current;
            const avgCents =
              samples.length > 0
                ? samples.reduce((a, b) => a + b, 0) / samples.length
                : 0;
            const nextRec: NoteAttemptRecord = {
              note: targetNote,
              hit: true,
              avgCents,
            };
            recordsRef.current = [...recordsRef.current, nextRec];
            setRecords(recordsRef.current);
            tunerSynth.playComboSuccess(1);

            holdStartRef.current = null;
            centsAccumulatorRef.current = [];
            setHoldRatio(0);

            if (currentIdx + 1 >= sequence.length) {
              completeRun(recordsRef.current);
              return;
            }
            setCurrentIdx((idx) => idx + 1);
            return;
          }
        } else {
          holdStartRef.current = null;
          setHoldRatio(0);
        }
      } else {
        // Continuous Guitar-Hero style scrolling
        localScroll += dtSec / RHYTHM_STEP_SEC;
        setScrollPos(localScroll);

        if (isHitNow) {
          setHoldRatio(1);
        } else {
          setHoldRatio(0);
        }

        if (localScroll >= currentIdx + 0.85) {
          const samples = centsAccumulatorRef.current;
          const hit = samples.length >= 2;
          const avgCents =
            samples.length > 0
              ? samples.reduce((a, b) => a + b, 0) / samples.length
              : 0;
          const nextRec: NoteAttemptRecord = {
            note: targetNote,
            hit,
            avgCents,
          };
          recordsRef.current = [...recordsRef.current, nextRec];
          setRecords(recordsRef.current);
          if (hit) tunerSynth.playComboSuccess(1);

          centsAccumulatorRef.current = [];
          setHoldRatio(0);

          if (currentIdx + 1 >= sequence.length) {
            completeRun(recordsRef.current);
            return;
          }
          setCurrentIdx((idx) => idx + 1);
          return;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isRunning, currentIdx, waitMode, sequence, completeRun]);

  // Compute aggregated Intonation Report per unique note in the Dastgah
  const intonationReport = useMemo(() => {
    if (!finished || records.length === 0) return null;

    const byNote = new Map<
      number,
      { note: ResolvedNote; centsList: number[]; hits: number; total: number }
    >();

    for (const r of records) {
      const existing = byNote.get(r.note.quarterStep) ?? {
        note: r.note,
        centsList: [],
        hits: 0,
        total: 0,
      };
      existing.total += 1;
      if (r.hit) {
        existing.hits += 1;
        existing.centsList.push(r.avgCents);
      }
      byNote.set(r.note.quarterStep, existing);
    }

    const items = Array.from(byNote.values()).map((entry) => {
      const avgCents =
        entry.centsList.length > 0
          ? entry.centsList.reduce((a, b) => a + b, 0) / entry.centsList.length
          : 0;
      let tendency: 'good' | 'flat' | 'sharp' | 'missed' = 'good';
      if (entry.hits === 0) tendency = 'missed';
      else if (avgCents < -5) tendency = 'flat';
      else if (avgCents > 5) tendency = 'sharp';
      return {
        note: entry.note,
        avgCents,
        tendency,
      };
    });

    const hitTotal = records.filter((r) => r.hit).length;
    const accuracy = Math.round((hitTotal / records.length) * 100);
    const stars = accuracy >= 88 ? 3 : accuracy >= 68 ? 2 : accuracy >= 40 ? 1 : 0;

    return { items, accuracy, stars };
  }, [finished, records]);

  // Live cents vs current target for immediate pitch feedback
  const liveCentsOff =
    isRunning && reading.hasSignal && reading.detectedFreq && currentTarget
      ? calculateRawCents(reading.detectedFreq, currentTarget.frequency)
      : null;

  return (
    <div className="flex flex-col gap-3">
      {/* Dastgah Picker */}
      <div className="rounded-2xl bg-[#1A1D23] border border-white/[0.08] p-3.5 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-zinc-200">انتخاب دستگاه ایرانی</span>
          <span className="text-[11px] text-emerald-400 font-semibold">
            دستگاه {dastgah.name}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {PERSIAN_DASTGAHS.map((d) => {
            const selected = d.id === dastgahId;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setDastgahId(d.id)}
                className={`min-h-[38px] rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#21C993] border-emerald-300 text-[#08130F]'
                    : 'bg-[#111317] border-white/[0.07] text-zinc-300 hover:bg-white/[0.05]'
                }`}
              >
                {d.name}
              </button>
            );
          })}
        </div>

        <div className="text-[11px] text-zinc-400 leading-relaxed">
          {dastgah.subtitle}
        </div>

        {/* Direction & Wait Mode Row */}
        <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center p-0.5 rounded-xl bg-[#111317] border border-white/[0.07]">
            {(
              [
                { id: 'both', label: 'رفت و برگشت' },
                { id: 'ascending', label: 'صعودی' },
                { id: 'descending', label: 'نزولی' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDirection(opt.id)}
                className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  direction === opt.id
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setWaitMode((w) => !w)}
            aria-pressed={waitMode}
            className={`min-h-[32px] px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
              waitMode
                ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                : 'bg-[#111317] border-white/10 text-zinc-400'
            }`}
          >
            <Check
              className={`w-3.5 h-3.5 ${waitMode ? 'opacity-100' : 'opacity-30'}`}
            />
            <span>حالت انتظار (Wait Mode)</span>
          </button>
        </div>
      </div>

      {/* Intonation Report OR Guitar-Hero Scrolling Note Highway */}
      {finished && intonationReport ? (
        <div className="rounded-3xl bg-[#1A1D23] border border-emerald-500/30 p-4">
          <div className="text-center pb-3 border-b border-white/[0.07]">
            <div className="text-xs font-bold text-emerald-400">
              کارنامه آنالیز کوک — دستگاه {dastgah.name}
            </div>
            <div className="mt-2 flex items-center justify-center gap-1.5">
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`w-6 h-6 ${
                    n <= intonationReport.stars
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-zinc-700'
                  }`}
                />
              ))}
            </div>
            <div className="mt-1 text-3xl font-extrabold text-white tabular-nums">
              {toPersianDigits(intonationReport.accuracy)}٪ دقت
            </div>
          </div>

          {/* Per-Note Flat/Sharp Tendency Breakdown */}
          <div className="mt-3 flex flex-col gap-1.5 max-h-[210px] overflow-y-auto">
            {intonationReport.items.map((item) => (
              <div
                key={item.note.quarterStep}
                className="rounded-xl bg-[#111317] px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-1.5 font-bold text-zinc-100">
                  <span>{item.note.persianName}</span>
                  {item.note.accidental !== 'natural' && (
                    <AccidentalIcon
                      accidental={item.note.accidental}
                      className="w-3.5 h-4 text-[#2EE6A8]"
                    />
                  )}
                </div>

                {item.tendency === 'good' ? (
                  <span className="text-emerald-400 font-semibold">
                    دقیق ({toPersianDigits(Math.round(item.avgCents))} سنت)
                  </span>
                ) : item.tendency === 'flat' ? (
                  <span className="text-amber-300 font-semibold">
                    متمایل به بم ({toPersianDigits(Math.round(item.avgCents))} سنت)
                  </span>
                ) : item.tendency === 'sharp' ? (
                  <span className="text-red-300 font-semibold">
                    متمایل به زیر (+{toPersianDigits(Math.round(item.avgCents))} سنت)
                  </span>
                ) : (
                  <span className="text-zinc-500 font-medium">نواخته نشد</span>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={startRun}
            className="mt-3.5 w-full min-h-[46px] rounded-2xl bg-[#1EC68E] hover:bg-[#25D69B] text-[#08130F] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>اجرای دوباره گام {dastgah.name}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Guitar-Hero Style Horizontal Scrolling Note Track */}
          <div className="rounded-3xl bg-[#1A1D23] border border-white/[0.08] p-3.5">
            <div className="flex items-center justify-between text-xs mb-2.5">
              <span className="text-zinc-300 font-bold">
                نت {toPersianDigits(Math.min(currentIdx + 1, sequence.length))} از{' '}
                {toPersianDigits(sequence.length)}
              </span>

              {currentTarget && (
                <button
                  type="button"
                  onClick={() =>
                    tunerSynth.playPhraseNote(currentTarget.frequency, 0.85)
                  }
                  className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-bold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>شنیدن {currentTarget.persianName}</span>
                </button>
              )}
            </div>

            {/* Scrolling Highway Viewport (LTR coordinate space for smooth left-to-right hit-line) */}
            <div
              dir="ltr"
              className="relative h-[132px] w-full rounded-2xl bg-[#111317] border border-white/[0.07] overflow-hidden"
            >
              {/* Subtle staff horizontal guide lines */}
              <div className="absolute inset-x-0 top-1/4 h-px bg-white/[0.04]" />
              <div className="absolute inset-x-0 top-1/2 h-px bg-white/[0.06]" />
              <div className="absolute inset-x-0 top-3/4 h-px bg-white/[0.04]" />

              {/* Target Hit-Line (Positioned at 24% from left) */}
              <div
                className={`absolute top-2 bottom-2 left-[24%] w-[3px] rounded-full transition-colors ${
                  holdRatio > 0
                    ? 'bg-[#2EE6A8] shadow-[0_0_18px_rgba(46,230,168,0.9)]'
                    : 'bg-emerald-500/45'
                }`}
              />

              {/* Scrolling Persian Note Blocks */}
              {sequence.map((note, idx) => {
                const deltaSteps = idx - scrollPos;
                if (deltaSteps < -1.4 || deltaSteps > 4.2) return null;

                // Map deltaSteps=0 to hit-line (24%), upcoming notes approach from right
                const leftPct = 24 + deltaSteps * 22;
                // Map pitch height vertically inside the highway
                const minQs = Math.min(...dastgah.quarterSteps);
                const maxQs = Math.max(...dastgah.quarterSteps);
                const heightRatio =
                  maxQs > minQs ? (note.quarterStep - minQs) / (maxQs - minQs) : 0.5;
                const topPct = 76 - heightRatio * 54;

                const isCurrent = idx === currentIdx && isRunning;
                const pastRecord = records[idx];

                return (
                  <div
                    key={`${idx}-${note.quarterStep}`}
                    style={{
                      left: `${leftPct.toFixed(1)}%`,
                      top: `${topPct.toFixed(1)}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute min-w-[66px] h-[36px] px-2.5 rounded-xl border flex items-center justify-center gap-1 transition-colors ${
                      pastRecord?.hit
                        ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200 opacity-60'
                        : pastRecord && !pastRecord.hit
                          ? 'bg-red-500/20 border-red-400/60 text-red-200 opacity-55'
                          : isCurrent
                            ? 'bg-[#21C993] border-emerald-200 text-[#08130F] shadow-[0_0_22px_rgba(46,230,168,0.55)] z-10'
                            : 'bg-[#1D2129] border-white/15 text-zinc-100'
                    }`}
                  >
                    <span dir="rtl" className="text-xs font-extrabold whitespace-nowrap">
                      {note.persianName}
                    </span>
                    {note.accidental !== 'natural' && (
                      <AccidentalIcon
                        accidental={note.accidental}
                        className={`w-3.5 h-4 shrink-0 ${
                          isCurrent ? 'text-[#08130F]' : 'text-[#2EE6A8]'
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Live Pitch Cue Bar */}
            <div className="mt-2.5 flex items-center justify-between text-xs min-h-[22px]">
              {isRunning && currentTarget ? (
                <>
                  <span className="text-zinc-300 font-semibold">
                    نت فعلی:{' '}
                    <strong className="text-emerald-400">
                      {currentTarget.persianName}
                    </strong>
                  </span>
                  {liveCentsOff === null ? (
                    <span className="text-zinc-500">بنوازید...</span>
                  ) : Math.abs(liveCentsOff) <= HIT_TOLERANCE_CENTS ? (
                    <span className="text-emerald-400 font-bold">دقیق!</span>
                  ) : liveCentsOff < 0 ? (
                    <span className="text-amber-300 font-semibold">بم است (بالاتر)</span>
                  ) : (
                    <span className="text-red-300 font-semibold">زیر است (پایین‌تر)</span>
                  )}
                </>
              ) : (
                <span className="text-zinc-400 text-[11px]">
                  {waitMode
                    ? 'حالت انتظار فعال است: تا نت را دقیق نزنید حرکت متوقف می‌ماند'
                    : 'حالت ریتمیک: نت‌ها با سرعت ثابت به سمت خط هدف حرکت می‌کنند'}
                </span>
              )}
            </div>
          </div>

          {/* Start / Pause Control */}
          <button
            type="button"
            onClick={() => (isRunning ? setIsRunning(false) : startRun())}
            className={`w-full min-h-[50px] rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
              isRunning
                ? 'bg-[#1A1D23] border border-white/15 text-zinc-200 hover:bg-white/[0.06]'
                : 'bg-[#1EC68E] hover:bg-[#25D69B] text-[#08130F] shadow-[0_6px_22px_rgba(16,185,129,0.28)]'
            }`}
          >
            {micStatus !== 'listening' && !isRunning ? (
              <>
                <Mic className="w-4 h-4" />
                <span>فعال‌سازی میکروفون و شروع گام‌نوازی</span>
              </>
            ) : isRunning ? (
              <>
                <Pause className="w-4 h-4" />
                <span>توقف اجرا</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>شروع گام‌نوازی دستگاه {dastgah.name}</span>
              </>
            )}
          </button>
        </>
      )}
    </div>
  );
}
