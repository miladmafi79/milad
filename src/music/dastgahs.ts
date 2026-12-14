import {
  ResolvedNote,
  quarterStepToResolvedNote24TET,
} from './tunings';

export type DastgahId = 'shoor' | 'homayoun' | 'mahour' | 'segah' | 'chahargah';

export interface DastgahScale {
  id: DastgahId;
  name: string;
  subtitle: string;
  description: string;
  /** Ascending 8-note scale in absolute 24-TET quarter-steps (C4 = 120, D4 = 124, A4 = 138) */
  quarterSteps: number[];
}

/**
 * Core Persian Dastgah scales mapped in authentic 24-TET quarter-steps,
 * positioned comfortably within first-position Kamancheh range.
 */
export const PERSIAN_DASTGAHS: ReadonlyArray<DastgahScale> = [
  {
    id: 'shoor',
    name: 'شور',
    subtitle: 'ر · می کرن · فا · سل · لا · سی بمل · دو · ر',
    description: 'مادر دستگاه‌های موسیقی ایرانی با فاصله ربع‌پرده می کرن',
    // D4(124), E4p(127), F4(130), G4(134), A4(138), Bb4(140), C5(144), D5(148)
    quarterSteps: [124, 127, 130, 134, 138, 140, 144, 148],
  },
  {
    id: 'homayoun',
    name: 'همایون',
    subtitle: 'ر · می کرن · فا دیز · سل · لا · سی بمل · دو · ر',
    description: 'دارای فاصله شاخص می کرن تا فا دیز (پنج ربع‌پرده)',
    // D4(124), E4p(127), F#4(132), G4(134), A4(138), Bb4(140), C5(144), D5(148)
    quarterSteps: [124, 127, 132, 134, 138, 140, 144, 148],
  },
  {
    id: 'mahour',
    name: 'ماهور',
    subtitle: 'دو · ر · می · فا · سل · لا · سی · دو',
    description: 'دستگاهی باشکوه با فواصل کامل و روشن',
    // C4(120), D4(124), E4(128), F4(130), G4(134), A4(138), B4(142), C5(144)
    quarterSteps: [120, 124, 128, 130, 134, 138, 142, 144],
  },
  {
    id: 'segah',
    name: 'سه‌گاه',
    subtitle: 'می کرن · فا · سل · لا کرن · سی بمل · دو · ر · می کرن',
    description: 'با نت شاهد می کرن و ایستایی خاص لا کرن',
    // E4p(127), F4(130), G4(134), A4p(137), Bb4(140), C5(144), D5(148), E5p(151)
    quarterSteps: [127, 130, 134, 137, 140, 144, 148, 151],
  },
  {
    id: 'chahargah',
    name: 'چهارگاه',
    subtitle: 'دو · ر کرن · می · فا · سل · لا کرن · سی · دو',
    description: 'حماسی و پرانرژی با دو دانگ متقارن ر کرن و لا کرن',
    // C4(120), D4p(123), E4(128), F4(130), G4(134), A4p(137), B4(142), C5(144)
    quarterSteps: [120, 123, 128, 130, 134, 137, 142, 144],
  },
];

export type ScaleDirection = 'both' | 'ascending' | 'descending';

export function buildDastgahSequence(
  dastgah: DastgahScale,
  direction: ScaleDirection,
  a4Hz: number
): ResolvedNote[] {
  let steps: number[];
  if (direction === 'ascending') {
    steps = [...dastgah.quarterSteps];
  } else if (direction === 'descending') {
    steps = [...dastgah.quarterSteps].reverse();
  } else {
    // Ascending then descending without repeating the top peak note
    steps = [
      ...dastgah.quarterSteps,
      ...dastgah.quarterSteps.slice(0, -1).reverse(),
    ];
  }

  return steps.map((qs) => quarterStepToResolvedNote24TET(qs, a4Hz));
}

/* ==================== PERSISTENT LEARN & PLAY STATS ==================== */

export interface LearnStats {
  totalScore: number;
  streakDays: number;
  lastPracticeDate: string | null;
  bestCombo: number;
  starsEarned: number;
  sessionsCompleted: number;
}

const STATS_STORAGE_KEY = 'kamancheh_learn_stats_v1';

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function loadLearnStats(): LearnStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LearnStats>;
      return {
        totalScore: Number(parsed.totalScore) || 0,
        streakDays: Number(parsed.streakDays) || 0,
        lastPracticeDate: parsed.lastPracticeDate ?? null,
        bestCombo: Number(parsed.bestCombo) || 0,
        starsEarned: Number(parsed.starsEarned) || 0,
        sessionsCompleted: Number(parsed.sessionsCompleted) || 0,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    totalScore: 0,
    streakDays: 0,
    lastPracticeDate: null,
    bestCombo: 0,
    starsEarned: 0,
    sessionsCompleted: 0,
  };
}

export function saveLearnStats(stats: LearnStats): void {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}

export function recordPracticeReward(
  prev: LearnStats,
  reward: { score?: number; combo?: number; stars?: number; completedSession?: boolean }
): LearnStats {
  const today = getTodayIso();
  const yesterday = getYesterdayIso();

  let nextStreak = prev.streakDays;
  if (prev.lastPracticeDate !== today) {
    nextStreak = prev.lastPracticeDate === yesterday ? prev.streakDays + 1 : 1;
  }

  const next: LearnStats = {
    totalScore: prev.totalScore + (reward.score ?? 0),
    streakDays: nextStreak,
    lastPracticeDate: today,
    bestCombo: Math.max(prev.bestCombo, reward.combo ?? 0),
    starsEarned: prev.starsEarned + (reward.stars ?? 0),
    sessionsCompleted: prev.sessionsCompleted + (reward.completedSession ? 1 : 0),
  };

  saveLearnStats(next);
  return next;
}
