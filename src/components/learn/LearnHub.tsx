import { useCallback, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Crosshair,
  Ear,
  Flame,
  Mic,
  Music2,
  Star,
  Trophy,
} from 'lucide-react';
import { MicStatus, TunerReading } from '../../audio/useTunerEngine';
import {
  LearnStats,
  loadLearnStats,
  recordPracticeReward,
} from '../../music/dastgahs';
import { StringNoteDef, toPersianDigits } from '../../music/tunings';
import { PersianMetronome } from '../PersianMetronome';
import { NoteHunterGame } from './NoteHunterGame';
import { BowingTunnelGame } from './BowingTunnelGame';
import { DastgahScaleRunner } from './DastgahScaleRunner';
import { EarTrainingGame } from './EarTrainingGame';

export type LearnModuleId =
  | 'dashboard'
  | 'note-hunter'
  | 'bowing-tunnel'
  | 'scale-runner'
  | 'ear-training';

interface LearnHubProps {
  strings: StringNoteDef[];
  a4Hz: number;
  micStatus: MicStatus;
  reading: TunerReading;
  onRequestMic: () => void;
}

interface ModuleCardDef {
  id: Exclude<LearnModuleId, 'dashboard'>;
  title: string;
  subtitle: string;
  accent: string;
  icon: typeof Crosshair;
}

const LEARN_MODULES: ReadonlyArray<ModuleCardDef> = [
  {
    id: 'note-hunter',
    title: 'شکار نت و دسته زنده',
    subtitle: 'ردیابی زنده انگشت روی دسته بدون پرده با راهنمای کرن و سری',
    accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30',
    icon: Crosshair,
  },
  {
    id: 'bowing-tunnel',
    title: 'تونل کنترل آرشه',
    subtitle: 'چالش کشش یکنواخت آرشه ۵ تا ۱۰ ثانیه با سنجش کوک و فشار',
    accent: 'text-teal-300 bg-teal-500/15 border-teal-500/30',
    icon: Activity,
  },
  {
    id: 'scale-runner',
    title: 'گام‌نوازی دستگاه‌های ایرانی',
    subtitle: 'اجرای شور، همایون، ماهور، سه‌گاه و چهارگاه با کارنامه کوک',
    accent: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
    icon: Music2,
  },
  {
    id: 'ear-training',
    title: 'تربیت گوش ایرانی',
    subtitle: 'تمرین پژواک با کمانچه واقعی و آزمون تشخیص بکار، کرن و سری',
    accent: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
    icon: Ear,
  },
];

