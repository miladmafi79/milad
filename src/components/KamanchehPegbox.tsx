import { Check, Pencil, Volume2 } from 'lucide-react';
import { TunerMode } from '../audio/useTunerEngine';
import {
  CHROMATIC_NOTES_12TET,
  ChromaticScaleMode,
  PERSIAN_NOTES_24TET,
  StringNoteDef,
  TuningPreset,
  quarterStepToFrequency,
  toPersianDigits,
} from '../music/tunings';
import { AccidentalIcon } from './AccidentalIcon';

interface KamanchehPegboxProps {
  preset: TuningPreset;
  /** Active 4 strings (preset defaults merged with any manual user customizations) */
  strings: StringNoteDef[];
  mode: TunerMode;
  chromaticScale: ChromaticScaleMode;
  onChangeChromaticScale: (scale: ChromaticScaleMode) => void;
  a4Hz: number;
  activeStringNumber: 4 | 3 | 2 | 1 | null;
  activeChromaticQuarterStep: number | null;
  isLockedInTune: boolean;
  tunedStrings: Set<number>;
  playingQuarterStep: number | null;
  onSelectString: (stringDef: StringNoteDef) => void;
  onEditString: (stringDef: StringNoteDef) => void;
  onPlayChromaticQuarterStep: (quarterStep: number) => void;
}

