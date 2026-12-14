import { MicStatus } from '../audio/useTunerEngine';

interface LiveWaveformProps {
  bars: number[];
  micStatus: MicStatus;
  hasSignal: boolean;
  onClickMicArea: () => void;
}

// Gentle artistic resting silhouette matching the mockup's symmetric turquoise equalizer look
const IDLE_SILHOUETTE: number[] = [
  0.04, 0.05, 0.08, 0.14, 0.08, 0.24, 0.11, 0.19, 0.07, 0.15, 0.09, 0.34,
  0.14, 0.22, 0.08, 0.16, 0.42, 0.62, 0.36, 0.24, 0.34, 0.28, 0.44, 0.21,
  0.32, 0.11, 0.06, 0.05, 0.05, 0.05, 0.08, 0.19, 0.38, 0.56, 0.32, 0.22,
  0.17, 0.1, 0.06, 0.05, 0.06, 0.06, 0.07, 0.24, 0.44, 0.31, 0.19, 0.12,
  0.22, 0.09, 0.17, 0.12, 0.08, 0.06, 0.05, 0.04,
];

export function LiveWaveform({
  bars,
  micStatus,
  hasSignal,
  onClickMicArea,
}: LiveWaveformProps) {
  const isListening = micStatus === 'listening';

  // When listening, blend a tiny baseline floor with real-time mic amplitude bars
  const displayBars = bars.map((liveVal, idx) => {
    if (!isListening) {
      return IDLE_SILHOUETTE[idx % IDLE_SILHOUETTE.length] * 0.52;
    }
    const floor = IDLE_SILHOUETTE[idx % IDLE_SILHOUETTE.length] * 0.14;
    return Math.min(1, Math.max(floor, liveVal));
  });

  const width = 420;
  const height = 56;
  const centerY = height / 2;
  const count = displayBars.length;
  const spacing = width / count;

  return (
    <button
      type="button"
      onClick={onClickMicArea}
      aria-label={
        isListening
          ? 'میکروفون فعال است — برای توقف ضربه بزنید'
          : 'برای فعال‌سازی میکروفون ضربه بزنید'
      }
      className="w-full border-y border-white/[0.08] bg-[#111317] hover:bg-white/[0.015] transition-colors px-3 py-2.5 flex flex-col items-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
    >
      <div className="w-full max-w-[420px]" dir="ltr">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[52px] overflow-visible"
          role="img"
          aria-label="نمودار زنده صدای میکروفون"
        >
          <defs>
            <filter id="waveTurquoiseGlow" x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="2.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="waveBarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5EEAD4" />
              <stop offset="50%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#2DD4BF" />
            </linearGradient>
          </defs>

          {/* Subtle center connector line */}
          <line
            x1="4"
            y1={centerY}
            x2={width - 4}
            y2={centerY}
            stroke="#2DD4BF"
            strokeOpacity={isListening ? '0.28' : '0.16'}
            strokeWidth="1.2"
            strokeDasharray="2 5"
          />

          {/* Symmetric vertical rounded turquoise waveform bars */}
          {displayBars.map((amp, i) => {
            const x = i * spacing + spacing / 2;
            const halfBar = Math.max(1.4, amp * (height * 0.46));
            const opacity = isListening
              ? Math.min(1, 0.32 + amp * 0.78)
              : Math.min(0.6, 0.2 + amp * 0.55);
            const shouldGlow = isListening && amp > 0.32;

            return (
              <line
                key={i}
                x1={x}
                y1={centerY - halfBar}
                x2={x}
                y2={centerY + halfBar}
                stroke="url(#waveBarGrad)"
                strokeWidth="2.4"
                strokeLinecap="round"
                opacity={opacity}
                filter={shouldGlow ? 'url(#waveTurquoiseGlow)' : undefined}
              />
            );
          })}
        </svg>
      </div>

      {/* Centered Status Caption matching mockup */}
      <div className="mt-1 flex items-center justify-center gap-1.5 text-xs font-medium text-zinc-400">
        {isListening ? (
          <>
            <span className={hasSignal ? 'text-emerald-300' : 'text-zinc-300'}>
              میکروفون فعال
            </span>
            <span aria-hidden="true" className="text-emerald-400">
              •
            </span>
            <span>صدای زنده</span>
          </>
        ) : micStatus === 'requesting' ? (
          <span className="text-emerald-300">در حال اتصال به میکروفون...</span>
        ) : (
          <>
            <span className="text-zinc-300">میکروفون آماده</span>
            <span aria-hidden="true" className="text-zinc-600">
              •
            </span>
            <span className="text-emerald-400">برای شروع لمس کنید</span>
          </>
        )}
      </div>
    </button>
  );
}
