import { useMemo, useState } from 'react';
import {
  SlidersHorizontal,
  Gift,
  Check,
  AlertCircle,
  RotateCcw,
  Maximize2,
  Trophy,
  Sparkles,
} from 'lucide-react';
import type { DrawConfig, WinnerRecord } from '../types';
import {
  MAX_RANGE_SIZE,
  computeDigitCount,
  formatSlotNumber,
  getRangeStats,
} from '../utils/numberUtils';

interface SettingsViewProps {
  config: DrawConfig;
  winners: WinnerRecord[];
  onSaveConfig: (nextConfig: DrawConfig) => Promise<void>;
  onResetWinners: () => Promise<void>;
  onGoToSlot: () => void;
  onGoToWinners: () => void;
}

export function SettingsView({
  config,
  winners,
  onSaveConfig,
  onResetWinners,
  onGoToSlot,
  onGoToWinners,
}: SettingsViewProps) {
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [draftStart, setDraftStart] = useState<string>('');
  const [draftEnd, setDraftEnd] = useState<string>('');
  const [draftPadDigits, setDraftPadDigits] = useState<boolean>(config.padDigits);
  const [draftPrize, setDraftPrize] = useState<string>('');

  const [error, setError] = useState<string>('');
  const [savedFlash, setSavedFlash] = useState<boolean>(false);

  const startInput = isEditing
    ? draftStart
    : formatSlotNumber(config.startNumber, config.digitCount, config.padDigits);
  const endInput = isEditing
    ? draftEnd
    : formatSlotNumber(config.endNumber, config.digitCount, config.padDigits);
  const padDigitsInput = isEditing ? draftPadDigits : config.padDigits;
  const prizeInput = isEditing ? draftPrize : config.prizeLabel ?? '';

  const beginEdit = () => {
    if (!isEditing) {
      setDraftStart(
        formatSlotNumber(config.startNumber, config.digitCount, config.padDigits)
      );
      setDraftEnd(
        formatSlotNumber(config.endNumber, config.digitCount, config.padDigits)
      );
      setDraftPadDigits(config.padDigits);
      setDraftPrize(config.prizeLabel ?? '');
      setIsEditing(true);
    }
  };

  const stats = useMemo(() => getRangeStats(config, winners), [config, winners]);

  const applyAndSave = async (goToStage: boolean) => {
    setError('');
    const cleanStart = startInput.trim();
    const cleanEnd = endInput.trim();

    if (!/^\d+$/.test(cleanStart) || !/^\d+$/.test(cleanEnd)) {
      setError('กรุณากรอกเฉพาะตัวเลขจำนวนเต็ม (เช่น 1 - 100)');
      return;
    }

    const parsedStart = parseInt(cleanStart, 10);
    const parsedEnd = parseInt(cleanEnd, 10);

    if (parsedStart > parsedEnd) {
      setError('เลขแรกต้องน้อยกว่าหรือเท่ากับเลขสุดท้าย');
      return;
    }

    const total = parsedEnd - parsedStart + 1;
    if (total > MAX_RANGE_SIZE) {
      setError(
        `ช่วงตัวเลขกว้างเกินไป (สูงสุด ${MAX_RANGE_SIZE.toLocaleString()} หมายเลข)`
      );
      return;
    }

    const digitCount = computeDigitCount(
      parsedStart,
      parsedEnd,
      padDigitsInput ? cleanStart : undefined,
      padDigitsInput ? cleanEnd : undefined
    );

    const nextConfig: DrawConfig = {
      startNumber: parsedStart,
      endNumber: parsedEnd,
      padDigits: padDigitsInput,
      digitCount,
      prizeLabel: prizeInput.trim(),
      updatedAt: new Date().toISOString(),
    };

    await onSaveConfig(nextConfig);
    setIsEditing(false);
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 2200);

    if (goToStage) {
      onGoToSlot();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await applyAndSave(false);
  };

  const handleResetAll = async () => {
    if (winners.length === 0) return;
    if (
      !window.confirm(
        `ต้องการล้างเลขที่ถูกรางวัลทั้งหมด (${winners.length} เลข) เพื่อเริ่มสุ่มใหม่หรือไม่?`
      )
    ) {
      return;
    }
    await onResetWinners();
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 pb-14 space-y-6">
      <div className="rounded-3xl bg-[#0a2313]/90 border border-[#d0ad6b]/35 p-6 sm:p-8 shadow-2xl backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#d0ad6b]/15 border border-[#d0ad6b]/35 flex items-center justify-center text-[#d0ad6b]">
              <SlidersHorizontal size={22} />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                ตั้งค่า Lucky Slot Machine
              </h2>
              <p className="text-xs sm:text-sm text-[#ebd39f]/70">
                กำหนดช่วงหมายเลขและชื่อรางวัล หน้าจอหลักจะแสดงเฉพาะตู้สล็อตแบบเต็มจอ
              </p>
            </div>
          </div>

          {savedFlash && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-3 py-1.5 rounded-full">
              <Check size={14} /> บันทึกการตั้งค่าแล้ว
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Number Range */}
          <div className="rounded-2xl bg-[#07180d]/85 border border-[#1d5b33]/70 p-4 sm:p-5 space-y-4">
            <div className="text-sm font-bold text-[#ebd39f]">
              ช่วงตัวเลขสำหรับสุ่ม (เลขแรก - เลขสุดท้าย)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  เลขแรก (เริ่มต้น)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={startInput}
                  onFocus={beginEdit}
                  onChange={(e) => {
                    beginEdit();
                    setDraftStart(e.target.value.replace(/\D/g, ''));
                  }}
                  placeholder="เช่น 001"
                  className="w-full px-4 py-3 rounded-xl bg-[#0b2715] border border-[#1d5b33] text-white font-mono text-2xl font-black tracking-wider focus:outline-none focus:ring-2 focus:ring-[#d0ad6b] focus:border-transparent"
                />
              </div>

              <div className="hidden sm:flex sm:col-span-1 items-center justify-center pb-3 text-[#d0ad6b]/60 font-black text-2xl">
                —
              </div>

              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  เลขสุดท้าย (สิ้นสุด)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={endInput}
                  onFocus={beginEdit}
                  onChange={(e) => {
                    beginEdit();
                    setDraftEnd(e.target.value.replace(/\D/g, ''));
                  }}
                  placeholder="เช่น 500"
                  className="w-full px-4 py-3 rounded-xl bg-[#0b2715] border border-[#1d5b33] text-white font-mono text-2xl font-black tracking-wider focus:outline-none focus:ring-2 focus:ring-[#d0ad6b] focus:border-transparent"
                />
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs text-slate-300">ตัวอย่างช่วงเลข:</span>
              {[
                { s: '001', e: '100', pad: true },
                { s: '001', e: '300', pad: true },
                { s: '001', e: '500', pad: true },
                { s: '0001', e: '1000', pad: true },
              ].map((preset) => (
                <button
                  key={`${preset.s}-${preset.e}`}
                  type="button"
                  onClick={() => {
                    setIsEditing(true);
                    setDraftStart(preset.s);
                    setDraftEnd(preset.e);
                    setDraftPadDigits(preset.pad);
                    if (!isEditing) {
                      setDraftPrize(config.prizeLabel ?? '');
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#144124] hover:bg-[#1d5b33] text-[#ebd39f] text-xs font-mono border border-[#d0ad6b]/30 transition-colors"
                >
                  {preset.s} - {preset.e}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={padDigitsInput}
                onChange={(e) => {
                  beginEdit();
                  setDraftPadDigits(e.target.checked);
                }}
                className="w-4 h-4 rounded border-[#1d5b33] bg-[#0b2715] text-[#d0ad6b] focus:ring-[#d0ad6b]"
              />
              <span>แสดงเลข 0 นำหน้าให้ครบหลักบนวงล้อ (เช่น 001, 042)</span>
            </label>
          </div>

          {/* Prize Name */}
          <div className="rounded-2xl bg-[#07180d]/85 border border-[#1d5b33]/70 p-4 sm:p-5">
            <label className="block text-sm font-bold text-[#ebd39f] mb-2">
              ชื่อของรางวัลที่แสดงบนหน้าจอหลัก (ไม่บังคับ)
            </label>
            <div className="relative">
              <Gift
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#d0ad6b]"
              />
              <input
                type="text"
                value={prizeInput}
                onFocus={beginEdit}
                onChange={(e) => {
                  beginEdit();
                  setDraftPrize(e.target.value);
                }}
                placeholder="เช่น รางวัลที่ 1 • ทองคำ 1 บาท หรือเว้นว่างไว้"
                className="w-full pl-11 pr-4 py-3 rounded-xl bg-[#0b2715] border border-[#1d5b33] text-white text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-[#d0ad6b] focus:border-transparent"
              />
            </div>
            <p className="text-xs text-slate-300/80 mt-2">
              ระบบจะแสดงชื่อรางวัลนี้บนหน้าจอสล็อตและบันทึกลงในรายการผู้ถูกรางวัลแต่ละรอบ
            </p>
          </div>

          {error && (
            <div className="rounded-xl bg-red-950/60 border border-red-500/40 px-4 py-3 text-sm text-red-300 flex items-center gap-2">
              <AlertCircle size={18} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Save Buttons */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="submit"
              className="flex-1 py-3.5 px-5 rounded-xl bg-[#144124] hover:bg-[#1d5b33] text-white font-bold text-sm border border-[#d0ad6b]/35 transition-colors flex items-center justify-center gap-2"
            >
              <Check size={18} className="text-emerald-300" />
              <span>บันทึกการตั้งค่า</span>
            </button>
            <button
              type="button"
              onClick={() => applyAndSave(true)}
              className="flex-1 py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#ebd39f] to-[#d0ad6b] hover:brightness-110 text-[#092011] font-black text-sm shadow-lg transition-all flex items-center justify-center gap-2"
            >
              <Maximize2 size={18} />
              <span>บันทึก &amp; เปิดหน้าจอสุ่มรางวัล</span>
            </button>
          </div>
        </form>
      </div>

      {/* Current Stats & Reset Card */}
      <div className="rounded-3xl bg-[#0a2313]/90 border border-[#1d5b33]/70 p-6 shadow-xl backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Sparkles size={20} className="text-[#d0ad6b]" />
            <h3 className="text-base sm:text-lg font-bold text-white">
              สถานะการออกรางวัลปัจจุบัน
            </h3>
          </div>
          <button
            type="button"
            onClick={onGoToWinners}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#d0ad6b] hover:underline"
          >
            <Trophy size={14} /> ดู/เช็คเลขที่ถูกรางวัลทั้งหมด →
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center mb-5">
          <div className="rounded-xl bg-[#07180d]/85 border border-[#1d5b33]/60 py-3 px-2">
            <div className="text-xs text-slate-300">ช่วงเลขทั้งหมด</div>
            <div className="text-xl font-black text-white mt-0.5">
              {stats.total.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-[#07180d]/85 border border-[#d0ad6b]/35 py-3 px-2">
            <div className="text-xs text-[#ebd39f]/80">ถูกรางวัลแล้ว</div>
            <div className="text-xl font-black text-[#d0ad6b] mt-0.5">
              {winners.length.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-[#07180d]/85 border border-emerald-500/30 py-3 px-2">
            <div className="text-xs text-emerald-300/85">คงเหลือ</div>
            <div className="text-xl font-black text-emerald-300 mt-0.5">
              {stats.remainingCount.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#1d5b33]/60">
          <p className="text-xs text-slate-300/80">
            หากต้องการเริ่มสุ่มรอบใหม่ทั้งหมด สามารถล้างรายชื่อเลขที่ออกรางวัลแล้วได้ที่นี่
          </p>
          <button
            type="button"
            onClick={handleResetAll}
            disabled={winners.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-950/80 hover:bg-red-900 text-red-200 border border-red-800/60 text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <RotateCcw size={14} /> รีเซ็ตผลรางวัลทั้งหมด ({winners.length})
          </button>
        </div>
      </div>
    </div>
  );
}
