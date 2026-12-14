import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gamepad2, Gauge, SlidersHorizontal } from 'lucide-react';
import {
  DEFAULT_RMS_GATE,
  TunerMode,
  useTunerEngine,
} from './audio/useTunerEngine';
import { REFERENCE_TONE_DURATION_MS, tunerSynth } from './audio/synth';
import {
  A4_QUARTER_STEP,
  ChromaticScaleMode,
  DEFAULT_A4_HZ,
  MAX_A4_HZ,
  MIN_A4_HZ,
  ResolvedNote,
  StringNoteDef,
  TUNING_PRESETS,
  midiToResolvedNote12TET,
  quarterStepToFrequency,
  quarterStepToResolvedNote24TET,
  stringDefToResolvedNote,
  toPersianDigits,
} from './music/tunings';
import { TunerGauge } from './components/TunerGauge';
import { KamanchehPegbox } from './components/KamanchehPegbox';
import { LiveWaveform } from './components/LiveWaveform';
import {
  CalibrationModal,
  MicPermissionOverlay,
  PresetDrawerModal,
  SettingsModal,
  StringEditorModal,
} from './components/Modals';
import { LearnHub } from './components/learn/LearnHub';

type MainTab = 'tuner' | 'learn';

const STORAGE_KEY_PRESET = 'kamancheh_tuner_preset_v2';
const STORAGE_KEY_CHROMATIC_SCALE = 'kamancheh_tuner_chromatic_scale';
const STORAGE_KEY_A4 = 'kamancheh_tuner_a4';
const STORAGE_KEY_CHIME = 'kamancheh_tuner_chime';
const STORAGE_KEY_RMS = 'kamancheh_tuner_rms_gate';

function loadInitialPresetId(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_PRESET);
    if (saved && TUNING_PRESETS.some((p) => p.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return TUNING_PRESETS[0].id;
}

function loadInitialChromaticScale(): ChromaticScaleMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_CHROMATIC_SCALE);
    if (saved === '12tet' || saved === '24tet') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return '24tet';
}

function loadInitialA4(): number {
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY_A4));
    if (Number.isFinite(saved) && saved >= MIN_A4_HZ && saved <= MAX_A4_HZ) {
      return Math.round(saved);
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_A4_HZ;
}

function loadInitialChime(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_CHIME);
    if (saved !== null) return saved === 'true';
  } catch {
    // Ignore storage errors
  }
  return true;
}

function loadInitialRmsGate(): number {
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY_RMS));
    if (Number.isFinite(saved) && saved >= 0.006 && saved <= 0.032) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_RMS_GATE;
}

