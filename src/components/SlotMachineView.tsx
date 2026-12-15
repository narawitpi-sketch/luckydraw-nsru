import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Confetti from 'react-confetti';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  RotateCcw,
  SlidersHorizontal,
  Check,
  Gift,
  SearchCheck,
  Hash,
  AlertCircle,
} from 'lucide-react';
import type { DrawConfig, WinnerRecord } from '../types';
import {
  MAX_RANGE_SIZE,
  computeDigitCount,
  formatSlotNumber,
  getRangeStats,
  pickRandomRemainingNumber,
  splitDigits,
} from '../utils/numberUtils';
import { playLeverSound, playReelTick, playWinFanfare } from '../utils/sound';
import { SlotReel } from './SlotReel';

interface SlotMachineViewProps {
  config: DrawConfig;
  winners: WinnerRecord[];
  onSaveConfig: (nextConfig: DrawConfig) => Promise<void>;
  onAddWinner: (winningNumber: number, prize?: string) => Promise<void>;
  onResetWinners: () => Promise<void>;
  onGoToWinners: () => void;
}

const BULB_COUNT = 16;

export function SlotMachineView({
  config,
  winners,
  onSaveConfig,
  onAddWinner,
  onResetWinners,
  onGoToWinners,
}: SlotMachineViewProps) {
  const [draftStart, setDraftStart] = useState<string>('');
  const [draftEnd, setDraftEnd] = useState<string>('');
  const [draftPadDigits, setDraftPadDigits] = useState<boolean>(config.padDigits);
  const [rangeError, setRangeError] = useState<string>('');
  const [rangeSavedFlash, setRangeSavedFlash] = useState<boolean>(false);
  const [isEditingRange, setIsEditingRange] = useState<boolean>(false);

  const startInput = isEditingRange
    ? draftStart
    : formatSlotNumber(config.startNumber, config.digitCount, config.padDigits);
  const endInput = isEditingRange
    ? draftEnd
    : formatSlotNumber(config.endNumber, config.digitCount, config.padDigits);
  const padDigitsInput = isEditingRange ? draftPadDigits : config.padDigits;

  const beginRangeEdit = () => {
    if (!isEditingRange) {
      setDraftStart(
        formatSlotNumber(config.startNumber, config.digitCount, config.padDigits)
      );
      setDraftEnd(
        formatSlotNumber(config.endNumber, config.digitCount, config.padDigits)
      );
      setDraftPadDigits(config.padDigits);
      setIsEditingRange(true);
    }
  };

  const [prizeLabel, setPrizeLabel] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [leverPulled, setLeverPulled] = useState<boolean>(false);
  const [spinId, setSpinId] = useState<number>(0);
  const [targetNumber, setTargetNumber] = useState<number>(config.startNumber);
  const [confirmedWinner, setConfirmedWinner] = useState<{
    number: number;
    formatted: string;
    prize?: string;
  } | null>(null);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [windowSize, setWindowSize] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1200,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const lockedReelsRef = useRef<Set<number>>(new Set());
  const pendingWinRef = useRef<{
    spinId: number;
    number: number;
    prize?: string;
  } | null>(null);
  const tickIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    const handleResize = () => {
      setWindowSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    return () => {
      if (tickIntervalRef.current !== null) {
        window.clearInterval(tickIntervalRef.current);
      }
    };
  }, []);

  const stats = useMemo(() => getRangeStats(config, winners), [config, winners]);

  const displayDigits = useMemo(() => {
    const numToDisplay =
      spinId === 0 && !isSpinning && confirmedWinner === null
        ? config.startNumber
        : targetNumber;
    return splitDigits(numToDisplay, config.digitCount, config.padDigits);
  }, [
    spinId,
    isSpinning,
    confirmedWinner,
    config.startNumber,
    config.digitCount,
    config.padDigits,
    targetNumber,
  ]);

  const stopTickLoop = useCallback(() => {
    if (tickIntervalRef.current !== null) {
      window.clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
  }, []);

  const handleApplyRange = async (e: React.FormEvent) => {
    e.preventDefault();
    setRangeError('');

    const cleanStart = startInput.trim();
    const cleanEnd = endInput.trim();

    if (!/^\d+$/.test(cleanStart) || !/^\d+$/.test(cleanEnd)) {
      setRangeError('กรุณากรอกเฉพาะตัวเลขจำนวนเต็ม (เช่น 1 - 100)');
      return;
    }

    const parsedStart = parseInt(cleanStart, 10);
    const parsedEnd = parseInt(cleanEnd, 10);

    if (parsedStart > parsedEnd) {
      setRangeError('เลขแรกต้องน้อยกว่าหรือเท่ากับเลขสุดท้าย');
      return;
    }

    const total = parsedEnd - parsedStart + 1;
    if (total > MAX_RANGE_SIZE) {
      setRangeError(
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
      updatedAt: new Date().toISOString(),
    };

    await onSaveConfig(nextConfig);
    setSpinId(0);
    setConfirmedWinner(null);
    setShowConfetti(false);
    setTargetNumber(parsedStart);
    setIsEditingRange(false);
    setRangeSavedFlash(true);
    window.setTimeout(() => setRangeSavedFlash(false), 2200);
  };

  const handleSpin = () => {
    if (isSpinning) return;

    const chosen = pickRandomRemainingNumber(
      config.startNumber,
      config.endNumber,
      stats.allWonSet
    );

    if (chosen === null) {
      return;
    }

    const nextSpinId = spinId + 1;
    const cleanPrize = prizeLabel.trim() || undefined;

    setLeverPulled(true);
    window.setTimeout(() => setLeverPulled(false), 450);

    playLeverSound(soundEnabled);
    stopTickLoop();
    if (soundEnabled) {
      tickIntervalRef.current = window.setInterval(() => {
        playReelTick(true);
      }, 95);
    }

    lockedReelsRef.current = new Set();
    pendingWinRef.current = {
      spinId: nextSpinId,
      number: chosen,
      prize: cleanPrize,
    };

    setShowConfetti(false);
    setConfirmedWinner(null);
    setIsSpinning(true);
    setTargetNumber(chosen);
    setSpinId(nextSpinId);
  };

  const handleReelLocked = useCallback(
    (reelIndex: number, completedSpinId: number) => {
      const pending = pendingWinRef.current;
      if (!pending || pending.spinId !== completedSpinId) return;

      lockedReelsRef.current.add(reelIndex);
      if (lockedReelsRef.current.size >= config.digitCount) {
        stopTickLoop();
        setIsSpinning(false);
        setShowConfetti(true);
        playWinFanfare(soundEnabled);

        const formatted = formatSlotNumber(
          pending.number,
          config.digitCount,
          config.padDigits
        );
        setConfirmedWinner({
          number: pending.number,
          formatted,
          prize: pending.prize,
        });

        onAddWinner(pending.number, pending.prize).catch((err) => {
          console.error('Failed to record winner:', err);
        });
      }
    },
    [
      config.digitCount,
      config.padDigits,
      onAddWinner,
      soundEnabled,
      stopTickLoop,
    ]
  );

  const handleResetAll = async () => {
    if (isSpinning || winners.length === 0) return;
    if (
      !window.confirm(
        `ต้องการล้างรายชื่อเลขที่ถูกรางวัลทั้งหมด (${winners.length} เลข) เพื่อเริ่มสุ่มใหม่หรือไม่?`
      )
    ) {
      return;
    }
    await onResetWinners();
    setConfirmedWinner(null);
    setShowConfetti(false);
    setSpinId(0);
    setTargetNumber(config.startNumber);
  };

  const recentWinners = useMemo(() => winners.slice(0, 8), [winners]);
  const progressPercent =
    stats.total > 0 ? Math.round((stats.wonInRangeCount / stats.total) * 100) : 0;

  return (
    <div className="w-full max-w-5xl mx-auto px-4 pb-12">
      {showConfetti && (
        <Confetti
          width={windowSize.width}
          height={windowSize.height}
          recycle={false}
          numberOfPieces={320}
          gravity={0.22}
          style={{ position: 'fixed', top: 0, left: 0, zIndex: 50, pointerEvents: 'none' }}
        />
      )}

      {/* Range Setup Card */}
      <div className="mb-6 rounded-2xl bg-slate-900/80 border border-yellow-500/25 backdrop-blur-md p-4 sm:p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-yellow-500/15 border border-yellow-400/30 flex items-center justify-center text-ny-gold">
              <SlidersHorizontal size={18} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                กำหนดช่วงตัวเลข (เลขแรก - เลขสุดท้าย)
              </h2>
              <p className="text-xs text-slate-400">
                ไม่ต้องลงทะเบียนข้อมูลส่วนตัว เลขที่ถูกรางวัลแล้วจะถูกตัดออกอัตโนมัติ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {rangeSavedFlash && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 rounded-full">
                <Check size={14} /> บันทึกช่วงเลขแล้ว
              </span>
            )}
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium transition-colors"
              title={soundEnabled ? 'ปิดเสียงเอฟเฟกต์' : 'เปิดเสียงเอฟเฟกต์'}
            >
              {soundEnabled ? <Volume2 size={15} className="text-ny-gold" /> : <VolumeX size={15} className="text-slate-400" />}
              <span>{soundEnabled ? 'เสียง: เปิด' : 'เสียง: ปิด'}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleApplyRange} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-300 mb-1">
              เลขแรก (เริ่มต้น)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={startInput}
              disabled={isSpinning}
              onFocus={beginRangeEdit}
              onChange={(e) => {
                beginRangeEdit();
                setDraftStart(e.target.value.replace(/\D/g, ''));
              }}
              placeholder="เช่น 001"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 text-white font-mono text-lg font-bold tracking-wider focus:outline-none focus:ring-2 focus:ring-ny-gold focus:border-transparent disabled:opacity-50"
            />
          </div>

          <div className="hidden md:flex md:col-span-1 items-center justify-center pb-2.5 text-slate-400 font-bold text-xl">
            —
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-300 mb-1">
              เลขสุดท้าย (สิ้นสุด)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={endInput}
              disabled={isSpinning}
              onFocus={beginRangeEdit}
              onChange={(e) => {
                beginRangeEdit();
                setDraftEnd(e.target.value.replace(/\D/g, ''));
              }}
              placeholder="เช่น 500"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 text-white font-mono text-lg font-bold tracking-wider focus:outline-none focus:ring-2 focus:ring-ny-gold focus:border-transparent disabled:opacity-50"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-300 mb-1">
              ชื่อรางวัลรอบนี้ (ไม่บังคับ)
            </label>
            <div className="relative">
              <Gift size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={prizeLabel}
                disabled={isSpinning}
                onChange={(e) => setPrizeLabel(e.target.value)}
                placeholder="เช่น รางวัลที่ 1"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 text-white text-sm focus:outline-none focus:ring-2 focus:ring-ny-gold focus:border-transparent disabled:opacity-50"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={isSpinning}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:brightness-110 text-slate-950 font-bold text-sm shadow-lg transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ตั้งค่าช่วงเลข
            </button>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={padDigitsInput}
              disabled={isSpinning}
              onChange={(e) => {
                beginRangeEdit();
                setDraftPadDigits(e.target.checked);
              }}
              className="rounded border-slate-600 bg-slate-950 text-ny-gold focus:ring-ny-gold"
            />
            <span>แสดงเลข 0 นำหน้าให้ครบหลักบนวงล้อ (เช่น 001)</span>
          </label>

          {rangeError && (
            <span className="inline-flex items-center gap-1.5 text-red-400 font-medium">
              <AlertCircle size={14} /> {rangeError}
            </span>
          )}
        </div>
      </div>

      {/* Main Lucky Slot Machine Cabinet */}
      <div className="relative flex items-center justify-center">
        <div className="relative w-full max-w-3xl">
          {/* Outer Arcade Cabinet */}
          <div className="relative rounded-[2rem] p-4 sm:p-6 bg-gradient-to-b from-red-700 via-red-800 to-red-950 border-4 border-ny-gold shadow-[0_20px_70px_rgba(0,0,0,0.65),0_0_40px_rgba(255,215,0,0.2)]">
            {/* Top Marquee Sign */}
            <div className="relative mx-auto max-w-md -mt-9 sm:-mt-11 mb-5 bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-500 rounded-2xl p-1 shadow-[0_8px_25px_rgba(234,179,8,0.45)]">
              <div className="bg-slate-950 rounded-xl px-5 py-2 text-center">
                <div className="text-[11px] sm:text-xs font-bold tracking-[0.25em] text-amber-300 uppercase">
                  NSRU LUCKY DRAW
                </div>
                <div className="text-xl sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-ny-gold to-amber-400">
                  ★ LUCKY SLOT MACHINE ★
                </div>
              </div>
            </div>

            {/* Chasing Lights Strip Top */}
            <div className="flex justify-between px-3 mb-3">
              {Array.from({ length: BULB_COUNT }).map((_, i) => (
                <span
                  key={`top-bulb-${i}`}
                  className={`w-2.5 h-2.5 rounded-full transition-all ${
                    isSpinning
                      ? i % 2 === 0
                        ? 'bg-yellow-300 shadow-[0_0_10px_#fde047] animate-ping'
                        : 'bg-amber-400 shadow-[0_0_8px_#fbbf24] animate-pulse'
                      : confirmedWinner
                      ? 'bg-yellow-200 shadow-[0_0_12px_#fef08a] animate-pulse'
                      : i % 2 === 0
                      ? 'bg-yellow-300/90 shadow-[0_0_6px_#fde047]'
                      : 'bg-amber-600/70'
                  }`}
                />
              ))}
            </div>

            {/* Inner Metallic Frame + Reels */}
            <div className="rounded-3xl bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 p-3 sm:p-5 border-2 border-yellow-500/60 shadow-inner">
              <div className="flex items-center justify-center gap-2 sm:gap-3.5">
                {displayDigits.map((digit, idx) => (
                  <SlotReel
                    key={`reel-${config.digitCount}-${idx}`}
                    reelIndex={idx}
                    totalReels={config.digitCount}
                    targetDigit={digit}
                    spinId={spinId}
                    isSpinning={isSpinning}
                    soundEnabled={soundEnabled}
                    onReelLocked={handleReelLocked}
                  />
                ))}
              </div>
            </div>

            {/* Chasing Lights Strip Bottom */}
            <div className="flex justify-between px-3 mt-3">
              {Array.from({ length: BULB_COUNT }).map((_, i) => (
                <span
                  key={`bot-bulb-${i}`}
                  className={`w-2.5 h-2.5 rounded-full transition-all ${
                    isSpinning
                      ? i % 2 === 1
                        ? 'bg-yellow-300 shadow-[0_0_10px_#fde047] animate-ping'
                        : 'bg-amber-400 shadow-[0_0_8px_#fbbf24] animate-pulse'
                      : confirmedWinner
                      ? 'bg-yellow-200 shadow-[0_0_12px_#fef08a] animate-pulse'
                      : i % 2 === 1
                      ? 'bg-yellow-300/90 shadow-[0_0_6px_#fde047]'
                      : 'bg-amber-600/70'
                  }`}
                />
              ))}
            </div>

            {/* Stats & Progress Inside Cabinet */}
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="bg-black/35 border border-white/10 rounded-xl px-3 py-2">
                <div className="text-[11px] text-red-200/80">ช่วงหมายเลข</div>
                <div className="text-sm sm:text-base font-bold font-mono text-white">
                  {formatSlotNumber(config.startNumber, config.digitCount, config.padDigits)} -{' '}
                  {formatSlotNumber(config.endNumber, config.digitCount, config.padDigits)}
                </div>
              </div>
              <div className="bg-black/35 border border-white/10 rounded-xl px-3 py-2">
                <div className="text-[11px] text-red-200/80">เลขทั้งหมด</div>
                <div className="text-sm sm:text-base font-bold text-white">
                  {stats.total.toLocaleString()}
                </div>
              </div>
              <div className="bg-black/35 border border-white/10 rounded-xl px-3 py-2">
                <div className="text-[11px] text-red-200/80">ออกแล้ว (ตัดออก)</div>
                <div className="text-sm sm:text-base font-bold text-amber-300">
                  {stats.wonInRangeCount.toLocaleString()}
                </div>
              </div>
              <div className="bg-black/35 border border-emerald-400/30 rounded-xl px-3 py-2">
                <div className="text-[11px] text-emerald-200/90">คงเหลือสุ่มได้</div>
                <div className="text-sm sm:text-base font-bold text-emerald-300">
                  {stats.remainingCount.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mt-3 px-1">
              <div className="h-2 w-full rounded-full bg-black/40 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Spin Button Area */}
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleSpin}
                disabled={isSpinning || stats.remainingCount === 0}
                className={`relative w-full sm:w-auto min-w-[260px] px-10 py-4 rounded-2xl text-xl sm:text-2xl font-black tracking-wide transition-all flex items-center justify-center gap-3 ${
                  stats.remainingCount === 0
                    ? 'bg-slate-700 text-slate-400 cursor-not-allowed border-b-4 border-slate-900'
                    : isSpinning
                    ? 'bg-amber-600 text-amber-100 cursor-wait border-b-4 border-amber-800 scale-[0.98]'
                    : 'bg-gradient-to-b from-yellow-300 via-ny-gold to-amber-500 text-slate-950 border-b-[6px] border-amber-800 shadow-[0_10px_30px_rgba(255,215,0,0.4)] hover:brightness-110 active:translate-y-1 active:border-b-2'
                }`}
              >
                <Sparkles size={24} className={isSpinning ? 'animate-spin' : ''} />
                <span>
                  {stats.remainingCount === 0
                    ? 'ออกรางวัลครบแล้ว!'
                    : isSpinning
                    ? 'กำลังสุ่มหมายเลข...'
                    : 'หมุนสล็อตสุ่มรางวัล!'}
                </span>
              </button>
            </div>
          </div>

          {/* Mechanical Slot Lever (Desktop/Tablet) */}
          <button
            type="button"
            onClick={handleSpin}
            disabled={isSpinning || stats.remainingCount === 0}
            aria-label="ดึงคันโยกสล็อต"
            title="คลิกเพื่อดึงคันโยกสุ่มรางวัล"
            className="hidden lg:flex flex-col items-center absolute -right-12 top-1/2 -translate-y-1/2 group disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {/* Base Socket */}
            <div className="w-7 h-16 bg-gradient-to-r from-slate-600 to-slate-800 rounded-r-xl border-2 border-slate-500 shadow-lg flex items-center justify-center">
              <div className="w-2 h-10 bg-slate-950 rounded-full" />
            </div>
            {/* Arm + Knob */}
            <motion.div
              animate={{
                rotateX: leverPulled ? 55 : 0,
                y: leverPulled ? 42 : -68,
              }}
              transition={{ type: 'spring', stiffness: 300, damping: 18 }}
              className="origin-bottom flex flex-col items-center -mt-10"
            >
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-red-400 via-red-600 to-red-800 border-2 border-yellow-300 shadow-[0_4px_15px_rgba(239,68,68,0.6)] group-hover:scale-110 transition-transform" />
              <div className="w-3 h-28 bg-gradient-to-r from-slate-300 via-white to-slate-400 rounded-b-full shadow" />
            </motion.div>
          </button>
        </div>
      </div>

      {/* Winner Celebration Banner */}
      <AnimatePresence>
        {confirmedWinner && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="mt-7 max-w-2xl mx-auto rounded-2xl bg-gradient-to-r from-amber-500/20 via-yellow-400/25 to-amber-500/20 border-2 border-ny-gold p-5 sm:p-6 text-center shadow-[0_0_40px_rgba(255,215,0,0.25)] backdrop-blur-md"
          >
            <div className="inline-flex items-center gap-2 text-ny-gold font-bold text-sm sm:text-base mb-2">
              <Trophy size={20} /> ขอแสดงความยินดี! หมายเลขผู้โชคดี <Trophy size={20} />
            </div>
            <div className="text-5xl sm:text-6xl font-black font-mono tracking-widest text-white drop-shadow-[0_4px_12px_rgba(255,215,0,0.5)]">
              {confirmedWinner.formatted}
            </div>
            {confirmedWinner.prize && (
              <div className="mt-2 inline-flex items-center gap-1.5 bg-ny-gold text-slate-950 font-bold text-sm px-4 py-1 rounded-full">
                <Gift size={15} /> {confirmedWinner.prize}
              </div>
            )}
            <p className="mt-2.5 text-xs text-slate-300">
              หมายเลข {confirmedWinner.formatted} ถูกบันทึกและตัดออกจากการสุ่มรอบถัดไปแล้ว
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Recent Winners & Quick Actions */}
      <div className="mt-8 rounded-2xl bg-slate-900/75 border border-slate-800 p-4 sm:p-5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Hash size={18} className="text-ny-gold" />
            <h3 className="font-bold text-white text-sm sm:text-base">
              เลขที่ถูกรางวัลล่าสุด ({winners.length} เลข)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {winners.length > 0 && (
              <button
                type="button"
                onClick={handleResetAll}
                disabled={isSpinning}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-950/70 hover:bg-red-900/80 text-red-200 border border-red-800/60 text-xs font-medium transition-colors disabled:opacity-50"
              >
                <RotateCcw size={14} /> รีเซ็ตผลทั้งหมด
              </button>
            )}
            <button
              type="button"
              onClick={onGoToWinners}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-ny-gold border border-yellow-500/30 text-xs font-bold transition-colors"
            >
              <SearchCheck size={15} /> ไปหน้าเช็คเลขที่ถูกรางวัลทั้งหมด
            </button>
          </div>
        </div>

        {recentWinners.length === 0 ? (
          <div className="text-center py-6 text-slate-400 text-sm">
            ยังไม่มีเลขที่ถูกรางวัล กด &ldquo;หมุนสล็อตสุ่มรางวัล!&rdquo; เพื่อเริ่มออกรางวัลแรก
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {recentWinners.map((w) => (
              <div
                key={w.id}
                className="rounded-xl bg-slate-950/80 border border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-[11px] text-slate-400">รอบที่ #{w.round}</div>
                  <div className="text-xl font-black font-mono text-ny-gold tracking-wider">
                    {w.formattedNumber}
                  </div>
                </div>
                {w.prize && (
                  <span className="text-[11px] bg-amber-500/15 text-amber-300 border border-amber-500/25 px-2 py-0.5 rounded-md truncate max-w-[90px]">
                    {w.prize}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
