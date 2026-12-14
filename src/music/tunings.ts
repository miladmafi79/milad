export type AccidentalType = 'natural' | 'sori' | 'koron' | 'sharp' | 'flat';

export type ChromaticScaleMode = '24tet' | '12tet';

export type BaseNoteKey = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

export interface BaseNoteMeta {
  key: BaseNoteKey;
  persian: string;
  /** Quarter-tone steps above C in 24-TET (0..22) */
  quarterOffset: number;
}

export const BASE_NOTES: ReadonlyArray<BaseNoteMeta> = [
  { key: 'C', persian: 'دو', quarterOffset: 0 },
  { key: 'D', persian: 'ر', quarterOffset: 4 },
  { key: 'E', persian: 'می', quarterOffset: 8 },
  { key: 'F', persian: 'فا', quarterOffset: 10 },
  { key: 'G', persian: 'سل', quarterOffset: 14 },
  { key: 'A', persian: 'لا', quarterOffset: 18 },
  { key: 'B', persian: 'سی', quarterOffset: 22 },
];

export const ACCIDENTAL_META: Record<
  AccidentalType,
  {
    persianLabel: string;
    persianSuffix: string;
    englishSuffix: string;
    quarterDelta: number;
    centsDelta: number;
  }
> = {
  natural: {
    persianLabel: 'بکار',
    persianSuffix: '',
    englishSuffix: '',
    quarterDelta: 0,
    centsDelta: 0,
  },
  sori: {
    persianLabel: 'سری',
    persianSuffix: ' سری',
    englishSuffix: '⁺',
    quarterDelta: 1,
    centsDelta: 50,
  },
  koron: {
    persianLabel: 'کرن',
    persianSuffix: ' کرن',
    englishSuffix: 'ᵖ',
    quarterDelta: -1,
    centsDelta: -50,
  },
  sharp: {
    persianLabel: 'دیز',
    persianSuffix: ' دیز',
    englishSuffix: '#',
    quarterDelta: 2,
    centsDelta: 100,
  },
  flat: {
    persianLabel: 'بمل',
    persianSuffix: ' بمل',
    englishSuffix: '♭',
    quarterDelta: -2,
    centsDelta: -100,
  },
};

export interface StringNoteDef {
  /** String number: 4 (lowest) down to 1 (highest) */
  stringNumber: 4 | 3 | 2 | 1;
  /** Base note letter (C..B) for manual custom editing */
  baseNote: BaseNoteKey;
  /** Musical octave (3..5) */
  octave: number;
  /** Accidental type (natural, sori, koron, sharp, flat) */
  accidental: AccidentalType;
  /**
   * Absolute 24-TET quarter-tone step above C-1 (MIDI 0 = 0, A4 = MIDI 69 = 138).
   * Supports exact ±50c quarter-tones cleanly as integers.
   */
  quarterStep: number;
  /** Full Persian note name including accidental (e.g., "لا", "می کرن", "فا سری") */
  persianName: string;
  /** Base Persian note without accidental (e.g., "می") */
  persianBase: string;
  /** Persian octave digit (e.g., "۳", "۴", "۵") */
  persianOctave: string;
  /** English note designation (e.g., "A3", "E4 Koron", "F4 Sori") */
  englishName: string;
  /** Compact English short code (e.g., "A3", "E4p") */
  englishShort: string;
  /** Display label for pegs (e.g., "لا ۳", "می کرن ۴") */
  persianNoteWithOctave: string;
  /** Bilingual label */
  label: string;
  /** Peg side on the Kamancheh pegbox */
  pegSide: 'left' | 'right';
  /** Vertical tier on the pegbox ('upper' | 'lower') */
  pegTier: 'upper' | 'lower';
  /** True when user customized this string in Manual mode */
  isCustom?: boolean;
}

export interface TuningPreset {
  id: string;
  name: string;
  subtitle: string;
  isDefault?: boolean;
  isChromatic: boolean;
  hasQuarterTones?: boolean;
  /** Ordered from String 4 [lowest] to String 1 [highest] */
  strings: StringNoteDef[];
}