/** Small traditional crossed Kamancheh & bow icon matching the header */
function KamanchehBrandIcon() {
  return (
    <svg
      viewBox="0 0 28 28"
      className="w-6 h-6 text-zinc-300 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <line
        x1="22.5"
        y1="5.5"
        x2="11.5"
        y2="16.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="9.2" cy="18.8" r="3.8" fill="currentColor" />
      <line
        x1="6.4"
        y1="21.6"
        x2="3.8"
        y2="24.2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <line x1="18.8" y1="6.2" x2="21.8" y2="9.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="20.6" y1="4.4" x2="23.6" y2="7.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line
        x1="6"
        y1="6.5"
        x2="22"
        y2="22.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.85"
      />
    </svg>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('tuner');
  const [presetId, setPresetId] = useState<string>(loadInitialPresetId);
  const [chromaticScale, setChromaticScale] = useState<ChromaticScaleMode>(
    loadInitialChromaticScale
  );
  const [a4Hz, setA4Hz] = useState<number>(loadInitialA4);
  const [chimeEnabled, setChimeEnabled] = useState<boolean>(loadInitialChime);
  const [rmsGate, setRmsGate] = useState<number>(loadInitialRmsGate);
  const [mode, setMode] = useState<TunerMode>('auto');
  const [selectedStringNumber, setSelectedStringNumber] = useState<4 | 3 | 2 | 1>(2);
  const [playingQuarterStep, setPlayingQuarterStep] = useState<number | null>(null);
  const playingTimeoutRef = useRef<number | null>(null);

  const [customStringsByPreset, setCustomStringsByPreset] = useState<
    Record<string, Partial<Record<4 | 3 | 2 | 1, StringNoteDef>>>
  >({});

  // Modal / drawer visibility states
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [calibrationModalOpen, setCalibrationModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [micPromptOpen, setMicPromptOpen] = useState(false);
  const [editingString, setEditingString] = useState<StringNoteDef | null>(null);

  const preset = useMemo(
    () => TUNING_PRESETS.find((p) => p.id === presetId) ?? TUNING_PRESETS[0],
    [presetId]
  );

  const activeStrings: StringNoteDef[] = useMemo(() => {
    if (preset.isChromatic) return [];
    const overrides = customStringsByPreset[preset.id];
    if (!overrides) return preset.strings;
    return preset.strings.map((s) => overrides[s.stringNumber] ?? s);
  }, [preset, customStringsByPreset]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PRESET, presetId);
    } catch {
      // Ignore
    }
  }, [presetId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CHROMATIC_SCALE, chromaticScale);
    } catch {
      // Ignore
    }
  }, [chromaticScale]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_A4, String(a4Hz));
    } catch {
      // Ignore
    }
  }, [a4Hz]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CHIME, String(chimeEnabled));
    } catch {
      // Ignore
    }
  }, [chimeEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_RMS, String(rmsGate));
    } catch {
      // Ignore
    }
  }, [rmsGate]);

  useEffect(() => {
    return () => {
      if (playingTimeoutRef.current !== null) {
        window.clearTimeout(playingTimeoutRef.current);
      }
    };
  }, []);

  const {
    micStatus,
    errorMessage,
    reading,
    tunedStrings,
    clearTunedForString,
    startMicrophone,
    stopMicrophone,
  } = useTunerEngine({
    preset,
    activeStrings,
    chromaticScale,
    a4Hz,
    mode,
    selectedStringNumber,
    // Suppress tuner auto-chime while playing mini-games so game chimes stay clean
    chimeEnabled: activeTab === 'tuner' ? chimeEnabled : false,
    rmsGate,
  });

  useEffect(() => {
    if (micStatus === 'error') {
      setMicPromptOpen(true);
    }
  }, [micStatus]);

  const handleStartMicrophone = useCallback(async () => {
    const ok = await startMicrophone();
    if (ok) {
      setMicPromptOpen(false);
    }
  }, [startMicrophone]);

  const handleToggleMic = useCallback(() => {
    if (micStatus === 'listening' || micStatus === 'requesting') {
      stopMicrophone();
    } else {
      void handleStartMicrophone();
    }
  }, [micStatus, stopMicrophone, handleStartMicrophone]);

  const playToneForQuarterStep = useCallback(
    (quarterStep: number) => {
      const freq = quarterStepToFrequency(quarterStep, a4Hz);
      tunerSynth.playReferenceTone(freq);
      setPlayingQuarterStep(quarterStep);
      if (playingTimeoutRef.current !== null) {
        window.clearTimeout(playingTimeoutRef.current);
      }
      playingTimeoutRef.current = window.setTimeout(() => {
        setPlayingQuarterStep(null);
        playingTimeoutRef.current = null;
      }, REFERENCE_TONE_DURATION_MS);
    },
    [a4Hz]
  );

  const handleSelectString = useCallback(
    (stringDef: StringNoteDef) => {
      setSelectedStringNumber(stringDef.stringNumber);
      setMode('manual');
      playToneForQuarterStep(stringDef.quarterStep);
    },
    [playToneForQuarterStep]
  );

  const handleApplyCustomString = useCallback(
    (updated: StringNoteDef) => {
      setCustomStringsByPreset((prev) => ({
        ...prev,
        [preset.id]: {
          ...prev[preset.id],
          [updated.stringNumber]: updated,
        },
      }));
      setSelectedStringNumber(updated.stringNumber);
      setMode('manual');
      clearTunedForString(updated.stringNumber);
    },
    [preset.id, clearTunedForString]
  );

  const handleResetCustomString = useCallback(
    (stringNumber: 4 | 3 | 2 | 1) => {
      setCustomStringsByPreset((prev) => {
        const current = { ...prev[preset.id] };
        delete current[stringNumber];
        return {
          ...prev,
          [preset.id]: current,
        };
      });
      clearTunedForString(stringNumber);
    },
    [preset.id, clearTunedForString]
  );

  const handlePresetChange = useCallback((nextId: string) => {
    setPresetId(nextId);
    const nextPreset = TUNING_PRESETS.find((p) => p.id === nextId);
    if (nextPreset?.isChromatic) {
      setMode('auto');
    } else {
      setSelectedStringNumber(2);
    }
  }, []);

  const displayTargetNote: ResolvedNote | null = useMemo(() => {
    if (preset.isChromatic) {
      if (reading.targetNote) return reading.targetNote;
      if (playingQuarterStep !== null) {
        return chromaticScale === '24tet'
          ? quarterStepToResolvedNote24TET(playingQuarterStep, a4Hz)
          : midiToResolvedNote12TET(Math.round(playingQuarterStep / 2), a4Hz);
      }
      return chromaticScale === '24tet'
        ? quarterStepToResolvedNote24TET(A4_QUARTER_STEP, a4Hz)
        : midiToResolvedNote12TET(69, a4Hz);
    }

    if (mode === 'manual') {
      const chosen =
        activeStrings.find((s) => s.stringNumber === selectedStringNumber) ??
        activeStrings[2] ??
        activeStrings[0];
      return stringDefToResolvedNote(chosen, a4Hz);
    }

    if (reading.targetNote && reading.targetNote.stringNumber) {
      return reading.targetNote;
    }

    const previewDef =
      activeStrings.find((s) => s.stringNumber === 2) ?? activeStrings[0];
    return stringDefToResolvedNote(previewDef, a4Hz);
  }, [
    preset.isChromatic,
    chromaticScale,
    mode,
    activeStrings,
    selectedStringNumber,
    reading.targetNote,
    playingQuarterStep,
    a4Hz,
  ]);

  const activeStringNumber: 4 | 3 | 2 | 1 | null = useMemo(() => {
    if (preset.isChromatic) return null;
    if (mode === 'manual') return selectedStringNumber;
    if (reading.hasSignal && reading.targetNote?.stringNumber) {
      return reading.targetNote.stringNumber;
    }
    return 2;
  }, [preset.isChromatic, mode, selectedStringNumber, reading.hasSignal, reading.targetNote]);

  const handlePlayReferenceButton = useCallback(() => {
    const stepToPlay = displayTargetNote?.quarterStep ?? A4_QUARTER_STEP;
    playToneForQuarterStep(stepToPlay);
  }, [displayTargetNote, playToneForQuarterStep]);

  const handleMicAreaClick = useCallback(() => {
    if (micStatus === 'listening') {
      stopMicrophone();
    } else if (micStatus === 'error') {
      setMicPromptOpen(true);
    } else {
      void handleStartMicrophone();
    }
  }, [micStatus, stopMicrophone, handleStartMicrophone]);

  const gaugeMaxCents: 25 | 50 =
    preset.isChromatic && chromaticScale === '24tet' ? 25 : 50;

  return (
    <div className="min-h-dvh w-full bg-[#0B0D10] sm:py-4 sm:px-4 flex justify-center items-stretch sm:items-center">
      {/* Main Studio Mobile-First Frame */}
      <div className="w-full max-w-[460px] min-h-dvh sm:min-h-[840px] bg-[#111317] sm:rounded-[32px] sm:border sm:border-white/[0.08] sm:shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col justify-between overflow-hidden">
        {/* ================= 1. TOP BAR (SHARED HEADER) ================= */}
        <header
          dir="ltr"
          className="px-4 pt-4 pb-3 border-b border-white/[0.08] flex items-center justify-between gap-2.5 shrink-0"
        >
          {/* Left: Title "تیونر کمانچه" + traditional Kamancheh icon */}
          <div className="flex items-center gap-2 shrink-0">
            <h1
              dir="rtl"
              className="text-lg sm:text-[21px] font-extrabold tracking-tight text-white whitespace-nowrap"
            >
              تیونر کمانچه
            </h1>
            <KamanchehBrandIcon />
          </div>

          {/* Right: Tuning Preset Dropdown Pill */}
          <button
            type="button"
            onClick={() => setPresetModalOpen(true)}
            dir="rtl"
            className="min-h-[40px] max-w-[235px] sm:max-w-[260px] px-3.5 py-1.5 rounded-full bg-[#1A1D23] hover:bg-[#22262F] border border-white/15 text-zinc-100 text-xs sm:text-[13px] font-medium inline-flex items-center justify-between gap-2 transition-colors cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            aria-haspopup="dialog"
            aria-expanded={presetModalOpen}
          >
            <span className="truncate">{preset.name}</span>
            <span aria-hidden="true" className="text-[10px] text-zinc-400 shrink-0">
              ▼
            </span>
          </button>
        </header>

        {/* ================= TAB 1: EXISTING KAMANCHEH TUNER SCREEN ================= */}
        {activeTab === 'tuner' ? (
          <>
            {/* Sub-bar: Mode Pill & A4 Calibration */}
            <div
              dir="ltr"
              className="px-4 pt-3 pb-1 flex items-center justify-between gap-3 shrink-0"
            >
              {preset.isChromatic ? (
                <div
                  role="group"
                  aria-label="گام کروماتیک ۲۴ یا ۱۲"
                  className="inline-flex items-center p-1 rounded-full bg-[#1A1D23] border border-white/15 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => setChromaticScale('24tet')}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      chromaticScale === '24tet'
                        ? 'bg-[#21C993] text-[#091410] shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    ربع‌پرده ۲۴
                  </button>
                  <button
                    type="button"
                    onClick={() => setChromaticScale('12tet')}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      chromaticScale === '12tet'
                        ? 'bg-[#21C993] text-[#091410] shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    استاندارد ۱۲
                  </button>
                </div>
              ) : (
                <div
                  role="group"
                  aria-label="حالت خودکار یا دستی"
                  className="inline-flex items-center p-1 rounded-full bg-[#1A1D23] border border-white/15 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => setMode('auto')}
                    className={`min-h-[34px] px-4 rounded-full text-xs sm:text-[13px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                      mode === 'auto'
                        ? 'bg-[#21C993] text-[#091410] shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    خودکار
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('manual')}
                    className={`min-h-[34px] px-4 rounded-full text-xs sm:text-[13px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                      mode === 'manual'
                        ? 'bg-[#21C993] text-[#091410] shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    دستی
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setCalibrationModalOpen(true)}
                className="min-h-[40px] px-2.5 py-1 rounded-xl hover:bg-white/[0.05] inline-flex items-center gap-2 text-zinc-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                aria-label={`کالیبراسیون مرجع A4 روی ${toPersianDigits(a4Hz)} هرتز`}
              >
                <span dir="rtl" className="text-sm font-medium text-zinc-300 whitespace-nowrap">
                  <span dir="ltr" className="font-mono text-zinc-200 ml-1">
                    A4
                  </span>
                  {toPersianDigits(a4Hz)} هرتز
                </span>
                <SlidersHorizontal className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>
            </div>

            {/* Semicircular Gauge + Carved Wooden Kamancheh Pegbox */}
            <main className="flex-1 flex flex-col justify-between">
              <TunerGauge
                micStatus={micStatus}
                reading={reading}
                displayTargetNote={displayTargetNote}
                maxCents={gaugeMaxCents}
                onRequestMic={() => setMicPromptOpen(true)}
              />

              <div className="mt-auto">
                <KamanchehPegbox
                  preset={preset}
                  strings={activeStrings}
                  mode={mode}
                  chromaticScale={chromaticScale}
                  onChangeChromaticScale={setChromaticScale}
                  a4Hz={a4Hz}
                  activeStringNumber={activeStringNumber}
                  activeChromaticQuarterStep={
                    preset.isChromatic && reading.hasSignal
                      ? (reading.targetNote?.quarterStep ?? null)
                      : null
                  }
                  isLockedInTune={reading.isLockedInTune}
                  tunedStrings={tunedStrings}
                  playingQuarterStep={playingQuarterStep}
                  onSelectString={handleSelectString}
                  onEditString={(s) => setEditingString(s)}
                  onPlayChromaticQuarterStep={playToneForQuarterStep}
                />
              </div>
            </main>

            {/* Live Turquoise Audio Waveform */}
            <LiveWaveform
              bars={reading.waveformBars}
              micStatus={micStatus}
              hasSignal={reading.hasSignal}
              onClickMicArea={handleMicAreaClick}
            />

            {/* Tuner Action Bar: Reference Tone + Settings */}
            <div
              dir="ltr"
              className="px-4 py-3 bg-[#111317] flex items-center gap-3 shrink-0"
            >
              <button
                type="button"
                onClick={handlePlayReferenceButton}
                className={`flex-1 min-h-[50px] rounded-2xl px-5 text-base font-extrabold text-[#08130F] transition-all cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
                  playingQuarterStep !== null
                    ? 'bg-[#2EE6A8] shadow-[0_0_28px_rgba(46,230,168,0.45)]'
                    : 'bg-[#1EC68E] hover:bg-[#25D69B] shadow-[0_6px_22px_rgba(16,185,129,0.28)]'
                }`}
              >
                پخش صدای مرجع
              </button>

              <button
                type="button"
                onClick={() => setSettingsModalOpen(true)}
                className="min-w-[58px] min-h-[50px] px-2 rounded-2xl hover:bg-white/[0.05] flex flex-col items-center justify-center gap-1 text-zinc-300 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                aria-label="تنظیمات"
              >
                <SlidersHorizontal className="w-5 h-5 text-zinc-300" />
                <span className="text-[11px] font-medium leading-none">تنظیمات</span>
              </button>
            </div>
          </>
        ) : (
          /* ================= TAB 2: LEARN & PLAY GAMIFIED HUB ================= */
          <LearnHub
            strings={activeStrings}
            a4Hz={a4Hz}
            micStatus={micStatus}
            reading={reading}
            onRequestMic={() => {
              if (micStatus === 'error') {
                setMicPromptOpen(true);
              } else {
                void handleStartMicrophone();
              }
            }}
          />
        )}

        {/* ================= SLEEK 2-TAB PERSIAN BOTTOM NAVIGATION BAR ================= */}
        <nav
          aria-label="ناوبری اصلی"
          className="shrink-0 bg-[#15181E]/95 backdrop-blur-md border-t border-white/[0.08] px-3 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('tuner')}
              aria-current={activeTab === 'tuner' ? 'page' : undefined}
              className={`min-h-[48px] rounded-2xl flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === 'tuner'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/40'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <Gauge className="w-4 h-4 shrink-0" />
              <span>تیونر</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('learn')}
              aria-current={activeTab === 'learn' ? 'page' : undefined}
              className={`min-h-[48px] rounded-2xl flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === 'learn'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/40'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <Gamepad2 className="w-4 h-4 shrink-0" />
              <span>آموزش و بازی</span>
            </button>
          </div>
        </nav>
      </div>

      {/* ================= MODALS & BOTTOM DRAWERS ================= */}
      <PresetDrawerModal
        open={presetModalOpen}
        onClose={() => setPresetModalOpen(false)}
        selectedPreset={preset}
        onSelectPreset={handlePresetChange}
      />

      <CalibrationModal
        open={calibrationModalOpen}
        onClose={() => setCalibrationModalOpen(false)}
        a4Hz={a4Hz}
        onA4Change={setA4Hz}
      />

      <SettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        chromaticScale={chromaticScale}
        onChromaticScaleChange={setChromaticScale}
        a4Hz={a4Hz}
        onA4Change={setA4Hz}
        rmsGate={rmsGate}
        onRmsGateChange={setRmsGate}
        chimeEnabled={chimeEnabled}
        onToggleChime={() => setChimeEnabled((v) => !v)}
        micStatus={micStatus}
        onToggleMic={handleToggleMic}
      />

      <StringEditorModal
        stringDef={editingString}
        a4Hz={a4Hz}
        onClose={() => setEditingString(null)}
        onApply={handleApplyCustomString}
        onResetToPreset={handleResetCustomString}
        onPreviewTone={playToneForQuarterStep}
      />

      <MicPermissionOverlay
        open={micPromptOpen}
        micStatus={micStatus}
        errorMessage={errorMessage}
        onStartMic={() => void handleStartMicrophone()}
        onDismiss={() => setMicPromptOpen(false)}
      />
    </div>
  );
}
