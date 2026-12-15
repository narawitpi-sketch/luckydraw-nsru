import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Confetti from 'react-confetti';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Settings,
  Gift,
  Maximize2,
  Minimize2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { DrawConfig, WinnerRecord } from '../types';
import {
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
  isOnlineSynced: boolean;
  onAddWinner: (winningNumber: number, prize?: string) => Promise<void>;
  onGoToWinners: () => void;
  onGoToSettings: () => void;
}

const BULB_COUNT = 20;

export function SlotMachineView({
  config,
  winners,
  isOnlineSynced,
  onAddWinner,
  onGoToWinners,
  onGoToSettings,
}: SlotMachineViewProps) {
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [leverPulled, setLeverPulled] = useState<boolean>(false);
  const [spinId, setSpinId] = useState<number>(0);
  const [targetNumber, setTargetNumber] = useState<number>(config.startNumber);
  const [confirmedWinner, setConfirmedWinner] = useState<{
    number: number;
    formatted: string;
    prize?: string;
    round: number;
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
    round: number;
  } | null>(null);
  const tickIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    const handleResize = () => {
      setWindowSize({ width: window.innerWidth, height: window.innerHeight });
    };
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('resize', handleResize);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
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

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen is disallowed by browser context
    }
  };

  const handleSpin = useCallback(() => {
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
    const cleanPrize = config.prizeLabel?.trim() || undefined;
    const nextRound =
      winners.reduce((m, w) => Math.max(m, w.round), 0) + 1;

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
      round: nextRound,
    };

    setShowConfetti(false);
    setConfirmedWinner(null);
    setIsSpinning(true);
    setTargetNumber(chosen);
    setSpinId(nextSpinId);
  }, [
    isSpinning,
    config.startNumber,
    config.endNumber,
    config.prizeLabel,
    stats.allWonSet,
    spinId,
    winners,
    soundEnabled,
    stopTickLoop,
  ]);

  // Allow pressing Spacebar on stage to spin
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const active = document.activeElement;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.tagName === 'BUTTON')
      ) {
        return;
      }
      e.preventDefault();
      handleSpin();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSpin]);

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
          round: pending.round,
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

  const recentWinners = useMemo(() => winners.slice(0, 8), [winners]);
  const progressPercent =
    stats.total > 0 ? Math.round((stats.wonInRangeCount / stats.total) * 100) : 0;

  return (
    <div className="min-h-screen w-full flex flex-col justify-between px-3 sm:px-6 lg:px-10 py-3 sm:py-4 select-none">
      {showConfetti && (
        <Confetti
          width={windowSize.width}
          height={windowSize.height}
          recycle={false}
          numberOfPieces={380}
          gravity={0.22}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            zIndex: 50,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Minimal Floating Stage Top Bar */}
      <header className="w-full max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="inline-flex items-center gap-2.5 bg-slate-950/65 backdrop-blur-md border border-white/10 px-3 py-1.5 rounded-2xl text-xs sm:text-sm">
          <img
            src="/Lucky%20Slot.png"
            alt="Lucky Slot NSRU"
            className="w-7 h-7 rounded-lg bg-white p-0.5 object-contain shrink-0"
          />
          <span
            className={`inline-flex items-center gap-1 font-medium ${
              isOnlineSynced ? 'text-emerald-400' : 'text-slate-400'
            }`}
            title={isOnlineSynced ? 'ซิงค์ออนไลน์' : 'บันทึกในเครื่อง'}
          >
            {isOnlineSynced ? <Wifi size={14} /> : <WifiOff size={14} />}
          </span>
          <span className="text-slate-400">ช่วงเลข:</span>
          <span className="font-mono font-bold text-white">
            {formatSlotNumber(config.startNumber, config.digitCount, config.padDigits)}{' '}
            -{' '}
            {formatSlotNumber(config.endNumber, config.digitCount, config.padDigits)}
          </span>
          <span className="text-slate-600">|</span>
          <span className="text-emerald-300 font-bold">
            เหลือ {stats.remainingCount.toLocaleString()} /{' '}
            {stats.total.toLocaleString()}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGoToWinners}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-slate-950/75 hover:bg-slate-900 text-ny-gold border border-yellow-500/35 backdrop-blur-md text-xs sm:text-sm font-bold transition-all shadow-lg"
          >
            <Trophy size={16} />
            <span>เช็คเลขที่ถูกรางวัล</span>
            <span className="px-2 py-0.5 rounded-full bg-ny-gold text-slate-950 text-[11px] font-black">
              {winners.length}
            </span>
          </button>

          <button
            type="button"
            onClick={onGoToSettings}
            disabled={isSpinning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-slate-950/75 hover:bg-slate-900 text-slate-200 border border-white/15 backdrop-blur-md text-xs sm:text-sm font-semibold transition-all shadow-lg disabled:opacity-40"
          >
            <Settings size={16} />
            <span>ตั้งค่า</span>
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className="p-2 sm:px-3 sm:py-2 rounded-2xl bg-slate-950/75 hover:bg-slate-900 text-slate-200 border border-white/15 backdrop-blur-md text-xs sm:text-sm font-semibold transition-all shadow-lg inline-flex items-center gap-1.5"
            title={soundEnabled ? 'ปิดเสียง' : 'เปิดเสียง'}
          >
            {soundEnabled ? (
              <Volume2 size={16} className="text-ny-gold" />
            ) : (
              <VolumeX size={16} className="text-slate-400" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 sm:px-3 sm:py-2 rounded-2xl bg-slate-950/75 hover:bg-slate-900 text-slate-200 border border-white/15 backdrop-blur-md text-xs sm:text-sm font-semibold transition-all shadow-lg inline-flex items-center gap-1.5"
            title={isFullscreen ? 'ออกจากโหมดเต็มจอ' : 'แสดงเต็มจอ'}
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            <span className="hidden md:inline">
              {isFullscreen ? 'ย่อจอ' : 'เต็มจอ'}
            </span>
          </button>
        </div>
      </header>

      {/* Center Stage: Giant Lucky Slot Machine */}
      <main className="flex-1 flex flex-col items-center justify-center w-full max-w-6xl mx-auto py-4 sm:py-6">
        {/* Optional Prize Label Pill */}
        {config.prizeLabel && (
          <div className="mb-5 sm:mb-6 inline-flex items-center gap-2.5 px-6 py-2 rounded-full bg-gradient-to-r from-amber-500/20 via-yellow-400/25 to-amber-500/20 border border-ny-gold/60 text-yellow-200 text-base sm:text-xl font-bold shadow-[0_0_25px_rgba(255,215,0,0.2)]">
            <Gift size={22} className="text-ny-gold" />
            <span>{config.prizeLabel}</span>
          </div>
        )}

        <div className="relative w-full max-w-5xl lg:pr-10">
          {/* Outer Arcade Cabinet */}
          <div className="relative rounded-[2.25rem] sm:rounded-[2.75rem] p-4 sm:p-7 lg:p-8 bg-gradient-to-b from-red-700 via-red-800 to-red-950 border-[5px] border-ny-gold shadow-[0_25px_90px_rgba(0,0,0,0.75),0_0_60px_rgba(255,215,0,0.22)]">
            {/* Top Marquee Sign */}
            <div className="relative mx-auto w-fit max-w-full -mt-10 sm:-mt-14 mb-5 bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-500 rounded-2xl p-1 shadow-[0_8px_30px_rgba(234,179,8,0.5)]">
              <div className="bg-slate-950 rounded-xl px-4 sm:px-8 py-2.5 flex items-center justify-center gap-2 sm:gap-3 whitespace-nowrap">
                <span className="text-ny-gold text-base sm:text-2xl lg:text-3xl shrink-0">★</span>
                <span className="text-base sm:text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-ny-gold to-amber-400">
                  HAPPY NEW YEAR NSRU
                </span>
                <span className="text-ny-gold text-base sm:text-2xl lg:text-3xl shrink-0">★</span>
              </div>
            </div>

            {/* Chasing Lights Top */}
            <div className="flex justify-between px-3 sm:px-6 mb-3 sm:mb-4">
              {Array.from({ length: BULB_COUNT }).map((_, i) => (
                <span
                  key={`top-bulb-${i}`}
                  className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full transition-all ${
                    isSpinning
                      ? i % 2 === 0
                        ? 'bg-yellow-300 shadow-[0_0_12px_#fde047] animate-ping'
                        : 'bg-amber-400 shadow-[0_0_10px_#fbbf24] animate-pulse'
                      : confirmedWinner
                      ? 'bg-yellow-200 shadow-[0_0_14px_#fef08a] animate-pulse'
                      : i % 2 === 0
                      ? 'bg-yellow-300/90 shadow-[0_0_8px_#fde047]'
                      : 'bg-amber-600/70'
                  }`}
                />
              ))}
            </div>

            {/* Inner Metallic Frame + Giant Reels */}
            <div className="rounded-3xl bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 p-3 sm:p-6 lg:p-7 border-2 border-yellow-500/60 shadow-inner">
              <div className="flex items-center justify-center gap-2.5 sm:gap-5 lg:gap-6">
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

            {/* Chasing Lights Bottom */}
            <div className="flex justify-between px-3 sm:px-6 mt-3 sm:mt-4">
              {Array.from({ length: BULB_COUNT }).map((_, i) => (
                <span
                  key={`bot-bulb-${i}`}
                  className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full transition-all ${
                    isSpinning
                      ? i % 2 === 1
                        ? 'bg-yellow-300 shadow-[0_0_12px_#fde047] animate-ping'
                        : 'bg-amber-400 shadow-[0_0_10px_#fbbf24] animate-pulse'
                      : confirmedWinner
                      ? 'bg-yellow-200 shadow-[0_0_14px_#fef08a] animate-pulse'
                      : i % 2 === 1
                      ? 'bg-yellow-300/90 shadow-[0_0_8px_#fde047]'
                      : 'bg-amber-600/70'
                  }`}
                />
              ))}
            </div>

            {/* Progress + Big Stats Strip */}
            <div className="mt-5 flex flex-wrap items-center justify-center sm:justify-between gap-3 px-2">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm font-bold">
                <span className="bg-black/40 border border-white/10 px-3.5 py-1.5 rounded-full text-slate-200">
                  ทั้งหมด {stats.total.toLocaleString()} เลข
                </span>
                <span className="bg-black/40 border border-amber-400/25 px-3.5 py-1.5 rounded-full text-amber-300">
                  ออกแล้ว {stats.wonInRangeCount.toLocaleString()} เลข
                </span>
                <span className="bg-emerald-950/60 border border-emerald-400/35 px-3.5 py-1.5 rounded-full text-emerald-300">
                  คงเหลือ {stats.remainingCount.toLocaleString()} เลข
                </span>
              </div>

              <div className="w-full sm:w-48 h-2.5 rounded-full bg-black/45 overflow-hidden border border-white/10">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Spin Button */}
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={handleSpin}
                disabled={isSpinning || stats.remainingCount === 0}
                className={`relative w-full sm:w-auto min-w-[300px] sm:min-w-[380px] px-12 py-4 sm:py-5 rounded-2xl text-2xl sm:text-3xl font-black tracking-wide transition-all flex items-center justify-center gap-3 ${
                  stats.remainingCount === 0
                    ? 'bg-slate-700 text-slate-400 cursor-not-allowed border-b-4 border-slate-900'
                    : isSpinning
                    ? 'bg-amber-600 text-amber-100 cursor-wait border-b-4 border-amber-800 scale-[0.98]'
                    : 'bg-gradient-to-b from-yellow-300 via-ny-gold to-amber-500 text-slate-950 border-b-[6px] border-amber-800 shadow-[0_12px_35px_rgba(255,215,0,0.45)] hover:brightness-110 active:translate-y-1 active:border-b-2'
                }`}
              >
                <Sparkles size={28} className={isSpinning ? 'animate-spin' : ''} />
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

          {/* Mechanical Slot Lever (Desktop/Projector) */}
          <button
            type="button"
            onClick={handleSpin}
            disabled={isSpinning || stats.remainingCount === 0}
            aria-label="ดึงคันโยกสล็อต"
            title="คลิกเพื่อดึงคันโยกสุ่มรางวัล (หรือกด Spacebar)"
            className="hidden lg:flex flex-col items-center absolute -right-4 top-1/2 -translate-y-1/2 group disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <div className="w-8 h-20 bg-gradient-to-r from-slate-600 to-slate-800 rounded-r-xl border-2 border-slate-500 shadow-lg flex items-center justify-center">
              <div className="w-2.5 h-12 bg-slate-950 rounded-full" />
            </div>
            <motion.div
              animate={{
                rotateX: leverPulled ? 55 : 0,
                y: leverPulled ? 48 : -82,
              }}
              transition={{ type: 'spring', stiffness: 300, damping: 18 }}
              className="origin-bottom flex flex-col items-center -mt-12"
            >
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-red-400 via-red-600 to-red-800 border-2 border-yellow-300 shadow-[0_4px_18px_rgba(239,68,68,0.7)] group-hover:scale-110 transition-transform" />
              <div className="w-3.5 h-32 bg-gradient-to-r from-slate-300 via-white to-slate-400 rounded-b-full shadow" />
            </motion.div>
          </button>
        </div>

        {/* Big Screen Winner Announcement */}
        <AnimatePresence>
          {confirmedWinner && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="mt-5 w-full max-w-3xl rounded-2xl bg-gradient-to-r from-amber-500/25 via-yellow-400/30 to-amber-500/25 border-2 border-ny-gold px-6 py-4 shadow-[0_0_45px_rgba(255,215,0,0.3)] backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 text-center sm:text-left">
                <Trophy size={34} className="text-ny-gold shrink-0 hidden sm:block" />
                <div>
                  <div className="text-sm sm:text-base font-bold text-ny-gold">
                    🎉 ยินดีด้วย! หมายเลขผู้โชคดีรอบที่ #{confirmedWinner.round}
                  </div>
                  {confirmedWinner.prize && (
                    <div className="mt-1 inline-flex items-center gap-1.5 bg-ny-gold text-slate-950 font-extrabold text-xs sm:text-sm px-3 py-0.5 rounded-full">
                      <Gift size={14} /> {confirmedWinner.prize}
                    </div>
                  )}
                  <div className="text-xs text-slate-300 mt-1">
                    หมายเลขนี้ถูกตัดออกจากการสุ่มรอบถัดไปแล้ว
                  </div>
                </div>
              </div>

              <div className="text-5xl sm:text-6xl font-black font-mono tracking-widest text-white bg-slate-950/80 px-6 py-2 rounded-2xl border border-yellow-400/50 shadow-inner">
                {confirmedWinner.formatted}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Compact Recent Winners Ticker */}
      <footer className="w-full max-w-7xl mx-auto z-20">
        <div className="rounded-2xl bg-slate-950/70 border border-white/10 backdrop-blur-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              ออกรางวัลล่าสุด:
            </span>
            {recentWinners.length === 0 ? (
              <span className="text-xs text-slate-500">
                ยังไม่มีเลขที่ออกรางวัล (กดปุ่มหรือ Spacebar เพื่อหมุน)
              </span>
            ) : (
              recentWinners.map((w) => (
                <span
                  key={w.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-yellow-500/30 text-xs"
                >
                  <span className="text-slate-400">#{w.round}</span>
                  <span className="font-mono font-black text-ny-gold text-sm">
                    {w.formattedNumber}
                  </span>
                </span>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={onGoToWinners}
            className="text-xs font-bold text-ny-gold hover:underline shrink-0"
          >
            ดูทั้งหมด ({winners.length}) →
          </button>
        </div>
      </footer>
    </div>
  );
}