export function LearnHub({
  strings,
  a4Hz,
  micStatus,
  reading,
  onRequestMic,
}: LearnHubProps) {
  const [activeModule, setActiveModule] = useState<LearnModuleId>('dashboard');
  const [stats, setStats] = useState<LearnStats>(() => loadLearnStats());

  const handleReward = useCallback(
    (reward: {
      score?: number;
      combo?: number;
      stars?: number;
      completedSession?: boolean;
    }) => {
      setStats((prev) => recordPracticeReward(prev, reward));
    },
    []
  );

  const activeCard = LEARN_MODULES.find((m) => m.id === activeModule);

  return (
    <div className="flex-1 overflow-y-auto px-4 pt-3 pb-4 flex flex-col gap-3">
      {/* Compact Collapsible Persian Metronome at top of Learn & Play */}
      <PersianMetronome />

      {activeModule === 'dashboard' ? (
        <>
          {/* Streak, Score & Stars Summary Strip */}
          <section
            aria-label="آمار پیشرفت تمرین"
            className="rounded-2xl bg-[#1A1D23] border border-white/[0.08] p-3.5"
          >
            <div className="flex items-center justify-between mb-2.5">
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  باشگاه تمرین کمانچه
                </h2>
                <p className="text-[11px] text-zinc-400">
                  پیشرفت روزانه و امتیازهای مهارت شما
                </p>
              </div>

              {micStatus !== 'listening' ? (
                <button
                  type="button"
                  onClick={onRequestMic}
                  className="min-h-[34px] px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>فعال‌سازی میکروفون</span>
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-emerald-400">
                  میکروفون فعال
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-[#111317] border border-white/[0.06] px-2.5 py-2 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-emerald-400">
                  <Trophy className="w-3.5 h-3.5" />
                  <span className="text-base font-extrabold tabular-nums">
                    {toPersianDigits(stats.totalScore)}
                  </span>
                </div>
                <div className="text-[10.5px] text-zinc-400 mt-0.5">امتیاز کل</div>
              </div>

              <div className="rounded-xl bg-[#111317] border border-white/[0.06] px-2.5 py-2 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-amber-300">
                  <Flame className="w-3.5 h-3.5" />
                  <span className="text-base font-extrabold tabular-nums">
                    {toPersianDigits(stats.streakDays)}
                  </span>
                </div>
                <div className="text-[10.5px] text-zinc-400 mt-0.5">روز متوالی</div>
              </div>

              <div className="rounded-xl bg-[#111317] border border-white/[0.06] px-2.5 py-2 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-amber-400">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                  <span className="text-base font-extrabold tabular-nums">
                    {toPersianDigits(stats.starsEarned)}
                  </span>
                </div>
                <div className="text-[10.5px] text-zinc-400 mt-0.5">ستاره‌ها</div>
              </div>
            </div>
          </section>

          {/* 4 Interactive Game & Training Module Cards */}
          <section aria-label="بازی‌ها و تمرین‌های کمانچه" className="flex flex-col gap-2.5">
            {LEARN_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setActiveModule(mod.id)}
                  className="group w-full min-h-[78px] rounded-2xl bg-[#1A1D23] hover:bg-[#20242C] border border-white/[0.08] hover:border-emerald-500/40 px-4 py-3 flex items-center gap-3.5 text-right transition-all cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <div
                    className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${mod.accent}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-white group-hover:text-emerald-300 transition-colors">
                      {mod.title}
                    </div>
                    <p className="text-[11.5px] text-zinc-400 mt-0.5 leading-snug">
                      {mod.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </section>
        </>
      ) : (
        /* Active Mini-Game View with Back Header */
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveModule('dashboard')}
              className="min-h-[38px] px-3 rounded-xl bg-[#1A1D23] hover:bg-white/[0.08] border border-white/10 text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>بازگشت</span>
            </button>

            <h2 className="text-sm font-extrabold text-white truncate">
              {activeCard?.title}
            </h2>

            {micStatus !== 'listening' ? (
              <button
                type="button"
                onClick={onRequestMic}
                className="min-h-[36px] px-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>میکروفون</span>
              </button>
            ) : (
              <span className="text-[11px] text-emerald-400 font-semibold whitespace-nowrap shrink-0">
                زنده
              </span>
            )}
          </div>

          {activeModule === 'note-hunter' && (
            <NoteHunterGame
              strings={strings}
              a4Hz={a4Hz}
              micStatus={micStatus}
              reading={reading}
              onRequestMic={onRequestMic}
              onReward={handleReward}
            />
          )}

          {activeModule === 'bowing-tunnel' && (
            <BowingTunnelGame
              strings={strings}
              a4Hz={a4Hz}
              micStatus={micStatus}
              reading={reading}
              onRequestMic={onRequestMic}
              onReward={handleReward}
            />
          )}

          {activeModule === 'scale-runner' && (
            <DastgahScaleRunner
              a4Hz={a4Hz}
              micStatus={micStatus}
              reading={reading}
              onRequestMic={onRequestMic}
              onReward={handleReward}
            />
          )}

          {activeModule === 'ear-training' && (
            <EarTrainingGame
              a4Hz={a4Hz}
              micStatus={micStatus}
              reading={reading}
              onRequestMic={onRequestMic}
              onReward={handleReward}
            />
          )}
        </div>
      )}
    </div>
  );
}
