import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Pause, Play, Plus } from 'lucide-react';
import { MetronomeAccent, tunerSynth } from '../audio/synth';
import { toPersianDigits } from '../music/tunings';

export type TimeSignatureId = '2/4' | '3/4' | '6/8' | '5/8' | '7/8';

interface TimeSignatureDef {
  id: TimeSignatureId;
  labelFa: string;
  /** Beat accent pattern for each subdivision in the bar */
  accents: MetronomeAccent[];
  /** Multiplier for subdivision interval relative to quarter-note BPM (1 for /4, 0.5 for /8) */
  beatMultiplier: number;
}

const TIME_SIGNATURES: ReadonlyArray<TimeSignatureDef> = [
  { id: '2/4', labelFa: '۲/۴', accents: ['strong', 'weak'], beatMultiplier: 1 },
  { id: '3/4', labelFa: '۳/۴', accents: ['strong', 'weak', 'weak'], beatMultiplier: 1 },
  {
    id: '6/8',
    labelFa: '۶/۸',
    accents: ['strong', 'weak', 'weak', 'medium', 'weak', 'weak'],
    beatMultiplier: 0.5,
  },
  {
    id: '5/8',
    labelFa: '۵/۸',
    accents: ['strong', 'weak', 'weak', 'medium', 'weak'],
    beatMultiplier: 0.5,
  },
  {
    id: '7/8',
    labelFa: '۷/۸',
    accents: ['strong', 'weak', 'weak', 'medium', 'weak', 'medium', 'weak'],
    beatMultiplier: 0.5,
  },
];

export function PersianMetronome() {
  const [expanded, setExpanded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(84);
  const [signatureId, setSignatureId] = useState<TimeSignatureId>('6/8');
  const [currentBeat, setCurrentBeat] = useState<number>(-1);

  const signature =
    TIME_SIGNATURES.find((s) => s.id === signatureId) ?? TIME_SIGNATURES[0];

  const beatIdxRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const bpmRef = useRef(bpm);
  const sigRef = useRef(signature);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  useEffect(() => {
    sigRef.current = signature;
    beatIdxRef.current = 0;
    if (!isPlaying) setCurrentBeat(-1);
  }, [signature, isPlaying]);

  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setCurrentBeat(-1);
      beatIdxRef.current = 0;
      return;
    }

    let cancelled = false;
    let nextTickTime = performance.now();

    const tick = () => {
      if (cancelled) return;
      const activeSig = sigRef.current;
      const stepIndex = beatIdxRef.current % activeSig.accents.length;
      const accent = activeSig.accents[stepIndex];

      tunerSynth.playMetronomeClick(accent);
      setCurrentBeat(stepIndex);

      beatIdxRef.current = (stepIndex + 1) % activeSig.accents.length;

      const intervalMs = (60000 / bpmRef.current) * activeSig.beatMultiplier;
      nextTickTime += intervalMs;
      const driftAdjustedDelay = Math.max(20, nextTickTime - performance.now());
      timerRef.current = window.setTimeout(tick, driftAdjustedDelay);
    };

    tick();

    return () => {
      cancelled = true;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isPlaying]);

  const stepBpm = (delta: number) => {
    setBpm((prev) => Math.max(40, Math.min(180, prev + delta)));
  };

  return (
    <section
      aria-label="مترونوم ایرانی"
      className="rounded-2xl bg-[#1A1D23] border border-white/[0.08] px-3.5 py-2.5 transition-all"
    >
      {/* Compact Header Row */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'توقف مترونوم' : 'شروع مترونوم'}
            className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0 ${
              isPlaying
                ? 'bg-[#21C993] text-[#08130F] shadow-[0_0_18px_rgba(16,185,129,0.45)]'
                : 'bg-[#111317] border border-white/10 text-emerald-400 hover:bg-white/[0.05]'
            }`}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current translate-x-[0.5px]" />
            )}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-white whitespace-nowrap">
                مترونوم ایرانی
              </span>
              <span className="text-xs font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
                {toPersianDigits(bpm)} BPM
              </span>
              <span className="text-xs text-zinc-400 font-semibold whitespace-nowrap">
                · {signature.labelFa}
              </span>
            </div>

            {/* Live Visual Beat Pulses */}
            <div className="mt-1.5 flex items-center gap-1.5" dir="ltr">
              {signature.accents.map((accent, idx) => {
                const active = isPlaying && currentBeat === idx;
                return (
                  <span
                    key={idx}
                    className={`rounded-full transition-all duration-75 ${
                      accent === 'strong'
                        ? 'w-2.5 h-2.5'
                        : accent === 'medium'
                          ? 'w-2 h-2'
                          : 'w-1.5 h-1.5'
                    } ${
                      active
                        ? accent === 'strong'
                          ? 'bg-[#2EE6A8] scale-125 shadow-[0_0_10px_rgba(46,230,168,0.9)]'
                          : accent === 'medium'
                            ? 'bg-teal-300 scale-125 shadow-[0_0_8px_rgba(94,234,212,0.75)]'
                            : 'bg-zinc-200 scale-110'
                        : accent === 'strong'
                          ? 'bg-emerald-500/35'
                          : accent === 'medium'
                            ? 'bg-teal-500/25'
                            : 'bg-zinc-700'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          aria-label={expanded ? 'بستن تنظیمات مترونوم' : 'باز کردن تنظیمات مترونوم'}
          className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.04] hover:bg-white/[0.08] flex items-center justify-center text-zinc-300 cursor-pointer shrink-0"
        >
          {expanded ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Collapsible Controls: Time Signatures + BPM Slider */}
      {expanded && (
        <div className="mt-3 pt-3 border-t border-white/[0.07] flex flex-col gap-3">
          {/* Persian Time Signatures */}
          <div className="flex items-center justify-between gap-1.5">
            {TIME_SIGNATURES.map((sig) => {
              const active = sig.id === signatureId;
              return (
                <button
                  key={sig.id}
                  type="button"
                  onClick={() => setSignatureId(sig.id)}
                  className={`flex-1 min-h-[36px] rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                      : 'bg-[#111317] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {sig.labelFa}
                </button>
              );
            })}
          </div>

          {/* BPM Slider (40-180) */}
          <div className="flex items-center gap-2.5" dir="ltr">
            <button
              type="button"
              onClick={() => stepBpm(-2)}
              aria-label="کاهش سرعت مترونوم"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#111317] border border-white/[0.08] hover:bg-white/[0.06] flex items-center justify-center text-zinc-200 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            <input
              type="range"
              min={40}
              max={180}
              step={1}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="studio-slider flex-1 h-8"
              aria-label="تنظیم سرعت مترونوم"
            />

            <button
              type="button"
              onClick={() => stepBpm(2)}
              aria-label="افزایش سرعت مترونوم"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#111317] border border-white/[0.08] hover:bg-white/[0.06] flex items-center justify-center text-zinc-200 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
