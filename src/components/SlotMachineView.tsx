import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Confetti from 'react-confetti';
import { motion } from 'framer-motion';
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
  const [hasConfirmedWin, setHasConfirmedWin] = useState<boolean>(false);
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
      spinId === 0 && !isSpinning && !hasConfirmedWin
        ? config.startNumber
        : targetNumber;
    return splitDigits(numToDisplay, config.digitCount, config.padDigits);
  }, [
    spinId,
    isSpinning,
    hasConfirmedWin,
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
    window.setTimeout(() => setLeverPulled(false), 700);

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
    setHasConfirmedWin(false);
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
        setHasConfirmedWin(true);
        playWinFanfare(soundEnabled);

        onAddWinner(pending.number, pending.prize).catch((err) => {
          console.error('Failed to record winner:', err);
        });
      }
    },
    [config.digitCount, onAddWinner, soundEnabled, stopTickLoop]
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
          colors={['#d0ad6b', '#ebd39f', '#144124', '#226b3c', '#ffffff']}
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
        <div className="inline-flex items-center gap-2.5 bg-[#092011]/80 backdrop-blur-md border border-[#d0ad6b]/25 px-3 py-1.5 rounded-2xl text-xs sm:text-sm">
          <img
            src="/Lucky%20Slot.png"
            alt="Lucky Slot NSRU"
            className="w-7 h-7 rounded-lg bg-white p-0.5 object-contain shrink-0"
          />
          <span
            className={`inline-flex items-center gap-1 font-medium ${
              isOnlineSynced ? 'text-emerald-300' : 'text-slate-300'
            }`}
            title={isOnlineSynced ? 'ซิงค์ออนไลน์' : 'บันทึกในเครื่อง'}
          >
            {isOnlineSynced ? <Wifi size={14} /> : <WifiOff size={14} />}
          </span>
          <span className="text-[#ebd39f]/70">ช่วงเลข:</span>
          <span className="font-mono font-bold text-white">
            {formatSlotNumber(config.startNumber, config.digitCount, config.padDigits)}{' '}
            -{' '}
            {formatSlotNumber(config.endNumber, config.digitCount, config.padDigits)}
          </span>
          <span className="text-[#d0ad6b]/35">|</span>
          <span className="text-[#ebd39f] font-bold">
            เหลือ {stats.remainingCount.toLocaleString()} /{' '}
            {stats.total.toLocaleString()}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGoToWinners}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#092011]/85 hover:bg-[#144124] text-[#d0ad6b] border border-[#d0ad6b]/45 backdrop-blur-md text-xs sm:text-sm font-bold transition-all shadow-lg"
          >
            <Trophy size={16} />
            <span>เช็คเลขที่ถูกรางวัล</span>
            <span className="px-2 py-0.5 rounded-full bg-[#d0ad6b] text-[#092011] text-[11px] font-black">
              {winners.length}
            </span>
          </button>

          <button
            type="button"
            onClick={onGoToSettings}
            disabled={isSpinning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#092011]/85 hover:bg-[#144124] text-[#ebd39f] border border-[#d0ad6b]/25 backdrop-blur-md text-xs sm:text-sm font-semibold transition-all shadow-lg disabled:opacity-40"
          >
            <Settings size={16} />
            <span>ตั้งค่า</span>
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className="p-2 sm:px-3 sm:py-2 rounded-2xl bg-[#092011]/85 hover:bg-[#144124] text-[#ebd39f] border border-[#d0ad6b]/25 backdrop-blur-md text-xs sm:text-sm font-semibold transition-all shadow-lg inline-flex items-center gap-1.5"
            title={soundEnabled ? 'ปิดเสียง' : 'เปิดเสียง'}
          >
            {soundEnabled ? (
              <Volume2 size={16} className="text-[#d0ad6b]" />
            ) : (
              <VolumeX size={16} className="text-slate-400" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 sm:px-3 sm:py-2 rounded-2xl bg-[#092011]/85 hover:bg-[#144124] text-[#ebd39f] border border-[#d0ad6b]/25 backdrop-blur-md text-xs sm:text-sm font-semibold transition-all shadow-lg inline-flex items-center gap-1.5"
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
          <div className="mb-5 sm:mb-6 inline-flex items-center gap-2.5 px-6 py-2 rounded-full bg-gradient-to-r from-[#d0ad6b]/20 via-[#ebd39f]/25 to-[#d0ad6b]/20 border border-[#d0ad6b]/65 text-[#ebd39f] text-base sm:text-xl font-bold shadow-[0_0_25px_rgba(208,173,107,0.25)]">
            <Gift size={22} className="text-[#d0ad6b]" />
            <span>{config.prizeLabel}</span>
          </div>
        )}

        <div className="relative w-full max-w-5xl lg:pr-10">
          {/* Outer Arcade Cabinet */}
          <div className="relative rounded-[2.25rem] sm:rounded-[2.75rem] p-4 sm:p-7 lg:p-8 bg-gradient-to-b from-[#1d5a33] via-[#144124] to-[#0b2615] border-[5px] border-[#d0ad6b] shadow-[0_25px_90px_rgba(0,0,0,0.75),0_0_60px_rgba(208,173,107,0.25)]">
            {/* Top Marquee Sign */}
            <div className="relative mx-auto w-fit max-w-full -mt-10 sm:-mt-14 mb-5 bg-gradient-to-r from-[#a98545] via-[#ebd39f] to-[#a98545] rounded-2xl p-1 shadow-[0_8px_30px_rgba(208,173,107,0.45)]">
              <div className="bg-[#092011] rounded-xl px-4 sm:px-8 py-2.5 flex items-center justify-center gap-2 sm:gap-3 whitespace-nowrap">
                <span className="text-[#d0ad6b] text-base sm:text-2xl lg:text-3xl shrink-0">★</span>
                <span className="text-base sm:text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-[#f5e4bc] via-[#d0ad6b] to-[#e6c788]">
                  HAPPY NEW YEAR NSRU
                </span>
                <span className="text-[#d0ad6b] text-base sm:text-2xl lg:text-3xl shrink-0">★</span>
              </div>
            </div>

            {/* Chasing Lights Top */}
            <div className="flex justify-between px-3 sm:px-6 mb-3 sm:mb-4">
              {Array.from({ length: BULB_COUNT }).map((_, i) => (
                <span
                  key={`top-bulb-${i}`}
                  style={{
                    animationDelay: isSpinning
                      ? `${(i % 3) * 120}ms`
                      : `${(i % 4) * 280}ms`,
                  }}
                  className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full transition-all ${
                    isSpinning
                      ? i % 2 === 0
                        ? 'bg-[#f5e4bc] shadow-[0_0_12px_#ebd39f] animate-ping'
                        : 'bg-[#d0ad6b] shadow-[0_0_10px_#d0ad6b] animate-pulse'
                      : hasConfirmedWin
                      ? 'bg-[#f5e4bc] shadow-[0_0_14px_#ebd39f] animate-pulse'
                      : i % 2 === 0
                      ? 'bg-[#ebd39f] shadow-[0_0_8px_#d0ad6b] animate-pulse'
                      : 'bg-[#b58e49] shadow-[0_0_5px_#d0ad6b]/60 animate-pulse'
                  }`}
                />
              ))}
            </div>

            {/* Inner Metallic Frame + Giant Reels */}
            <div className="rounded-3xl bg-gradient-to-b from-[#0b2514] via-[#07190d] to-[#041008] p-3 sm:p-6 lg:p-7 border-2 border-[#d0ad6b]/65 shadow-inner">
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
                  style={{
                    animationDelay: isSpinning
                      ? `${(i % 3) * 120}ms`
                      : `${((BULB_COUNT - 1 - i) % 4) * 280}ms`,
                  }}
                  className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full transition-all ${
                    isSpinning
                      ? i % 2 === 1
                        ? 'bg-[#f5e4bc] shadow-[0_0_12px_#ebd39f] animate-ping'
                        : 'bg-[#d0ad6b] shadow-[0_0_10px_#d0ad6b] animate-pulse'
                      : hasConfirmedWin
                      ? 'bg-[#f5e4bc] shadow-[0_0_14px_#ebd39f] animate-pulse'
                      : i % 2 === 1
                      ? 'bg-[#ebd39f] shadow-[0_0_8px_#d0ad6b] animate-pulse'
                      : 'bg-[#b58e49] shadow-[0_0_5px_#d0ad6b]/60 animate-pulse'
                  }`}
                />
              ))}
            </div>

            {/* Progress + Big Stats Strip */}
            <div className="mt-5 flex flex-wrap items-center justify-center sm:justify-between gap-3 px-2">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm font-bold">
                <span className="bg-[#07180d]/70 border border-[#d0ad6b]/25 px-3.5 py-1.5 rounded-full text-slate-100">
                  ทั้งหมด {stats.total.toLocaleString()} เลข
                </span>
                <span className="bg-[#07180d]/70 border border-[#d0ad6b]/45 px-3.5 py-1.5 rounded-full text-[#ebd39f]">
                  ออกแล้ว {stats.wonInRangeCount.toLocaleString()} เลข
                </span>
                <span className="bg-[#0a2915]/85 border border-emerald-400/40 px-3.5 py-1.5 rounded-full text-emerald-300">
                  คงเหลือ {stats.remainingCount.toLocaleString()} เลข
                </span>
              </div>

              <div className="w-full sm:w-48 h-2.5 rounded-full bg-[#07180d]/80 overflow-hidden border border-[#d0ad6b]/25">
                <div
                  className="h-full bg-gradient-to-r from-[#b58e49] to-[#ebd39f] transition-all duration-500"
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
                className={`relative overflow-hidden w-full sm:w-auto min-w-[300px] sm:min-w-[380px] px-12 py-4 sm:py-5 rounded-2xl text-2xl sm:text-3xl font-black tracking-wide transition-all flex items-center justify-center gap-3 ${
                  stats.remainingCount === 0
                    ? 'bg-[#0b2514] text-slate-400 cursor-not-allowed border-b-4 border-[#051209]'
                    : isSpinning
                    ? 'bg-[#9e7c3e] text-[#f5e4bc] cursor-wait border-b-4 border-[#6c5223] scale-[0.98]'
                    : 'bg-gradient-to-b from-[#f3dfb1] via-[#d0ad6b] to-[#b38c45] text-[#092011] border-b-[6px] border-[#755822] shadow-[0_12px_35px_rgba(208,173,107,0.42)] hover:brightness-110 active:translate-y-1 active:border-b-2'
                }`}
              >
                {!isSpinning && stats.remainingCount > 0 && (
                  <motion.span
                    aria-hidden="true"
                    animate={{ x: ['-140%', '260%'] }}
                    transition={{
                      duration: 2.2,
                      repeat: Infinity,
                      repeatDelay: 1.6,
                      ease: 'easeInOut',
                    }}
                    className="pointer-events-none absolute inset-y-0 w-24 -skew-x-12 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                  />
                )}
                <Sparkles size={28} className={`relative z-10 ${isSpinning ? 'animate-spin' : ''}`} />
                <span className="relative z-10">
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
            className="hidden lg:flex items-center justify-center absolute -right-7 top-1/2 -translate-y-1/2 w-16 h-[260px] group disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {/* Pivot Socket attached to cabinet side */}
            <div className="absolute left-0 top-1/2 -translate-y-1/2 w-8 h-20 bg-gradient-to-r from-[#1d5a33] to-[#0b2615] rounded-r-xl border-2 border-[#d0ad6b]/65 shadow-lg flex items-center justify-center z-0">
              <div className="w-3 h-12 bg-[#051209] rounded-full border border-[#d0ad6b]/25" />
            </div>

            {/* Lever Arm + Knob anchored at exact pivot center */}
            <div className="relative w-14 h-[220px] flex justify-center z-10 pointer-events-none">
              <motion.div
                animate={
                  leverPulled
                    ? { scaleY: [1, 0.05, -0.85, 0.05, 1] }
                    : { scaleY: 1 }
                }
                transition={{
                  duration: 0.65,
                  times: [0, 0.25, 0.5, 0.78, 1],
                  ease: 'easeInOut',
                }}
                style={{ originY: 1 }}
                className="absolute top-0 w-3.5 h-[110px] bg-gradient-to-r from-[#94a3b8] via-white to-[#cbd5e1] rounded-full shadow-md"
              />
              <motion.div
                animate={
                  leverPulled
                    ? {
                        y: [0, 105, 203.5, 105, 0],
                        scale: [1, 1.18, 0.94, 1.12, 1],
                      }
                    : { y: 0, scale: 1 }
                }
                transition={{
                  duration: 0.65,
                  times: [0, 0.25, 0.5, 0.78, 1],
                  ease: 'easeInOut',
                }}
                className="absolute -top-6 w-12 h-12 rounded-full bg-gradient-to-br from-[#f5e4bc] via-[#d0ad6b] to-[#8f6c2e] border-2 border-[#f5e4bc] shadow-[0_4px_18px_rgba(208,173,107,0.75)] group-hover:scale-110 transition-transform"
              >
                {!isSpinning && stats.remainingCount > 0 && !leverPulled && (
                  <span className="absolute inset-0 rounded-full border-2 border-[#f5e4bc]/75 animate-ping opacity-35" />
                )}
              </motion.div>
            </div>
          </button>
        </div>
      </main>

      {/* Bottom Compact Recent Winners Ticker */}
      <footer className="w-full max-w-7xl mx-auto z-20">
        <div className="rounded-2xl bg-[#092011]/80 border border-[#d0ad6b]/25 backdrop-blur-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-bold text-[#ebd39f]/75 uppercase tracking-wider">
              ออกรางวัลล่าสุด:
            </span>
            {recentWinners.length === 0 ? (
              <span className="text-xs text-slate-400">
                ยังไม่มีเลขที่ออกรางวัล (กดปุ่มหรือ Spacebar เพื่อหมุน)
              </span>
            ) : (
              recentWinners.map((w) => (
                <span
                  key={w.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#144124]/70 border border-[#d0ad6b]/35 text-xs"
                >
                  <span className="text-[#ebd39f]/70">#{w.round}</span>
                  <span className="font-mono font-black text-[#d0ad6b] text-sm">
                    {w.formattedNumber}
                  </span>
                </span>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={onGoToWinners}
            className="text-xs font-bold text-[#d0ad6b] hover:underline shrink-0"
          >
            ดูทั้งหมด ({winners.length}) →
          </button>
        </div>
      </footer>
    </div>
  );
}
