import { ReactNode, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Mic,
  MicOff,
  Minus,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ACCIDENTAL_META,
  AccidentalType,
  BASE_NOTES,
  BaseNoteKey,
  ChromaticScaleMode,
  DEFAULT_A4_HZ,
  MAX_A4_HZ,
  MIN_A4_HZ,
  StringNoteDef,
  TUNING_PRESETS,
  TuningPreset,
  buildStringNoteDef,
  quarterStepToFrequency,
  toPersianDigits,
} from '../music/tunings';
import { DEFAULT_RMS_GATE, MicStatus } from '../audio/useTunerEngine';
import { AccidentalIcon } from './AccidentalIcon';

interface SheetShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

function BottomSheet({ open, onClose, title, children }: SheetShellProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] max-h-[86dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#1A1D23] border border-white/10 shadow-2xl px-5 pt-3 pb-6 sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-zinc-600/70 mx-auto mb-3 sm:hidden" />

        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <h2 className="text-base font-bold text-zinc-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-zinc-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

/* ==================== 1. TUNING PRESET DRAWER ==================== */

interface PresetDrawerModalProps {
  open: boolean;
  onClose: () => void;
  selectedPreset: TuningPreset;
  onSelectPreset: (presetId: string) => void;
}

export function PresetDrawerModal({
  open,
  onClose,
  selectedPreset,
  onSelectPreset,
}: PresetDrawerModalProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="انتخاب نوع کوک کمانچه">
      <div className="flex flex-col gap-2">
        {TUNING_PRESETS.map((item) => {
          const isSelected = item.id === selectedPreset.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectPreset(item.id);
                onClose();
              }}
              className={`min-h-[56px] w-full rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 text-right border transition-all cursor-pointer active:scale-[0.99] ${
                isSelected
                  ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-100'
                  : 'bg-[#13161B] border-white/[0.06] text-zinc-200 hover:bg-white/[0.04]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold truncate">{item.name}</span>
                  {item.isDefault && (
                    <span className="text-[11px] font-medium text-emerald-400 shrink-0">
                      (پیش‌فرض)
                    </span>
                  )}
                  {item.hasQuarterTones && !item.isChromatic && (
                    <AccidentalIcon
                      accidental="koron"
                      className="w-3.5 h-4 text-[#2EE6A8] shrink-0"
                    />
                  )}
                </div>
                <span
                  dir="ltr"
                  className="block text-right font-mono text-[11px] text-zinc-400 mt-0.5"
                >
                  {item.subtitle}
                </span>
              </div>

              {isSelected && (
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-400 text-[#0B1210] shrink-0">
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
}

/* ==================== 2. A4 CALIBRATION MODAL ==================== */

interface CalibrationModalProps {
  open: boolean;
  onClose: () => void;
  a4Hz: number;
  onA4Change: (hz: number) => void;
}

export function CalibrationModal({
  open,
  onClose,
  a4Hz,
  onA4Change,
}: CalibrationModalProps) {
  const step = (delta: number) => {
    onA4Change(Math.max(MIN_A4_HZ, Math.min(MAX_A4_HZ, a4Hz + delta)));
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="کالیبراسیون فرکانس مرجع (A4)">
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-zinc-400">بازه مجاز: ۴۳۲ تا ۴۴۵ هرتز</p>
            <div className="mt-1 text-2xl font-extrabold text-emerald-400 tabular-nums">
              {toPersianDigits(a4Hz)} هرتز{' '}
              <span dir="ltr" className="font-mono text-sm text-zinc-400 font-medium">
                (A4)
              </span>
            </div>
          </div>

          {a4Hz !== DEFAULT_A4_HZ && (
            <button
              type="button"
              onClick={() => onA4Change(DEFAULT_A4_HZ)}
              className="min-h-[40px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>بازگشت به ۴۴۰</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3" dir="ltr">
          <button
            type="button"
            onClick={() => step(-1)}
            disabled={a4Hz <= MIN_A4_HZ}
            aria-label="کاهش یک هرتز"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#111317] border border-white/10 hover:bg-white/[0.06] disabled:opacity-40 flex items-center justify-center text-zinc-100 cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>

          <input
            type="range"
            min={MIN_A4_HZ}
            max={MAX_A4_HZ}
            step={1}
            value={a4Hz}
            onChange={(e) => onA4Change(Number(e.target.value))}
            className="studio-slider flex-1 h-10"
            aria-label="تنظیم فرکانس مرجع A4"
          />

          <button
            type="button"
            onClick={() => step(1)}
            disabled={a4Hz >= MAX_A4_HZ}
            aria-label="افزایش یک هرتز"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#111317] border border-white/10 hover:bg-white/[0.06] disabled:opacity-40 flex items-center justify-center text-zinc-100 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px] text-zinc-500 px-12" dir="ltr">
          <span>432 Hz</span>
          <span>440 Hz</span>
          <span>445 Hz</span>
        </div>
      </div>
    </BottomSheet>
  );
}

/* ==================== 3. SETTINGS MODAL ==================== */

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  chromaticScale: ChromaticScaleMode;
  onChromaticScaleChange: (scale: ChromaticScaleMode) => void;
  a4Hz: number;
  onA4Change: (hz: number) => void;
  rmsGate: number;
  onRmsGateChange: (val: number) => void;
  chimeEnabled: boolean;
  onToggleChime: () => void;
  micStatus: MicStatus;
  onToggleMic: () => void;
}

export function SettingsModal({
  open,
  onClose,
  chromaticScale,
  onChromaticScaleChange,
  a4Hz,
  onA4Change,
  rmsGate,
  onRmsGateChange,
  chimeEnabled,
  onToggleChime,
  micStatus,
  onToggleMic,
}: SettingsModalProps) {
  const isListening = micStatus === 'listening';

  return (
    <BottomSheet open={open} onClose={onClose} title="تنظیمات تیونر">
      <div className="flex flex-col gap-5">
        {/* Chromatic Detection System: 24-TET Persian vs 12-TET Standard */}
        <div className="flex flex-col gap-2.5">
          <div>
            <div className="text-sm font-bold text-zinc-100">
              سیستم تشخیص کروماتیک
            </div>
            <div className="text-xs text-zinc-400">
              پشتیبانی از ربع‌پرده ایرانی (سری و کرن) در حالت کروماتیک
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => onChromaticScaleChange('24tet')}
              className={`min-h-[46px] rounded-2xl px-3.5 py-2 flex items-center justify-between border text-right transition-all cursor-pointer ${
                chromaticScale === '24tet'
                  ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-100'
                  : 'bg-[#13161B] border-white/[0.07] text-zinc-300 hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-bold">
                  کروماتیک ایرانی / ربع‌پرده (۲۴ گام)
                </span>
                <AccidentalIcon
                  accidental="koron"
                  className="w-3.5 h-4 text-[#2EE6A8]"
                />
                <AccidentalIcon
                  accidental="sori"
                  className="w-3.5 h-4 text-[#2EE6A8]"
                />
              </div>
              {chromaticScale === '24tet' && (
                <Check className="w-4 h-4 text-emerald-400 stroke-[3] shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onChromaticScaleChange('12tet')}
              className={`min-h-[46px] rounded-2xl px-3.5 py-2 flex items-center justify-between border text-right transition-all cursor-pointer ${
                chromaticScale === '12tet'
                  ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-100'
                  : 'bg-[#13161B] border-white/[0.07] text-zinc-300 hover:bg-white/[0.04]'
              }`}
            >
              <span className="text-xs sm:text-sm font-bold">
                کروماتیک استاندارد (۱۲ گام)
              </span>
              {chromaticScale === '12tet' && (
                <Check className="w-4 h-4 text-emerald-400 stroke-[3] shrink-0" />
              )}
            </button>
          </div>
        </div>

        <div className="h-px bg-white/[0.07]" />

        {/* Mic Control */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-zinc-100">وضعیت میکروفون</div>
            <div className="text-xs text-zinc-400">
              {isListening ? 'میکروفون در حال دریافت صدای زنده است' : 'میکروفون متوقف است'}
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleMic}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              isListening
                ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-white/10'
                : 'bg-emerald-500 hover:bg-emerald-400 text-[#0B1210]'
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="w-4 h-4" />
                <span>توقف</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                <span>شروع</span>
              </>
            )}
          </button>
        </div>

        <div className="h-px bg-white/[0.07]" />

        {/* A4 Calibration Slider */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-zinc-100">کالیبراسیون A4</span>
            <span className="text-sm font-bold text-emerald-400 tabular-nums">
              {toPersianDigits(a4Hz)} هرتز
            </span>
          </div>
          <div className="flex items-center gap-3" dir="ltr">
            <input
              type="range"
              min={MIN_A4_HZ}
              max={MAX_A4_HZ}
              step={1}
              value={a4Hz}
              onChange={(e) => onA4Change(Number(e.target.value))}
              className="studio-slider flex-1 h-9"
              aria-label="کالیبراسیون A4"
            />
            {a4Hz !== DEFAULT_A4_HZ && (
              <button
                type="button"
                onClick={() => onA4Change(DEFAULT_A4_HZ)}
                className="min-h-[34px] px-2.5 rounded-lg bg-white/[0.06] text-xs text-zinc-300 cursor-pointer"
              >
                440
              </button>
            )}
          </div>
        </div>

        <div className="h-px bg-white/[0.07]" />

        {/* RMS Noise Gate Threshold */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-sm font-bold text-zinc-100 block">
                آستانه فیلتر نویز (RMS Gate)
              </span>
              <span className="text-xs text-zinc-400">
                حذف صدای محیط برای جلوگیری از لرزش عقربه
              </span>
            </div>
            <span dir="ltr" className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
              {rmsGate.toFixed(3)}
            </span>
          </div>
          <div className="flex items-center gap-3" dir="ltr">
            <input
              type="range"
              min={0.006}
              max={0.032}
              step={0.001}
              value={rmsGate}
              onChange={(e) => onRmsGateChange(Number(e.target.value))}
              className="studio-slider flex-1 h-9"
              aria-label="آستانه فیلتر نویز"
            />
            {Math.abs(rmsGate - DEFAULT_RMS_GATE) > 0.0005 && (
              <button
                type="button"
                onClick={() => onRmsGateChange(DEFAULT_RMS_GATE)}
                className="min-h-[34px] px-2.5 rounded-lg bg-white/[0.06] text-xs text-zinc-300 cursor-pointer"
              >
                0.015
              </button>
            )}
          </div>
        </div>

        <div className="h-px bg-white/[0.07]" />

        {/* Chime Toggle */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-zinc-100">صدای زنگ تایید کوک</div>
            <div className="text-xs text-zinc-400">
              پخش صدای ملایم هنگام تثبیت کوک در بازه ±۴ سنت
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleChime}
            aria-pressed={chimeEnabled}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              chimeEnabled
                ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                : 'bg-[#111317] border-white/10 text-zinc-400'
            }`}
          >
            {chimeEnabled ? (
              <>
                <Volume2 className="w-4 h-4" />
                <span>روشن</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4" />
                <span>خاموش</span>
              </>
            )}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}

/* ==================== 4. MANUAL STRING CUSTOMIZATION MODAL ==================== */

interface StringEditorModalProps {
  stringDef: StringNoteDef | null;
  a4Hz: number;
  onClose: () => void;
  onApply: (updated: StringNoteDef) => void;
  onResetToPreset: (stringNumber: 4 | 3 | 2 | 1) => void;
  onPreviewTone: (quarterStep: number) => void;
}

const OCTAVE_CHOICES = [3, 4, 5] as const;
const ACCIDENTAL_CHOICES: AccidentalType[] = [
  'natural',
  'sori',
  'koron',
  'sharp',
  'flat',
];

export function StringEditorModal({
  stringDef,
  a4Hz,
  onClose,
  onApply,
  onResetToPreset,
  onPreviewTone,
}: StringEditorModalProps) {
  const [baseNote, setBaseNote] = useState<BaseNoteKey>('A');
  const [octave, setOctave] = useState<number>(4);
  const [accidental, setAccidental] = useState<AccidentalType>('natural');

  useEffect(() => {
    if (stringDef) {
      setBaseNote(stringDef.baseNote);
      setOctave(stringDef.octave);
      setAccidental(stringDef.accidental);
    }
  }, [stringDef]);

  if (!stringDef) return null;

  const candidate = buildStringNoteDef(
    stringDef.stringNumber,
    baseNote,
    octave,
    accidental,
    true
  );
  const previewFreq = quarterStepToFrequency(candidate.quarterStep, a4Hz);

  return (
    <BottomSheet
      open={true}
      onClose={onClose}
      title={`تنظیم دلخواه سیم ${toPersianDigits(stringDef.stringNumber)}`}
    >
      <div className="flex flex-col gap-4">
        {/* Live Preview Summary */}
        <div className="rounded-2xl bg-[#111317] border border-white/[0.08] px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-extrabold text-white">
                {candidate.persianNoteWithOctave}
              </span>
              {candidate.accidental !== 'natural' && (
                <AccidentalIcon
                  accidental={candidate.accidental}
                  className="w-5 h-6 text-[#2EE6A8]"
                />
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400">
              <span dir="ltr" className="font-mono">
                {candidate.englishName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-semibold tabular-nums">
                {toPersianDigits(previewFreq.toFixed(1))} هرتز
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onPreviewTone(candidate.quarterStep)}
            className="min-h-[42px] px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Volume2 className="w-4 h-4" />
            <span>شنیدن صدا</span>
          </button>
        </div>

        {/* Base Note Picker (دو تا سی) */}
        <div>
          <span className="text-xs font-bold text-zinc-400 block mb-2">نت پایه</span>
          <div className="grid grid-cols-7 gap-1.5">
            {BASE_NOTES.map((note) => {
              const selected = note.key === baseNote;
              return (
                <button
                  key={note.key}
                  type="button"
                  onClick={() => setBaseNote(note.key)}
                  className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center border transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#21C993] border-emerald-300 text-[#08130F] font-extrabold'
                      : 'bg-[#13161B] border-white/[0.08] text-zinc-200 hover:bg-white/[0.06] font-semibold'
                  }`}
                >
                  <span className="text-sm leading-none">{note.persian}</span>
                  <span
                    dir="ltr"
                    className={`font-mono text-[10px] mt-0.5 ${
                      selected ? 'text-[#08130F]/75' : 'text-zinc-500'
                    }`}
                  >
                    {note.key}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Octave Picker (۳ تا ۵) */}
        <div>
          <span className="text-xs font-bold text-zinc-400 block mb-2">اکتاو</span>
          <div className="grid grid-cols-3 gap-2">
            {OCTAVE_CHOICES.map((oct) => {
              const selected = oct === octave;
              return (
                <button
                  key={oct}
                  type="button"
                  onClick={() => setOctave(oct)}
                  className={`min-h-[44px] rounded-xl border text-sm font-bold transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#21C993] border-emerald-300 text-[#08130F]'
                      : 'bg-[#13161B] border-white/[0.08] text-zinc-200 hover:bg-white/[0.06]'
                  }`}
                >
                  اکتاو {toPersianDigits(oct)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Accidental Picker (بکار / سری / کرن / دیز / بمل) */}
        <div>
          <span className="text-xs font-bold text-zinc-400 block mb-2">
            علامت عرضی (ربع‌پرده و نیم‌پرده)
          </span>
          <div className="grid grid-cols-5 gap-1.5">
            {ACCIDENTAL_CHOICES.map((acc) => {
              const meta = ACCIDENTAL_META[acc];
              const selected = acc === accidental;
              return (
                <button
                  key={acc}
                  type="button"
                  onClick={() => setAccidental(acc)}
                  className={`min-h-[56px] rounded-xl px-1 py-1.5 flex flex-col items-center justify-center gap-1 border transition-all cursor-pointer ${
                    selected
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.25)]'
                      : 'bg-[#13161B] border-white/[0.08] text-zinc-300 hover:bg-white/[0.06]'
                  }`}
                >
                  {acc === 'natural' ? (
                    <span className="text-xs font-bold text-zinc-400 leading-none h-5 flex items-center">
                      ♮
                    </span>
                  ) : (
                    <AccidentalIcon
                      accidental={acc}
                      className={`w-4 h-5 ${
                        selected ? 'text-[#2EE6A8]' : 'text-zinc-300'
                      }`}
                    />
                  )}
                  <span className="text-[11px] font-bold leading-none">
                    {meta.persianLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-1 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              onApply(candidate);
              onPreviewTone(candidate.quarterStep);
              onClose();
            }}
            className="flex-1 min-h-[48px] rounded-2xl bg-[#1EC68E] hover:bg-[#25D69B] active:scale-[0.98] text-[#08130F] text-sm font-extrabold transition-all cursor-pointer"
          >
            اعمال و ذخیره نت سیم
          </button>

          {stringDef.isCustom && (
            <button
              type="button"
              onClick={() => {
                onResetToPreset(stringDef.stringNumber);
                onClose();
              }}
              className="min-h-[48px] px-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              title="بازگشت به نت پیش‌فرض کوک"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>پیش‌فرض</span>
            </button>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

/* ==================== 5. MIC PERMISSION PROMPT OVERLAY ==================== */

interface MicPermissionOverlayProps {
  open: boolean;
  micStatus: MicStatus;
  errorMessage: string | null;
  onStartMic: () => void;
  onDismiss: () => void;
}

export function MicPermissionOverlay({
  open,
  micStatus,
  errorMessage,
  onStartMic,
  onDismiss,
}: MicPermissionOverlayProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="شروع میکروفون و مجوز دسترسی"
    >
      <div className="w-full max-w-[380px] rounded-3xl bg-[#1A1D23] border border-emerald-500/25 shadow-2xl p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 mx-auto flex items-center justify-center text-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.25)]">
          {errorMessage ? (
            <AlertCircle className="w-8 h-8 text-red-400" />
          ) : (
            <Mic className="w-8 h-8" />
          )}
        </div>

        <h2 className="mt-4 text-lg font-extrabold text-white">
          شروع میکروفون / مجوز دسترسی
        </h2>

        <p className="mt-2 text-xs sm:text-sm text-zinc-300 leading-relaxed">
          {errorMessage
            ? errorMessage
            : 'برای تشخیص دقیق صدای سیم‌های کمانچه (شامل ربع‌پرده‌های سری و کرن) با الگوریتم YIN، اجازه دسترسی به میکروفون دستگاه را تایید کنید.'}
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onStartMic}
            disabled={micStatus === 'requesting'}
            className="w-full min-h-[48px] rounded-2xl bg-[#1DC992] hover:bg-[#23D99F] active:scale-[0.98] text-[#08130F] text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(16,185,129,0.3)] transition-all cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span>
              {micStatus === 'requesting'
                ? 'در حال دریافت مجوز...'
                : 'فعال‌سازی میکروفون'}
            </span>
          </button>

          <button
            type="button"
            onClick={onDismiss}
            className="w-full min-h-[44px] rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-zinc-300 transition-colors cursor-pointer"
          >
            ادامه با صدای مرجع (بدون میکروفون)
          </button>
        </div>
      </div>
    </div>
  );
}
