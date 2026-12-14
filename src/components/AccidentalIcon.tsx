import { AccidentalType } from '../music/tunings';

interface AccidentalIconProps {
  accidental: AccidentalType;
  className?: string;
}

/**
 * Crisp custom inline SVG symbols for Persian quarter-tone accidentals (Vaziri notation)
 * plus matching sharp/flat glyphs so no broken Unicode musical fonts are ever needed.
 *
 * - Koron (کرن, -50c): Vertical stem on the left with a stylized triangular flag pointing right.
 * - Sori (سری, +50c): Right-pointing angle '>' crossed by two vertical bars.
 */
export function AccidentalIcon({
  accidental,
  className = 'w-5 h-5',
}: AccidentalIconProps) {
  if (accidental === 'natural') return null;

  if (accidental === 'koron') {
    return (
      <svg
        viewBox="0 0 24 28"
        fill="none"
        className={className}
        role="img"
        aria-label="نماد کرن"
      >
        {/* Left vertical stem */}
        <line
          x1="7"
          y1="3.5"
          x2="7"
          y2="24.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Persian Koron triangular flag attached cleanly to the left stem */}
        <path
          d="M 7.5 11.5 L 18.5 16.5 L 7.5 21.5 Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (accidental === 'sori') {
    return (
      <svg
        viewBox="0 0 26 28"
        fill="none"
        className={className}
        role="img"
        aria-label="نماد سری"
      >
        {/* Two parallel vertical bars crossing the '>' chevron */}
        <line
          x1="9.5"
          y1="4"
          x2="9.5"
          y2="24"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <line
          x1="15.5"
          y1="4"
          x2="15.5"
          y2="24"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        {/* Stylized '>' angle of Persian Sori */}
        <path
          d="M 4.5 9.5 L 21.5 14 L 4.5 18.5"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (accidental === 'sharp') {
    return (
      <svg
        viewBox="0 0 24 28"
        fill="none"
        className={className}
        role="img"
        aria-label="نماد دیز"
      >
        <line x1="9" y1="4.5" x2="8" y2="23.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        <line x1="16" y1="4" x2="15" y2="23" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        <line x1="4.5" y1="11.5" x2="20" y2="9.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="4" y1="18.5" x2="19.5" y2="16.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  // Flat (بمل)
  return (
    <svg
      viewBox="0 0 24 28"
      fill="none"
      className={className}
      role="img"
      aria-label="نماد بمل"
    >
      <path
        d="M 7.5 3.5 L 7.5 23.5 C 12.5 21.5 17.5 18.2 17.5 14.5 C 17.5 11.8 14.8 10.6 11.8 11.6 C 9.8 12.2 8.4 13.5 7.5 14.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
