import { Check, Mic } from 'lucide-react';
import { MicStatus, TunerReading } from '../audio/useTunerEngine';
import { ResolvedNote, toPersianDigits } from '../music/tunings';
import { AccidentalIcon } from './AccidentalIcon';

interface TunerGaugeProps {
  micStatus: MicStatus;
  reading: TunerReading;
  displayTargetNote: ResolvedNote | null;
  /** ±25 cents in Persian 24-TET mode, ±50 cents in standard 12-TET / preset modes */
  maxCents: 25 | 50;
  onRequestMic: () => void;
}

const MAJOR_TICKS_50 = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];
const MAJOR_TICKS_25 = [-25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25];

/** Map cents [-maxCents..+maxCents] to full 180° semicircular angle [-90°..+90°] */
function centsToAngle(cents: number, maxCents: number): number {
  return (Math.max(-maxCents, Math.min(maxCents, cents)) / maxCents) * 90;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = Math.abs(endAngle - startAngle) <= 180 ? '0' : '1';
  const sweepFlag = endAngle >= startAngle ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} ${sweepFlag} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function formatTickLabelFa(tick: number): string {
  if (tick === 0) return '۰';
  if (tick > 0) return `+${toPersianDigits(tick)}`;
  return `-${toPersianDigits(Math.abs(tick))}`;
}

