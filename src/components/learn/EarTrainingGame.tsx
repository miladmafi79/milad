import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Flame, Mic, Play, RotateCcw, Volume2 } from 'lucide-react';
import { MicStatus, TunerReading } from '../../audio/useTunerEngine';
import { tunerSynth } from '../../audio/synth';
import { DastgahId, PERSIAN_DASTGAHS } from '../../music/dastgahs';
import {
  AccidentalType,
  ResolvedNote,
  calculateRawCents,
  quarterStepToFrequency,
  quarterStepToResolvedNote24TET,
  toPersianDigits,
} from '../../music/tunings';
import { AccidentalIcon } from '../AccidentalIcon';

interface EarTrainingGameProps {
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

type EarMode = 'echo' | 'quiz';
type QuizAnswer = 'natural' | 'koron' | 'sori';

interface QuizQuestion {
  anchorNote: ResolvedNote;
  secondNote: ResolvedNote;
  correctAnswer: QuizAnswer;
  centsInterval: number;
}

const ECHO_TOLERANCE_CENTS = 16;
const ECHO_HOLD_MS = 240;

function generateEchoPhrase(
  dastgahId: DastgahId,
  length: number,
  a4Hz: number
): ResolvedNote[] {
  const scale =
    PERSIAN_DASTGAHS.find((d) => d.id === dastgahId) ?? PERSIAN_DASTGAHS[0];
  // Use lower 6 notes of the Dastgah so phrases sound melodic and sit comfortably in 1st position
  const steps = scale.quarterSteps.slice(0, 6);
  const chosen: number[] = [];
  let idx = Math.floor(Math.random() * 3); // Start near Shahed/Ist
  chosen.push(steps[idx]);

  for (let i = 1; i < length; i++) {
    const moveOptions = [-2, -1, 1, 2].filter(
      (d) => idx + d >= 0 && idx + d < steps.length
    );
    const delta = moveOptions[Math.floor(Math.random() * moveOptions.length)] ?? 1;
    idx += delta;
    chosen.push(steps[idx]);
  }

  return chosen.map((qs) => quarterStepToResolvedNote24TET(qs, a4Hz));
}

function generateQuarterToneQuestion(a4Hz: number): QuizQuestion {
  // Choose a natural anchor (D4=124, E4=128, F4=130, G4=134, A4=138)
  // Second note is a whole-step (+4 quarter-steps = natural), minus 50c (+3 = koron), or plus 50c (+5 = sori)
  // OR anchored directly against the same target degree (natural=0, koron=-1, sori=+1 from target step)
  const anchors = [120, 124, 130, 134]; // C4, D4, F4, G4
  const anchorQs = anchors[Math.floor(Math.random() * anchors.length)];
  const answers: QuizAnswer[] = ['natural', 'koron', 'sori'];
  const correctAnswer = answers[Math.floor(Math.random() * answers.length)];

  // Second note is one whole-step (2nd degree) above anchor modified by Natural (0c), Koron (-50c), or Sori (+50c)
  const deltaQuarterSteps =
    correctAnswer === 'natural' ? 4 : correctAnswer === 'koron' ? 3 : 5;
  const secondQs = anchorQs + deltaQuarterSteps;

  return {
    anchorNote: quarterStepToResolvedNote24TET(anchorQs, a4Hz),
    secondNote: quarterStepToResolvedNote24TET(secondQs, a4Hz),
    correctAnswer,
    centsInterval: deltaQuarterSteps * 50,
  };
}

export function EarTrainingGame({
  a4Hz,
  micStatus,
  reading,
  onRequestMic,
  onReward,
}: EarTrainingGameProps) {
  const [earMode, setEarMode] = useState<EarMode>('echo');

  /* ==================== ECHO MODE STATE ==================== */
  const [dastgahId, setDastgahId] = useState<DastgahId>('shoor');
  const [phraseLength, setPhraseLength] = useState<number>(3);
  const [phrase, setPhrase] = useState<ResolvedNote[]>(() =>
    generateEchoPhrase('shoor', 3, a4Hz)
  );
  const [echoPhase, setEchoPhase] = useState<
    'idle' | 'playing' | 'listening' | 'success'
  >('idle');
  const [playingStepIdx, setPlayingStepIdx] = useState<number>(-1);
  const [matchedCount, setMatchedCount] = useState<number>(0);
  const [echoStreak, setEchoStreak] = useState<number>(0);

  const echoTimersRef = useRef<number[]>([]);
  const holdStartRef = useRef<number | null>(null);

  const clearEchoTimers = useCallback(() => {
    for (const id of echoTimersRef.current) {
      window.clearTimeout(id);
    }
    echoTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearEchoTimers();
  }, [clearEchoTimers]);

  const playPhraseSequence = useCallback(
    (notes: ResolvedNote[]) => {
      clearEchoTimers();
      setEchoPhase('playing');
      setMatchedCount(0);
      holdStartRef.current = null;

      notes.forEach((note, idx) => {
        const t = window.setTimeout(() => {
          setPlayingStepIdx(idx);
          tunerSynth.playPhraseNote(note.frequency, 0.78);
        }, idx * 820);
        echoTimersRef.current.push(t);
      });

      const doneTimer = window.setTimeout(() => {
        setPlayingStepIdx(-1);
        setEchoPhase('listening');
        if (micStatus !== 'listening') {
          onRequestMic();
        }
      }, notes.length * 820 + 180);
      echoTimersRef.current.push(doneTimer);
    },
    [clearEchoTimers, micStatus, onRequestMic]
  );

  const startNewEchoPhrase = useCallback(() => {
    const nextPhrase = generateEchoPhrase(dastgahId, phraseLength, a4Hz);
    setPhrase(nextPhrase);
    playPhraseSequence(nextPhrase);
  }, [dastgahId, phraseLength, a4Hz, playPhraseSequence]);

  // Verify user's real Kamancheh echo note-by-note via live YIN pitch
  useEffect(() => {
    if (earMode !== 'echo' || echoPhase !== 'listening') return;
    const expected = phrase[matchedCount];
    if (!expected) return;

    if (!reading.hasSignal || !reading.detectedFreq) {
      holdStartRef.current = null;
      return;
    }

    const centsOff = Math.abs(
      calculateRawCents(reading.detectedFreq, expected.frequency)
    );
    if (centsOff <= ECHO_TOLERANCE_CENTS) {
      const now = performance.now();
      if (holdStartRef.current === null) holdStartRef.current = now;
      if (now - holdStartRef.current >= ECHO_HOLD_MS) {
        holdStartRef.current = null;
        const nextMatched = matchedCount + 1;
        setMatchedCount(nextMatched);

        if (nextMatched >= phrase.length) {
          const nextStreak = echoStreak + 1;
          setEchoStreak(nextStreak);
          setEchoPhase('success');
          tunerSynth.playComboSuccess(nextStreak);
          onReward({
            score: phrase.length * 50 + nextStreak * 20,
            combo: nextStreak,
            stars: 1,
            completedSession: true,
          });
        } else {
          tunerSynth.playComboSuccess(1);
        }
      }
    } else {
      holdStartRef.current = null;
    }
  }, [
    earMode,
    echoPhase,
    phrase,
    matchedCount,
    reading.hasSignal,
    reading.detectedFreq,
    echoStreak,
    onReward,
  ]);

  /* ==================== QUARTER-TONE QUIZ STATE ==================== */
  const [quizQuestion, setQuizQuestion] = useState<QuizQuestion>(() =>
    generateQuarterToneQuestion(a4Hz)
  );
  const [quizSelected, setQuizSelected] = useState<QuizAnswer | null>(null);
  const [quizStreak, setQuizStreak] = useState<number>(0);
  const [quizPlaying, setQuizPlaying] = useState<boolean>(false);

  const playQuizInterval = useCallback(
    (q: QuizQuestion) => {
      clearEchoTimers();
      setQuizPlaying(true);
      tunerSynth.playPhraseNote(
        quarterStepToFrequency(q.anchorNote.quarterStep, a4Hz),
        0.75
      );
      const t2 = window.setTimeout(() => {
        tunerSynth.playPhraseNote(
          quarterStepToFrequency(q.secondNote.quarterStep, a4Hz),
          0.95
        );
      }, 820);
      const tEnd = window.setTimeout(() => {
        setQuizPlaying(false);
      }, 1780);
      echoTimersRef.current.push(t2, tEnd);
    },
    [a4Hz, clearEchoTimers]
  );

  const handleNextQuizQuestion = useCallback(() => {
    const nextQ = generateQuarterToneQuestion(a4Hz);
    setQuizQuestion(nextQ);
    setQuizSelected(null);
    playQuizInterval(nextQ);
  }, [a4Hz, playQuizInterval]);

  const handleAnswerQuiz = useCallback(
    (choice: QuizAnswer) => {
      if (quizSelected !== null) return;
      setQuizSelected(choice);
      if (choice === quizQuestion.correctAnswer) {
        const nextStreak = quizStreak + 1;
        setQuizStreak(nextStreak);
        tunerSynth.playComboSuccess(nextStreak);
        onReward({
          score: 60 + nextStreak * 15,
          combo: nextStreak,
          stars: nextStreak % 3 === 0 ? 1 : 0,
        });
      } else {
        setQuizStreak(0);
        tunerSynth.playSoftMiss();
      }
    },
    [quizSelected, quizQuestion.correctAnswer, quizStreak, onReward]
  );

  return (
    <div className="flex flex-col gap-3">
      {/* Mode Switcher: Echo Mode vs Quarter-Tone Quiz */}
      <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#1A1D23] border border-white/10 gap-1">
        <button
          type="button"
          onClick={() => {
            clearEchoTimers();
            setEarMode('echo');
          }}
          className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
            earMode === 'echo'
              ? 'bg-[#21C993] text-[#08130F]'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          حالت پژواک (Echo)
        </button>
        <button
          type="button"
          onClick={() => {
            clearEchoTimers();
            setEarMode('quiz');
          }}
          className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
            earMode === 'quiz'
              ? 'bg-[#21C993] text-[#08130F]'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          تشخیص کرن و سری
        </button>
      </div>

      {earMode === 'echo' ? (
        <>
          {/* Echo Settings: Dastgah & Phrase Length */}
          <div className="rounded-2xl bg-[#1A1D23] border border-white/[0.08] p-3.5 flex flex-col gap-3">
            <div className="grid grid-cols-5 gap-1.5">
              {PERSIAN_DASTGAHS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setDastgahId(d.id);
                    setEchoPhase('idle');
                  }}
                  className={`min-h-[36px] rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                    d.id === dastgahId
                      ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                      : 'bg-[#111317] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {d.name}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
              <span className="text-xs text-zinc-400">تعداد نت‌های عبارت:</span>
              <div className="flex items-center gap-1.5">
                {[2, 3, 4].map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => {
                      setPhraseLength(len);
                      setEchoPhase('idle');
                    }}
                    className={`min-h-[32px] px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                      phraseLength === len
                        ? 'bg-[#21C993] border-emerald-300 text-[#08130F]'
                        : 'bg-[#111317] border-white/[0.08] text-zinc-300'
                    }`}
                  >
                    {toPersianDigits(len)} نت
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Echo Phrase Visualizer & Mic Verification Cards */}
          <div className="rounded-3xl bg-[#1A1D23] border border-white/[0.08] p-4 flex flex-col items-center">
            <div className="w-full flex items-center justify-between text-xs mb-3">
              <span className="font-bold text-zinc-200">
                {echoPhase === 'playing'
                  ? 'با دقت گوش دهید...'
                  : echoPhase === 'listening'
                    ? 'نوبت شما — عبارت را روی کمانچه بنوازید'
                    : echoPhase === 'success'
                      ? 'آفرین! دقیق اجرا کردید'
                      : 'برای شنیدن عبارت کمانچه دکمه زیر را بزنید'}
              </span>
              <span className="inline-flex items-center gap-1 text-amber-300 font-bold tabular-nums">
                <Flame className="w-3.5 h-3.5" />
                {toPersianDigits(echoStreak)}
              </span>
            </div>

            {/* Phrase Note Slots */}
            <div className="w-full grid grid-cols-4 gap-2">
              {phrase.map((note, idx) => {
                const isCurrentlyPlaying =
                  echoPhase === 'playing' && playingStepIdx === idx;
                const isMatched = idx < matchedCount;
                const isWaitingForThis =
                  echoPhase === 'listening' && idx === matchedCount;

                return (
                  <div
                    key={`${idx}-${note.quarterStep}`}
                    className={`min-h-[76px] rounded-2xl border p-2 flex flex-col items-center justify-center transition-all ${
                      isMatched
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.3)]'
                        : isCurrentlyPlaying
                          ? 'bg-[#21C993] border-emerald-200 text-[#08130F] scale-[1.03]'
                          : isWaitingForThis
                            ? 'bg-[#151D21] border-emerald-400/70 text-white'
                            : 'bg-[#111317] border-white/[0.07] text-zinc-400'
                    }`}
                  >
                    <span className="text-[10px] opacity-75">
                      نت {toPersianDigits(idx + 1)}
                    </span>
                    {isMatched || echoPhase === 'success' ? (
                      <div className="mt-1 flex items-center gap-1 font-extrabold text-sm">
                        <span>{note.persianName}</span>
                        {note.accidental !== 'natural' && (
                          <AccidentalIcon
                            accidental={note.accidental}
                            className="w-3.5 h-4 text-[#2EE6A8]"
                          />
                        )}
                      </div>
                    ) : isCurrentlyPlaying ? (
                      <Volume2 className="w-5 h-5 mt-1 animate-pulse" />
                    ) : isWaitingForThis ? (
                      <Mic className="w-4 h-4 mt-1 text-emerald-400" />
                    ) : (
                      <span className="text-lg font-bold mt-0.5">؟</span>
                    )}
                    {isMatched && (
                      <Check className="w-3.5 h-3.5 text-emerald-400 mt-0.5 stroke-[3]" />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Action Buttons */}
            <div className="mt-4 w-full flex items-center gap-2">
              {echoPhase === 'listening' ? (
                <>
                  <button
                    type="button"
                    onClick={() => playPhraseSequence(phrase)}
                    className="flex-1 min-h-[46px] rounded-2xl bg-[#111317] border border-white/15 hover:bg-white/[0.06] text-zinc-100 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                    <span>تکرار عبارت</span>
                  </button>
                  <button
                    type="button"
                    onClick={startNewEchoPhrase}
                    className="min-h-[46px] px-4 rounded-2xl bg-[#1EC68E] text-[#08130F] text-xs font-extrabold cursor-pointer"
                  >
                    عبارت بعدی
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={startNewEchoPhrase}
                  disabled={echoPhase === 'playing'}
                  className="w-full min-h-[48px] rounded-2xl bg-[#1EC68E] hover:bg-[#25D69B] disabled:opacity-60 text-[#08130F] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {echoPhase === 'success'
                      ? 'عبارت بعدی'
                      : echoPhase === 'playing'
                        ? 'در حال پخش عبارت...'
                        : 'پخش عبارت و شروع پژواک'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </>
      ) : (
        /* ==================== QUARTER-TONE QUIZ (تشخیص کرن و سری) ==================== */
        <div className="rounded-3xl bg-[#1A1D23] border border-white/[0.08] p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-zinc-200">
              آزمون تشخیص فاصله بکار، کرن و سری
            </span>
            <span className="inline-flex items-center gap-1 text-amber-300 font-bold tabular-nums">
              <Flame className="w-3.5 h-3.5" />
              پیاپی: {toPersianDigits(quizStreak)}
            </span>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            دو نت متوالی با صدای کمانچه پخش می‌شود. تشخیص دهید نت دوم نسبت به گام
            طبیعی چه علامتی دارد:
          </p>

          {/* Play / Replay Two-Note Interval Button */}
          <button
            type="button"
            onClick={() => playQuizInterval(quizQuestion)}
            disabled={quizPlaying}
            className="w-full min-h-[54px] rounded-2xl bg-[#111317] hover:bg-white/[0.05] border border-emerald-500/35 text-emerald-300 text-sm font-extrabold inline-flex items-center justify-center gap-2.5 cursor-pointer transition-all"
          >
            <Volume2 className={`w-5 h-5 ${quizPlaying ? 'animate-pulse' : ''}`} />
            <span>
              {quizPlaying ? 'در حال پخش دو نت...' : 'پخش دو نت (گوش دهید)'}
            </span>
          </button>

          {/* 3 Tactile Answer Buttons: بکار / کرن / سری */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'natural', label: 'بکار', sub: 'طبیعی', acc: 'natural' as AccidentalType },
                { id: 'koron', label: 'کرن', sub: '-۵۰ سنت', acc: 'koron' as AccidentalType },
                { id: 'sori', label: 'سری', sub: '+۵۰ سنت', acc: 'sori' as AccidentalType },
              ] as const
            ).map((opt) => {
              const isChosen = quizSelected === opt.id;
              const isCorrect = quizQuestion.correctAnswer === opt.id;
              let styleClass =
                'bg-[#111317] border-white/10 text-zinc-100 hover:border-emerald-400/50 hover:bg-white/[0.04]';
              if (quizSelected !== null) {
                if (isCorrect) {
                  styleClass =
                    'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-[0_0_18px_rgba(16,185,129,0.3)]';
                } else if (isChosen) {
                  styleClass = 'bg-red-500/20 border-red-400 text-red-200';
                } else {
                  styleClass = 'bg-[#111317] border-white/[0.05] text-zinc-500 opacity-60';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleAnswerQuiz(opt.id)}
                  className={`min-h-[76px] rounded-2xl border p-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer active:scale-[0.97] ${styleClass}`}
                >
                  {opt.acc === 'natural' ? (
                    <span className="text-lg font-bold leading-none h-6 flex items-center text-zinc-300">
                      ♮
                    </span>
                  ) : (
                    <AccidentalIcon
                      accidental={opt.acc}
                      className="w-5 h-6 text-[#2EE6A8]"
                    />
                  )}
                  <span className="text-sm font-extrabold">{opt.label}</span>
                  <span className="text-[10px] opacity-75">{opt.sub}</span>
                </button>
              );
            })}
          </div>

          {/* Feedback & Next Question */}
          {quizSelected !== null && (
            <div className="rounded-2xl bg-[#111317] border border-white/[0.08] p-3 flex items-center justify-between gap-3">
              <div className="text-xs">
                <div
                  className={`font-extrabold ${
                    quizSelected === quizQuestion.correctAnswer
                      ? 'text-emerald-400'
                      : 'text-red-300'
                  }`}
                >
                  {quizSelected === quizQuestion.correctAnswer
                    ? 'کاملاً درست!'
                    : 'پاسخ دقیق‌تر بود:'}
                </div>
                <div className="text-zinc-300 mt-0.5">
                  {quizQuestion.anchorNote.persianName} ←{' '}
                  <strong>{quizQuestion.secondNote.persianName}</strong> (
                  {toPersianDigits(quizQuestion.centsInterval)} سنت)
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextQuizQuestion}
                className="min-h-[40px] px-4 rounded-xl bg-[#1EC68E] hover:bg-[#25D69B] text-[#08130F] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>سؤال بعدی</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