export function KamanchehPegbox({
  preset,
  strings,
  mode,
  chromaticScale,
  onChangeChromaticScale,
  a4Hz,
  activeStringNumber,
  activeChromaticQuarterStep,
  isLockedInTune,
  tunedStrings,
  playingQuarterStep,
  onSelectString,
  onEditString,
  onPlayChromaticQuarterStep,
}: KamanchehPegboxProps) {
  // Chromatic Mode ("کروماتیک (آزاد)"): supports Persian 24-TET (default) & Standard 12-TET
  if (preset.isChromatic) {
    const active24Index =
      activeChromaticQuarterStep !== null
        ? ((activeChromaticQuarterStep % 24) + 24) % 24
        : null;
    const active12Index =
      activeChromaticQuarterStep !== null
        ? ((Math.round(activeChromaticQuarterStep / 2) % 12) + 12) % 12
        : null;

    return (
      <section
        aria-label="صفحه نت‌های کروماتیک"
        className="w-full px-3.5 pt-1 pb-3 flex flex-col gap-2.5"
      >
        {/* 24-TET Persian vs 12-TET Standard Mode Toggle */}
        <div
          role="group"
          aria-label="نوع گام کروماتیک"
          className="grid grid-cols-2 p-1 rounded-2xl bg-[#1A1D23] border border-white/10 gap-1"
        >
          <button
            type="button"
            onClick={() => onChangeChromaticScale('24tet')}
            className={`min-h-[38px] px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap truncate ${
              chromaticScale === '24tet'
                ? 'bg-[#21C993] text-[#08130F] shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            کروماتیک ایرانی / ربع‌پرده (۲۴ گام)
          </button>
          <button
            type="button"
            onClick={() => onChangeChromaticScale('12tet')}
            className={`min-h-[38px] px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap truncate ${
              chromaticScale === '12tet'
                ? 'bg-[#21C993] text-[#08130F] shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            کروماتیک استاندارد (۱۲ گام)
          </button>
        </div>

        {/* Interactive Note Buttons (4th octave C4 = quarterStep 120) */}
        {chromaticScale === '24tet' ? (
          <div className="grid grid-cols-4 gap-1.5 max-h-[208px] overflow-y-auto pr-0.5">
            {PERSIAN_NOTES_24TET.map((note) => {
              const quarterStep = 120 + note.step; // Octave 4 (C4..B4 Sori)
              const freq = quarterStepToFrequency(quarterStep, a4Hz);
              const isActive = active24Index === note.step;
              const isPlaying = playingQuarterStep === quarterStep;
              const isQuarter = note.accidental === 'koron' || note.accidental === 'sori';

              return (
                <button
                  key={note.step}
                  type="button"
                  onClick={() => onPlayChromaticQuarterStep(quarterStep)}
                  className={`min-h-[48px] rounded-xl px-1.5 py-1.5 flex flex-col items-center justify-center border transition-all cursor-pointer active:scale-[0.96] ${
                    isActive && isLockedInTune
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.3)]'
                      : isActive || isPlaying
                        ? 'bg-emerald-500/15 border-emerald-400/75 text-emerald-100'
                        : isQuarter
                          ? 'bg-[#151A20] border-teal-500/20 text-teal-100 hover:bg-[#1B222A]'
                          : note.accidental !== 'natural'
                            ? 'bg-[#14171D] border-white/[0.06] text-zinc-300 hover:bg-[#1D212A]'
                            : 'bg-[#1A1D23] border-white/[0.1] text-zinc-100 hover:bg-[#222731]'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1 leading-tight">
                    <span className="text-xs font-bold whitespace-nowrap">
                      {note.fa}
                    </span>
                    {isQuarter && (
                      <AccidentalIcon
                        accidental={note.accidental}
                        className="w-3.5 h-4 text-[#2EE6A8] shrink-0"
                      />
                    )}
                  </div>
                  <span
                    dir="ltr"
                    className="font-mono text-[9.5px] text-zinc-400 tabular-nums mt-0.5"
                  >
                    {freq.toFixed(1)}Hz
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {CHROMATIC_NOTES_12TET.map((note, idx) => {
              const quarterStep = 120 + note.quarterOffset;
              const freq = quarterStepToFrequency(quarterStep, a4Hz);
              const isActive = active12Index === idx;
              const isPlaying = playingQuarterStep === quarterStep;

              return (
                <button
                  key={note.en}
                  type="button"
                  onClick={() => onPlayChromaticQuarterStep(quarterStep)}
                  className={`min-h-[54px] rounded-xl px-2 py-1.5 flex flex-col items-center justify-center border transition-all cursor-pointer active:scale-[0.97] ${
                    isActive && isLockedInTune
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.3)]'
                      : isActive || isPlaying
                        ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-100'
                        : note.accidental !== 'natural'
                          ? 'bg-[#15181E] border-white/[0.07] text-zinc-300 hover:bg-[#1E222B]'
                          : 'bg-[#1A1D23] border-white/[0.1] text-zinc-100 hover:bg-[#222630]'
                  }`}
                >
                  <span className="text-sm font-bold leading-tight">{note.fa}</span>
                  <span
                    dir="ltr"
                    className="font-mono text-[10px] text-zinc-400 tabular-nums mt-0.5"
                  >
                    {note.en}4 · {Math.round(freq)}Hz
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  // Exact mockup peg placement:
  // Left Top: String 4 | Left Bottom: String 3 | Right Top: String 2 | Right Bottom: String 1
  const string4 = strings.find((s) => s.stringNumber === 4)!;
  const string3 = strings.find((s) => s.stringNumber === 3)!;
  const string2 = strings.find((s) => s.stringNumber === 2)!;
  const string1 = strings.find((s) => s.stringNumber === 1)!;

  const isStringActive = (num: 4 | 3 | 2 | 1) => activeStringNumber === num;

  const stringPathColor = (num: 4 | 3 | 2 | 1) => {
    if (isStringActive(num)) return '#2EE6A8';
    if (tunedStrings.has(num)) return '#6EE7B7';
    return '#C8B9A6';
  };

  const rippleAnchorByString: Record<4 | 3 | 2 | 1, { x: number; y: number }> = {
    4: { x: 109, y: 158 },
    3: { x: 116, y: 196 },
    2: { x: 124, y: 156 },
    1: { x: 131, y: 196 },
  };

  const activeRipple =
    activeStringNumber !== null ? rippleAnchorByString[activeStringNumber] : null;

  const renderLabelBlock = (s: StringNoteDef, align: 'left' | 'right') => {
    const active = isStringActive(s.stringNumber);
    const tuned = tunedStrings.has(s.stringNumber);
    const playing = playingQuarterStep === s.quarterStep;
    const isQuarter = s.accidental === 'koron' || s.accidental === 'sori';
    const hasAcc = s.accidental !== 'natural';

    return (
      <div
        className={`flex flex-col ${
          align === 'left' ? 'items-end' : 'items-start'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectString(s)}
          aria-pressed={active}
          aria-label={`سیم ${toPersianDigits(s.stringNumber)}: ${s.persianNoteWithOctave}`}
          className={`group min-h-[50px] px-1.5 py-1 rounded-xl flex flex-col justify-center transition-all cursor-pointer active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
            align === 'left' ? 'items-end text-right' : 'items-start text-right'
          }`}
        >
          <div
            className={`flex items-center gap-1 text-xs font-medium transition-colors ${
              active ? 'text-emerald-400' : 'text-zinc-400 group-hover:text-zinc-200'
            }`}
          >
            <span>سیم {toPersianDigits(s.stringNumber)}:</span>
            {playing ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            ) : tuned ? (
              <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[2.8]" />
            ) : null}
          </div>

          <div
            className={`flex items-center gap-1 leading-snug tracking-tight transition-colors ${
              hasAcc ? 'text-base sm:text-[17px]' : 'text-lg sm:text-xl'
            } font-extrabold ${
              active
                ? 'text-emerald-400 drop-shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                : 'text-zinc-100 group-hover:text-white'
            }`}
          >
            <span className="whitespace-nowrap">{s.persianNoteWithOctave}</span>
            {isQuarter && (
              <AccidentalIcon
                accidental={s.accidental}
                className="w-4 h-4 text-[#2EE6A8] shrink-0"
              />
            )}
          </div>
        </button>

        {/* In Manual Mode (دستی), show a compact edit affordance to customize base note, octave & accidental */}
        {mode === 'manual' && (
          <button
            type="button"
            onClick={() => onEditString(s)}
            className={`mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition-colors cursor-pointer ${
              s.isCustom
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-[#1A1D23] border-white/10 text-zinc-400 hover:text-zinc-100 hover:border-white/25'
            }`}
            aria-label={`ویرایش نت سیم ${toPersianDigits(s.stringNumber)}`}
          >
            <Pencil className="w-2.5 h-2.5 shrink-0" />
            <span>تغییر نت</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <section
      aria-label="سرپنجه و گوشی‌های کمانچه"
      className="relative w-full flex items-center justify-center px-2 pt-1 pb-0 select-none"
    >
      {/* Physical LTR 3-column grid so Left Top/Bottom & Right Top/Bottom match the mockup's wooden pegs */}
      <div
        dir="ltr"
        className="w-full max-w-[408px] grid grid-cols-[100px_1fr_100px] sm:grid-cols-[108px_1fr_108px] items-end"
      >
        {/* Left Interactive Labels: Top = String 4, Bottom = String 3 */}
        <div
          dir="rtl"
          className="flex flex-col justify-end gap-5 pb-[40px] sm:pb-[46px]"
        >
          {renderLabelBlock(string4, 'left')}
          {renderLabelBlock(string3, 'left')}
        </div>

        {/* Center Carved Wooden Persian Kamancheh Pegbox SVG */}
        <div className="flex items-end justify-center">
          <svg
            viewBox="0 0 240 278"
            className="w-full max-w-[218px] h-auto block overflow-visible"
            role="img"
            aria-label="تصویر سرپنجه و گوشی‌های چوبی کمانچه"
          >
            <defs>
              <linearGradient id="woodMain" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#3B210E" />
                <stop offset="28%" stopColor="#7C4D25" />
                <stop offset="52%" stopColor="#9B6636" />
                <stop offset="78%" stopColor="#653B19" />
                <stop offset="100%" stopColor="#2B1609" />
              </linearGradient>

              <radialGradient id="crownDome" cx="42%" cy="38%" r="62%">
                <stop offset="0%" stopColor="#B87E47" />
                <stop offset="48%" stopColor="#8B5A2B" />
                <stop offset="82%" stopColor="#4F2C12" />
                <stop offset="100%" stopColor="#2B1609" />
              </radialGradient>

              <linearGradient id="pegHorizontal" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#A9713D" />
                <stop offset="35%" stopColor="#8B5A2B" />
                <stop offset="75%" stopColor="#522F14" />
                <stop offset="100%" stopColor="#2B1608" />
              </linearGradient>

              <radialGradient id="pegPaddle" cx="40%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#B47A44" />
                <stop offset="55%" stopColor="#825125" />
                <stop offset="100%" stopColor="#3B200C" />
              </radialGradient>

              <linearGradient id="hollowChamber" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#0C0704" />
                <stop offset="50%" stopColor="#1D1109" />
                <stop offset="100%" stopColor="#0B0603" />
              </linearGradient>

              <linearGradient id="boneNut" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#A5957E" />
                <stop offset="50%" stopColor="#EDE2CE" />
                <stop offset="100%" stopColor="#9C8C75" />
              </linearGradient>

              <filter id="pegEmeraldGlow" x="-45%" y="-45%" width="190%" height="190%">
                <feGaussianBlur stdDeviation="5.5" result="blur1" />
                <feGaussianBlur stdDeviation="2" result="blur2" />
                <feMerge>
                  <feMergeNode in="blur1" />
                  <feMergeNode in="blur2" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              <filter id="stringGlow" x="-100%" y="-20%" width="300%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Left Top Peg — String 4 */}
            <g
              onClick={() => onSelectString(string4)}
              className="cursor-pointer"
              filter={isStringActive(4) ? 'url(#pegEmeraldGlow)' : undefined}
            >
              <path
                d="M 96 124 L 68 124 C 65 124 64 119 61 119 C 58 119 57 123 54 123 L 49 123 L 49 135 L 54 135 C 57 135 58 139 61 139 C 64 139 65 134 68 134 L 96 134 Z"
                fill="url(#pegHorizontal)"
                stroke={isStringActive(4) ? '#34D399' : '#2E180A'}
                strokeWidth={isStringActive(4) ? '2' : '0.9'}
              />
              <path
                d="M 50 120 C 44 109 22 108 18 129 C 22 150 44 149 50 138 Z"
                fill="url(#pegPaddle)"
                stroke={isStringActive(4) ? '#34D399' : '#3C210E'}
                strokeWidth={isStringActive(4) ? '2.2' : '1'}
              />
              <circle cx="15" cy="129" r="3" fill="#E6D5BA" />
            </g>

            {/* Left Bottom Peg — String 3 */}
            <g
              onClick={() => onSelectString(string3)}
              className="cursor-pointer"
              filter={isStringActive(3) ? 'url(#pegEmeraldGlow)' : undefined}
            >
              <path
                d="M 96 196 L 68 196 C 65 196 64 191 61 191 C 58 191 57 195 54 195 L 49 195 L 49 207 L 54 207 C 57 207 58 211 61 211 C 64 211 65 206 68 206 L 96 206 Z"
                fill="url(#pegHorizontal)"
                stroke={isStringActive(3) ? '#34D399' : '#2E180A'}
                strokeWidth={isStringActive(3) ? '2' : '0.9'}
              />
              <path
                d="M 50 192 C 44 181 22 180 18 201 C 22 222 44 221 50 210 Z"
                fill="url(#pegPaddle)"
                stroke={isStringActive(3) ? '#34D399' : '#3C210E'}
                strokeWidth={isStringActive(3) ? '2.2' : '1'}
              />
              <circle cx="15" cy="201" r="3" fill="#E6D5BA" />
            </g>

            {/* Right Top Peg — String 2 */}
            <g
              onClick={() => onSelectString(string2)}
              className="cursor-pointer"
              filter={isStringActive(2) ? 'url(#pegEmeraldGlow)' : undefined}
            >
              <path
                d="M 144 103 L 172 103 C 175 103 176 98 179 98 C 182 98 183 102 186 102 L 191 102 L 191 114 L 186 114 C 183 114 182 118 179 118 C 176 118 175 113 172 113 L 144 113 Z"
                fill="url(#pegHorizontal)"
                stroke={isStringActive(2) ? '#34D399' : '#2E180A'}
                strokeWidth={isStringActive(2) ? '2' : '0.9'}
              />
              <path
                d="M 190 99 C 196 88 218 87 222 108 C 218 129 196 128 190 117 Z"
                fill="url(#pegPaddle)"
                stroke={isStringActive(2) ? '#34D399' : '#3C210E'}
                strokeWidth={isStringActive(2) ? '2.2' : '1'}
              />
              <circle cx="225" cy="108" r="3" fill="#E6D5BA" />
            </g>

            {/* Right Bottom Peg — String 1 */}
            <g
              onClick={() => onSelectString(string1)}
              className="cursor-pointer"
              filter={isStringActive(1) ? 'url(#pegEmeraldGlow)' : undefined}
            >
              <path
                d="M 144 174 L 172 174 C 175 174 176 169 179 169 C 182 169 183 173 186 173 L 191 173 L 191 185 L 186 185 C 183 185 182 189 179 189 C 176 189 175 184 172 184 L 144 184 Z"
                fill="url(#pegHorizontal)"
                stroke={isStringActive(1) ? '#34D399' : '#2E180A'}
                strokeWidth={isStringActive(1) ? '2' : '0.9'}
              />
              <path
                d="M 190 170 C 196 159 218 158 222 179 C 218 200 196 199 190 188 Z"
                fill="url(#pegPaddle)"
                stroke={isStringActive(1) ? '#34D399' : '#3C210E'}
                strokeWidth={isStringActive(1) ? '2.2' : '1'}
              />
              <circle cx="225" cy="179" r="3" fill="#E6D5BA" />
            </g>

            {/* Traditional Persian Onion-Dome Crown */}
            <path
              d="M 120 6 C 123 19 138 30 142 46 C 145 58 136 69 130 73 L 110 73 C 104 69 95 58 98 46 C 102 30 117 19 120 6 Z"
              fill="url(#crownDome)"
              stroke="#3F230F"
              strokeWidth="1"
            />
            <rect x="103" y="71" width="34" height="5" rx="2.5" fill="url(#woodMain)" stroke="#351D0C" strokeWidth="0.7" />
            <rect x="107" y="76" width="26" height="4" rx="2" fill="url(#woodMain)" stroke="#351D0C" strokeWidth="0.7" />
            <rect x="100" y="80" width="40" height="5" rx="2.5" fill="url(#woodMain)" stroke="#351D0C" strokeWidth="0.7" />

            {/* Carved Wooden Pegbox Body & Neck */}
            <path
              d="M 99 84 L 141 84 C 145 84 147 88 147 94 L 145 245 L 144 278 L 96 278 L 95 245 L 93 94 C 93 88 95 84 99 84 Z"
              fill="url(#woodMain)"
              stroke="#452711"
              strokeWidth="1.1"
            />

            {/* Recessed Pegbox Chamber */}
            <path
              d="M 105 104 C 105 93 135 93 135 104 L 135 232 C 135 236 132 238 120 238 C 108 238 105 236 105 232 Z"
              fill="url(#hollowChamber)"
              stroke="#5A3418"
              strokeWidth="1"
            />

            {/* Internal Peg Shafts */}
            <rect x="104" y="103" width="32" height="10" fill="url(#pegHorizontal)" />
            <rect x="104" y="124" width="32" height="10" fill="url(#pegHorizontal)" />
            <rect x="104" y="174" width="32" height="10" fill="url(#pegHorizontal)" />
            <rect x="104" y="196" width="32" height="10" fill="url(#pegHorizontal)" />

            {/* Wound String Coils */}
            <g stroke={stringPathColor(2)} strokeWidth="1.6" strokeLinecap="round">
              <line x1="120" y1="103" x2="120" y2="113" />
              <line x1="123" y1="103" x2="123" y2="113" />
              <line x1="126" y1="103" x2="126" y2="113" />
            </g>
            <g stroke={stringPathColor(4)} strokeWidth="1.8" strokeLinecap="round">
              <line x1="110" y1="124" x2="110" y2="134" />
              <line x1="113" y1="124" x2="113" y2="134" />
              <line x1="116" y1="124" x2="116" y2="134" />
            </g>
            <g stroke={stringPathColor(1)} strokeWidth="1.2" strokeLinecap="round">
              <line x1="125" y1="174" x2="125" y2="184" />
              <line x1="128" y1="174" x2="128" y2="184" />
              <line x1="131" y1="174" x2="131" y2="184" />
            </g>
            <g stroke={stringPathColor(3)} strokeWidth="1.5" strokeLinecap="round">
              <line x1="113" y1="196" x2="113" y2="206" />
              <line x1="116" y1="196" x2="116" y2="206" />
              <line x1="119" y1="196" x2="119" y2="206" />
            </g>

            {/* Bone Nut */}
            <rect
              x="95"
              y="243"
              width="50"
              height="6.5"
              rx="1.5"
              fill="url(#boneNut)"
              stroke="#5A4A36"
              strokeWidth="0.7"
            />

            {/* Animated Emerald Soundwave Ripples */}
            {activeRipple && (
              <g className="animate-string-wave" opacity="0.9">
                <path
                  d={`M ${activeRipple.x - 7} ${activeRipple.y - 10} Q ${activeRipple.x - 13} ${activeRipple.y} ${activeRipple.x - 7} ${activeRipple.y + 10}`}
                  fill="none"
                  stroke="#2EE6A8"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity="0.9"
                />
                <path
                  d={`M ${activeRipple.x - 12} ${activeRipple.y - 14} Q ${activeRipple.x - 20} ${activeRipple.y} ${activeRipple.x - 12} ${activeRipple.y + 14}`}
                  fill="none"
                  stroke="#2EE6A8"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  opacity="0.55"
                />
                <path
                  d={`M ${activeRipple.x + 7} ${activeRipple.y - 10} Q ${activeRipple.x + 13} ${activeRipple.y} ${activeRipple.x + 7} ${activeRipple.y + 10}`}
                  fill="none"
                  stroke="#2EE6A8"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity="0.9"
                />
                <path
                  d={`M ${activeRipple.x + 12} ${activeRipple.y - 14} Q ${activeRipple.x + 20} ${activeRipple.y} ${activeRipple.x + 12} ${activeRipple.y + 14}`}
                  fill="none"
                  stroke="#2EE6A8"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  opacity="0.55"
                />
              </g>
            )}

            {/* 4 Progressive-Thickness Strings */}
            <path
              d="M 111 131 L 106 246 L 104 278"
              fill="none"
              stroke={stringPathColor(4)}
              strokeWidth={isStringActive(4) ? '2.8' : '2.3'}
              filter={isStringActive(4) ? 'url(#stringGlow)' : undefined}
              strokeLinecap="round"
            />
            <path
              d="M 116 202 L 115 246 L 114 278"
              fill="none"
              stroke={stringPathColor(3)}
              strokeWidth={isStringActive(3) ? '2.4' : '1.85'}
              filter={isStringActive(3) ? 'url(#stringGlow)' : undefined}
              strokeLinecap="round"
            />
            <path
              d="M 124 110 L 125 246 L 126 278"
              fill="none"
              stroke={stringPathColor(2)}
              strokeWidth={isStringActive(2) ? '2.2' : '1.5'}
              filter={isStringActive(2) ? 'url(#stringGlow)' : undefined}
              strokeLinecap="round"
            />
            <path
              d="M 129 180 L 134 246 L 136 278"
              fill="none"
              stroke={stringPathColor(1)}
              strokeWidth={isStringActive(1) ? '1.9' : '1.15'}
              filter={isStringActive(1) ? 'url(#stringGlow)' : undefined}
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Right Interactive Labels: Top = String 2, Bottom = String 1 */}
        <div
          dir="rtl"
          className="flex flex-col justify-end gap-5 pb-[58px] sm:pb-[64px]"
        >
          {renderLabelBlock(string2, 'right')}
          {renderLabelBlock(string1, 'right')}
        </div>
      </div>
    </section>
  );
}