export function TunerGauge({
  micStatus,
  reading,
  displayTargetNote,
  maxCents,
  onRequestMic,
}: TunerGaugeProps) {
  const { hasSignal, cents, detectedFreq, direction, isLockedInTune } = reading;
  const absCents = Math.abs(cents);
  const isInTuneZone = hasSignal && absCents <= 4;
  const slightlyOffLimit = maxCents === 25 ? 11 : 16;
  const isSlightlyOff = hasSignal && absCents > 4 && absCents <= slightlyOffLimit;

  const needleColor = !hasSignal
    ? '#2DD4BF'
    : isLockedInTune || isInTuneZone
      ? '#2EE6A8'
      : isSlightlyOff
        ? '#F59E0B'
        : '#EF4444';

  const glowColor = !hasSignal
    ? 'rgba(16, 185, 129, 0.14)'
    : isLockedInTune || isInTuneZone
      ? 'rgba(16, 185, 129, 0.24)'
      : isSlightlyOff
        ? 'rgba(245, 158, 11, 0.16)'
        : 'rgba(239, 68, 68, 0.16)';

  const needleAngle = hasSignal ? centsToAngle(cents, maxCents) : 0;

  // Semicircular SVG geometry (viewBox 0 0 380 215)
  const cx = 190;
  const cy = 196;
  const radius = 148;

  const fullArcPath = describeArc(cx, cy, radius, -90, 90);
  // Highlight ±4 cents in-tune crown accurately (wider in 24-TET ±25c mode)
  const inTuneHalfAngle = Math.max(12, centsToAngle(4, maxCents));
  const centerCrownArcPath = describeArc(
    cx,
    cy,
    radius,
    -inTuneHalfAngle,
    inTuneHalfAngle
  );
  const activeArcPath =
    hasSignal && Math.abs(needleAngle) > 2
      ? describeArc(
          cx,
          cy,
          radius,
          Math.min(0, needleAngle),
          Math.max(0, needleAngle)
        )
      : null;

  const dotPos = polarToCartesian(cx, cy, radius, needleAngle);

  const majorTicks = maxCents === 25 ? MAJOR_TICKS_25 : MAJOR_TICKS_50;
  const tickStep = maxCents === 25 ? 0.5 : 1;
  const majorInterval = maxCents === 25 ? 5 : 10;
  const midInterval = maxCents === 25 ? 2.5 : 5;

  const fineTicks: number[] = [];
  for (let i = -50; i <= 50; i += 1) {
    fineTicks.push(i * tickStep);
  }

  const displayedHz =
    hasSignal && detectedFreq !== null
      ? `${toPersianDigits(detectedFreq.toFixed(1))} هرتز`
      : displayTargetNote
        ? `${toPersianDigits(displayTargetNote.frequency.toFixed(1))} هرتز`
        : '---.- هرتز';

  const roundedCents = Math.round(cents);
  const centsSign = roundedCents > 0 ? '+' : roundedCents < 0 ? '-' : '';
  const centsAbsFa = toPersianDigits(Math.abs(roundedCents));

  const accidental = displayTargetNote?.accidental ?? 'natural';
  const hasAccidental = accidental !== 'natural';
  const isQuarterTone = accidental === 'sori' || accidental === 'koron';

  return (
    <section
      aria-label="نشانگر دقیق کوک"
      className="relative flex flex-col items-center pt-1 pb-2 px-2 select-none"
    >
      {/* Subtle radial ambient glow behind the gauge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 w-[310px] h-[220px] rounded-full blur-3xl transition-colors duration-300"
        style={{
          background: `radial-gradient(circle, ${glowColor} 0%, rgba(17,19,23,0) 72%)`,
        }}
      />

      {/* 180-Degree Semicircular Precision Arc */}
      <div className="relative w-full max-w-[388px]" dir="ltr">
        <svg
          viewBox="0 0 380 215"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={
            hasSignal
              ? `انحراف کوک ${centsSign}${centsAbsFa} سنت`
              : 'نشانگر کوک کمانچه'
          }
        >
          <defs>
            <filter id="emeraldGlow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="needleBeam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={needleColor} stopOpacity="1" />
              <stop offset="68%" stopColor={needleColor} stopOpacity="0.65" />
              <stop offset="100%" stopColor={needleColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Main outer subtle slate arc */}
          <path
            d={fullArcPath}
            fill="none"
            stroke="#4B5260"
            strokeOpacity="0.58"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Glowing center emerald ±4c target crown */}
          <path
            d={centerCrownArcPath}
            fill="none"
            stroke="#2EE6A8"
            strokeOpacity={isLockedInTune || isInTuneZone || !hasSignal ? '0.92' : '0.35'}
            strokeWidth="3.5"
            strokeLinecap="round"
            filter="url(#emeraldGlow)"
          />

          {/* Live colored deviation arc when pitch deviates */}
          {activeArcPath && (
            <path
              d={activeArcPath}
              fill="none"
              stroke={needleColor}
              strokeWidth="3.5"
              strokeLinecap="round"
              filter="url(#emeraldGlow)"
            />
          )}

          {/* Fine inner radial ticks */}
          {fineTicks.map((tick, idx) => {
            const angle = centsToAngle(tick, maxCents);
            const isMajor = Math.abs(tick % majorInterval) < 0.001;
            const isMid = !isMajor && Math.abs(tick % midInterval) < 0.001;
            const innerR = isMajor ? radius - 20 : isMid ? radius - 14 : radius - 10;
            const outerR = radius - 3;
            const p1 = polarToCartesian(cx, cy, outerR, angle);
            const p2 = polarToCartesian(cx, cy, innerR, angle);
            const nearCenter = Math.abs(tick) <= 4;

            return (
              <line
                key={idx}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={
                  nearCenter && (isInTuneZone || !hasSignal)
                    ? '#4ADEB8'
                    : isMajor
                      ? '#9CA3AF'
                      : '#6B7280'
                }
                strokeOpacity={isMajor ? 0.85 : isMid ? 0.55 : 0.35}
                strokeWidth={isMajor ? 1.5 : 0.9}
                strokeLinecap="round"
              />
            );
          })}

          {/* Persian numeral labels outside the arc */}
          {majorTicks.map((tick) => {
            const angle = centsToAngle(tick, maxCents);
            const isZero = tick === 0;
            const labelRadius = isZero ? radius + 16 : radius + 21;
            const pos = polarToCartesian(cx, cy, labelRadius, angle);

            return (
              <text
                key={`lbl-${tick}`}
                x={pos.x}
                y={pos.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={
                  isZero
                    ? '#4ADEB8'
                    : Math.abs(tick) <= majorInterval
                      ? '#D1D5DB'
                      : '#9CA3AF'
                }
                fontSize={isZero ? '13' : '11.5'}
                fontWeight={isZero ? '700' : '500'}
                style={{ fontFamily: 'Vazirmatn, sans-serif' }}
              >
                {formatTickLabelFa(tick)}
              </text>
            );
          })}

          {/* Luminous Tapered Needle */}
          <g
            style={{
              transformOrigin: `${cx}px ${cy}px`,
              transform: `rotate(${needleAngle.toFixed(2)}deg)`,
              transition: hasSignal
                ? 'transform 95ms cubic-bezier(0.16, 1, 0.3, 1)'
                : 'transform 360ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <polygon
              points={`${cx - 1},${cy - radius + 4} ${cx + 1},${cy - radius + 4} ${cx + 3.2},${cy - 52} ${cx - 3.2},${cy - 52}`}
              fill="url(#needleBeam)"
              filter="url(#emeraldGlow)"
              opacity={hasSignal ? 0.98 : 0.65}
            />
          </g>

          {/* Glowing indicator orb on outer arc */}
          <circle
            cx={dotPos.x}
            cy={dotPos.y}
            r="6.2"
            fill={needleColor}
            filter="url(#emeraldGlow)"
            style={{
              transition: hasSignal
                ? 'all 95ms cubic-bezier(0.16, 1, 0.3, 1)'
                : 'all 360ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />
          <circle cx={dotPos.x} cy={dotPos.y} r="2.6" fill="#ECFEFF" />
        </svg>

        {/* Central Note + Custom Sori/Koron SVG Symbol + Numeric Stack */}
        <div
          dir="rtl"
          className="-mt-[138px] relative z-10 flex flex-col items-center text-center"
        >
          {/* Large Persian Note Name + Custom Sori/Koron SVG */}
          <div className="min-h-[68px] flex items-center justify-center gap-2">
            <span
              className={`font-extrabold text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.6)] leading-[1.08] ${
                hasAccidental
                  ? 'text-[38px] sm:text-[44px]'
                  : 'text-[64px] sm:text-[72px]'
              }`}
            >
              {displayTargetNote ? displayTargetNote.persianName : '—'}
            </span>

            {hasAccidental && (
              <span
                className={`inline-flex items-center justify-center rounded-xl p-1 ${
                  isQuarterTone
                    ? 'text-[#2EE6A8] drop-shadow-[0_0_12px_rgba(46,230,168,0.45)]'
                    : 'text-zinc-200'
                }`}
              >
                <AccidentalIcon
                  accidental={accidental}
                  className={isQuarterTone ? 'w-8 h-9 sm:w-9 sm:h-10' : 'w-7 h-8'}
                />
              </span>
            )}
          </div>

          {/* English Note Sub-label */}
          <div
            dir="ltr"
            className="mt-0.5 text-base sm:text-lg font-medium text-zinc-400 tracking-wide font-mono"
          >
            {displayTargetNote ? displayTargetNote.englishName : '--'}
          </div>

          {/* Frequency Readout in Persian */}
          <div className="mt-2 text-xl sm:text-[22px] font-bold text-white tabular-nums tracking-tight">
            {displayedHz}
          </div>

          {/* Cent Offset Readout in Persian */}
          <div className="mt-0.5 text-sm font-medium text-zinc-300 inline-flex items-center gap-1 tabular-nums">
            <span dir="ltr">
              {hasSignal ? `${centsSign}${centsAbsFa}` : '۰'}
            </span>
            <span>سنت</span>
          </div>

          {/* Glowing Status Pill Badge */}
          <div className="mt-3 min-h-[38px] flex items-center justify-center">
            {micStatus !== 'listening' ? (
              <button
                type="button"
                onClick={onRequestMic}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/60 text-emerald-300 text-xs sm:text-sm font-semibold shadow-[0_0_24px_rgba(16,185,129,0.25)] hover:bg-emerald-500/25 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {micStatus === 'requesting'
                    ? 'در حال دریافت مجوز...'
                    : 'شروع میکروفون / مجوز دسترسی'}
                </span>
              </button>
            ) : hasSignal && (isLockedInTune || isInTuneZone) ? (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#133128]/90 border border-emerald-400/75 text-emerald-300 text-xs sm:text-sm font-semibold shadow-[0_0_26px_rgba(16,185,129,0.38)]"
              >
                <span>کوک دقیق است</span>
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-400 text-[#0A1411]">
                  <Check className="w-3 h-3 stroke-[3.2]" />
                </span>
              </div>
            ) : hasSignal && direction === 'flat' ? (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/60 text-amber-200 text-xs sm:text-sm font-semibold shadow-[0_0_22px_rgba(245,158,11,0.22)]"
              >
                <span>سیم را سفت‌تر کنید</span>
                <span aria-hidden="true" className="text-[11px]">
                  ◀
                </span>
              </div>
            ) : hasSignal && direction === 'sharp' ? (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-red-500/15 border border-red-400/60 text-red-200 text-xs sm:text-sm font-semibold shadow-[0_0_22px_rgba(239,68,68,0.22)]"
              >
                <span aria-hidden="true" className="text-[11px]">
                  ▶
                </span>
                <span>سیم را شل‌تر کنید</span>
              </div>
            ) : (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#1A1D23] border border-white/10 text-zinc-400 text-xs sm:text-sm font-medium"
              >
                <span>آرشه را آرام روی سیم بکشید</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