export interface ResolvedNote {
  /** Absolute 24-TET quarter-tone index (A4 = 138) */
  quarterStep: number;
  persianName: string;
  persianBase: string;
  persianOctave: string;
  englishName: string;
  accidental: AccidentalType;
  label: string;
  frequency: number;
  stringNumber?: 4 | 3 | 2 | 1;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

/** A4 (MIDI 69) in absolute 24-TET quarter-steps above C-1 */
export const A4_QUARTER_STEP = 138;

/** Convert Western digits (0-9) to Persian numerals (۰-۹) */
export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

/** 12-TET Chromatic mapping */
export const CHROMATIC_NOTES_12TET: ReadonlyArray<{
  fa: string;
  faBase: string;
  en: string;
  accidental: AccidentalType;
  quarterOffset: number;
}> = [
  { fa: 'دو', faBase: 'دو', en: 'C', accidental: 'natural', quarterOffset: 0 },
  { fa: 'دو دیز', faBase: 'دو', en: 'C#', accidental: 'sharp', quarterOffset: 2 },
  { fa: 'ر', faBase: 'ر', en: 'D', accidental: 'natural', quarterOffset: 4 },
  { fa: 'ر دیز', faBase: 'ر', en: 'D#', accidental: 'sharp', quarterOffset: 6 },
  { fa: 'می', faBase: 'می', en: 'E', accidental: 'natural', quarterOffset: 8 },
  { fa: 'فا', faBase: 'فا', en: 'F', accidental: 'natural', quarterOffset: 10 },
  { fa: 'فا دیز', faBase: 'فا', en: 'F#', accidental: 'sharp', quarterOffset: 12 },
  { fa: 'سل', faBase: 'سل', en: 'G', accidental: 'natural', quarterOffset: 14 },
  { fa: 'سل دیز', faBase: 'سل', en: 'G#', accidental: 'sharp', quarterOffset: 16 },
  { fa: 'لا', faBase: 'لا', en: 'A', accidental: 'natural', quarterOffset: 18 },
  { fa: 'لا دیز', faBase: 'لا', en: 'A#', accidental: 'sharp', quarterOffset: 20 },
  { fa: 'سی', faBase: 'سی', en: 'B', accidental: 'natural', quarterOffset: 22 },
];

/** Exact 24-TET Persian Quarter-Tone mapping (starting from C = 0 to B Sori = 23) */
export const PERSIAN_NOTES_24TET: ReadonlyArray<{
  step: number;
  fa: string;
  faBase: string;
  enBase: string;
  accidental: AccidentalType;
}> = [
  { step: 0, fa: 'دو', faBase: 'دو', enBase: 'C', accidental: 'natural' },
  { step: 1, fa: 'دو سری', faBase: 'دو', enBase: 'C', accidental: 'sori' },
  { step: 2, fa: 'دو دیز', faBase: 'دو', enBase: 'C', accidental: 'sharp' },
  { step: 3, fa: 'ر کرن', faBase: 'ر', enBase: 'D', accidental: 'koron' },
  { step: 4, fa: 'ر', faBase: 'ر', enBase: 'D', accidental: 'natural' },
  { step: 5, fa: 'ر سری', faBase: 'ر', enBase: 'D', accidental: 'sori' },
  { step: 6, fa: 'می بمل', faBase: 'می', enBase: 'E', accidental: 'flat' },
  { step: 7, fa: 'می کرن', faBase: 'می', enBase: 'E', accidental: 'koron' },
  { step: 8, fa: 'می', faBase: 'می', enBase: 'E', accidental: 'natural' },
  { step: 9, fa: 'فا کرن', faBase: 'فا', enBase: 'F', accidental: 'koron' },
  { step: 10, fa: 'فا', faBase: 'فا', enBase: 'F', accidental: 'natural' },
  { step: 11, fa: 'فا سری', faBase: 'فا', enBase: 'F', accidental: 'sori' },
  { step: 12, fa: 'فا دیز', faBase: 'فا', enBase: 'F', accidental: 'sharp' },
  { step: 13, fa: 'سل کرن', faBase: 'سل', enBase: 'G', accidental: 'koron' },
  { step: 14, fa: 'سل', faBase: 'سل', enBase: 'G', accidental: 'natural' },
  { step: 15, fa: 'سل سری', faBase: 'سل', enBase: 'G', accidental: 'sori' },
  { step: 16, fa: 'لا بمل', faBase: 'لا', enBase: 'A', accidental: 'flat' },
  { step: 17, fa: 'لا کرن', faBase: 'لا', enBase: 'A', accidental: 'koron' },
  { step: 18, fa: 'لا', faBase: 'لا', enBase: 'A', accidental: 'natural' },
  { step: 19, fa: 'لا سری', faBase: 'لا', enBase: 'A', accidental: 'sori' },
  { step: 20, fa: 'سی بمل', faBase: 'سی', enBase: 'B', accidental: 'flat' },
  { step: 21, fa: 'سی کرن', faBase: 'سی', enBase: 'B', accidental: 'koron' },
  { step: 22, fa: 'سی', faBase: 'سی', enBase: 'B', accidental: 'natural' },
  { step: 23, fa: 'سی سری', faBase: 'سی', enBase: 'B', accidental: 'sori' },
];

const PEG_POSITION_BY_STRING: Record<
  4 | 3 | 2 | 1,
  { pegSide: 'left' | 'right'; pegTier: 'upper' | 'lower' }
> = {
  4: { pegSide: 'left', pegTier: 'upper' },
  3: { pegSide: 'left', pegTier: 'lower' },
  2: { pegSide: 'right', pegTier: 'upper' },
  1: { pegSide: 'right', pegTier: 'lower' },
};

/** Helper to construct a complete StringNoteDef from base note, octave, and accidental */
export function buildStringNoteDef(
  stringNumber: 4 | 3 | 2 | 1,
  baseNote: BaseNoteKey,
  octave: number,
  accidental: AccidentalType = 'natural',
  isCustom: boolean = false
): StringNoteDef {
  const baseMeta = BASE_NOTES.find((b) => b.key === baseNote) ?? BASE_NOTES[0];
  const accMeta = ACCIDENTAL_META[accidental];
  const quarterStep = (octave + 1) * 24 + baseMeta.quarterOffset + accMeta.quarterDelta;
  const persianName = `${baseMeta.persian}${accMeta.persianSuffix}`;
  const persianOctave = toPersianDigits(octave);

  let englishName = `${baseNote}${octave}`;
  if (accidental === 'koron') englishName = `${baseNote}${octave} Koron`;
  else if (accidental === 'sori') englishName = `${baseNote}${octave} Sori`;
  else if (accidental === 'sharp') englishName = `${baseNote}#${octave}`;
  else if (accidental === 'flat') englishName = `${baseNote}♭${octave}`;

  const englishShort = `${baseNote}${accMeta.englishSuffix}${octave}`;
  const { pegSide, pegTier } = PEG_POSITION_BY_STRING[stringNumber];

  return {
    stringNumber,
    baseNote,
    octave,
    accidental,
    quarterStep,
    persianName,
    persianBase: baseMeta.persian,
    persianOctave,
    englishName,
    englishShort,
    persianNoteWithOctave: `${persianName} ${persianOctave}`,
    label: `${persianName} (${englishName})`,
    pegSide,
    pegTier,
    isCustom,
  };
}

export const TUNING_PRESETS: TuningPreset[] = [
  {
    id: 'rast-la-mi',
    name: 'کوک راست: لا - می - لا - می',
    subtitle: 'A3 · E4 · A4 · E5',
    isDefault: true,
    isChromatic: false,
    strings: [
      buildStringNoteDef(4, 'A', 3, 'natural'),
      buildStringNoteDef(3, 'E', 4, 'natural'),
      buildStringNoteDef(2, 'A', 4, 'natural'),
      buildStringNoteDef(1, 'E', 5, 'natural'),
    ],
  },
  {
    id: 'rast-sol-re',
    name: 'کوک راست: سل - ر - سل - ر',
    subtitle: 'G3 · D4 · G4 · D5',
    isChromatic: false,
    strings: [
      buildStringNoteDef(4, 'G', 3, 'natural'),
      buildStringNoteDef(3, 'D', 4, 'natural'),
      buildStringNoteDef(2, 'G', 4, 'natural'),
      buildStringNoteDef(1, 'D', 5, 'natural'),
    ],
  },
  {
    id: 'chap-shur-la-re',
    name: 'کوک چپ / شور: لا - ر - لا - ر',
    subtitle: 'A3 · D4 · A4 · D5',
    isChromatic: false,
    strings: [
      buildStringNoteDef(4, 'A', 3, 'natural'),
      buildStringNoteDef(3, 'D', 4, 'natural'),
      buildStringNoteDef(2, 'A', 4, 'natural'),
      buildStringNoteDef(1, 'D', 5, 'natural'),
    ],
  },
  {
    id: 'chap-shur-sol-do',
    name: 'کوک چپ / شور: سل - دو - سل - ر',
    subtitle: 'G3 · C4 · G4 · D5',
    isChromatic: false,
    strings: [
      buildStringNoteDef(4, 'G', 3, 'natural'),
      buildStringNoteDef(3, 'C', 4, 'natural'),
      buildStringNoteDef(2, 'G', 4, 'natural'),
      buildStringNoteDef(1, 'D', 5, 'natural'),
    ],
  },
  {
    id: 'segah-mokhalef-la-mi-koron',
    name: 'کوک سه‌گاه / مخالف (لا - می کرن)',
    subtitle: 'A3 · E4p · A4 · E5p',
    isChromatic: false,
    hasQuarterTones: true,
    strings: [
      buildStringNoteDef(4, 'A', 3, 'natural'),
      buildStringNoteDef(3, 'E', 4, 'koron'),
      buildStringNoteDef(2, 'A', 4, 'natural'),
      buildStringNoteDef(1, 'E', 5, 'koron'),
    ],
  },
  {
    id: 'nava-shur-sol-re-sol-do',
    name: 'کوک نوا / شور (سل - ر - سل - دو)',
    subtitle: 'G3 · D4 · G4 · C5',
    isChromatic: false,
    strings: [
      buildStringNoteDef(4, 'G', 3, 'natural'),
      buildStringNoteDef(3, 'D', 4, 'natural'),
      buildStringNoteDef(2, 'G', 4, 'natural'),
      buildStringNoteDef(1, 'C', 5, 'natural'),
    ],
  },
  {
    id: 'chromatic',
    name: 'کروماتیک (آزاد)',
    subtitle: '۲۴ گام ایرانی / ۱۲ گام استاندارد',
    isChromatic: true,
    hasQuarterTones: true,
    strings: [],
  },
];

export const DEFAULT_A4_HZ = 440;
export const MIN_A4_HZ = 432;
export const MAX_A4_HZ = 445;

/** Compute exact frequency in Hz for any 24-TET quarter-tone index (A4 = 138) */
export function quarterStepToFrequency(
  quarterStep: number,
  a4Hz: number = DEFAULT_A4_HZ
): number {
  const quarterStepsFromA4 = quarterStep - A4_QUARTER_STEP;
  return a4Hz * Math.pow(2, quarterStepsFromA4 / 24);
}

/** Resolve a StringNoteDef into a live target ResolvedNote at calibrated A4 */
export function stringDefToResolvedNote(
  s: StringNoteDef,
  a4Hz: number = DEFAULT_A4_HZ
): ResolvedNote {
  return {
    quarterStep: s.quarterStep,
    persianName: s.persianName,
    persianBase: s.persianBase,
    persianOctave: s.persianOctave,
    englishName: s.englishName,
    accidental: s.accidental,
    label: s.label,
    frequency: quarterStepToFrequency(s.quarterStep, a4Hz),
    stringNumber: s.stringNumber,
  };
}

/** Convert an absolute 24-TET quarterStep to Persian 24-TET ResolvedNote */
export function quarterStepToResolvedNote24TET(
  quarterStep: number,
  a4Hz: number = DEFAULT_A4_HZ
): ResolvedNote {
  const rounded = Math.round(quarterStep);
  const stepIndex = ((rounded % 24) + 24) % 24;
  const octave = Math.floor(rounded / 24) - 1;
  const info = PERSIAN_NOTES_24TET[stepIndex];

  let englishName = `${info.enBase}${octave}`;
  if (info.accidental === 'koron') englishName = `${info.enBase}${octave} Koron`;
  else if (info.accidental === 'sori') englishName = `${info.enBase}${octave} Sori`;
  else if (info.accidental === 'sharp') englishName = `${info.enBase}#${octave}`;
  else if (info.accidental === 'flat') englishName = `${info.enBase}♭${octave}`;

  return {
    quarterStep: rounded,
    persianName: info.fa,
    persianBase: info.faBase,
    persianOctave: toPersianDigits(octave),
    englishName,
    accidental: info.accidental,
    label: `${info.fa} (${englishName})`,
    frequency: quarterStepToFrequency(rounded, a4Hz),
  };
}

/** Convert an absolute 12-TET semitone MIDI note to ResolvedNote */
export function midiToResolvedNote12TET(
  midi: number,
  a4Hz: number = DEFAULT_A4_HZ
): ResolvedNote {
  const roundedMidi = Math.round(midi);
  const noteIndex = ((roundedMidi % 12) + 12) % 12;
  const octave = Math.floor(roundedMidi / 12) - 1;
  const info = CHROMATIC_NOTES_12TET[noteIndex];
  const englishName = `${info.en}${octave}`;
  const quarterStep = roundedMidi * 2;

  return {
    quarterStep,
    persianName: info.fa,
    persianBase: info.faBase,
    persianOctave: toPersianDigits(octave),
    englishName,
    accidental: info.accidental,
    label: `${info.fa} (${englishName})`,
    frequency: quarterStepToFrequency(quarterStep, a4Hz),
  };
}

/** Calculate cent deviation: 1200 * Math.log2(detectedFreq / targetFreq) */
export function calculateRawCents(detectedFreq: number, targetFreq: number): number {
  if (detectedFreq <= 0 || targetFreq <= 0) return 0;
  return 1200 * Math.log2(detectedFreq / targetFreq);
}

/** Clamp cents strictly between -maxRange and +maxRange (±50 for 12-TET, ±25 for 24-TET) */
export function clampCents(cents: number, maxRange: number = 50): number {
  return Math.max(-maxRange, Math.min(maxRange, cents));
}

/**
 * Find the closest quarter-tone in Persian 24-TET mode:
 * quarterSteps = Math.round(24 * Math.log2(detectedFreq / a4Hz))
 * targetFreq = a4Hz * Math.pow(2, quarterSteps / 24)
 */
export function findClosestChromaticNote24TET(
  detectedFreq: number,
  a4Hz: number
): ResolvedNote {
  const quarterStepsFromA4 = Math.round(24 * Math.log2(detectedFreq / a4Hz));
  const absoluteQuarterStep = A4_QUARTER_STEP + quarterStepsFromA4;
  return quarterStepToResolvedNote24TET(absoluteQuarterStep, a4Hz);
}

/** Find the closest semitone in standard 12-TET Chromatic mode */
export function findClosestChromaticNote12TET(
  detectedFreq: number,
  a4Hz: number
): ResolvedNote {
  const exactMidi = 69 + 12 * Math.log2(detectedFreq / a4Hz);
  return midiToResolvedNote12TET(Math.round(exactMidi), a4Hz);
}

/** Find the closest Kamancheh string from the active 4-string set (supports Koron/Sori/custom pegs) */
export function findClosestString(
  detectedFreq: number,
  strings: StringNoteDef[],
  a4Hz: number,
  previousStringNumber: 4 | 3 | 2 | 1 | null = null
): ResolvedNote {
  let bestString = strings[0];
  let bestAbsCents = Infinity;

  for (const s of strings) {
    const targetFreq = quarterStepToFrequency(s.quarterStep, a4Hz);
    const absCents = Math.abs(calculateRawCents(detectedFreq, targetFreq));
    const effectiveDistance =
      previousStringNumber === s.stringNumber ? absCents - 20 : absCents;

    if (effectiveDistance < bestAbsCents) {
      bestAbsCents = effectiveDistance;
      bestString = s;
    }
  }

  return stringDefToResolvedNote(bestString, a4Hz);
}
