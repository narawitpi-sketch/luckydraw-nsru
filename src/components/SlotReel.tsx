import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useAnimation } from 'framer-motion';
import { playReelStop } from '../utils/sound';

const CELL_HEIGHT = 188;
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

interface SlotReelProps {
  reelIndex: number;
  totalReels: number;
  targetDigit: string;
  spinId: number;
  isSpinning: boolean;
  soundEnabled: boolean;
  onReelLocked: (reelIndex: number, spinId: number) => void;
}

export function SlotReel({
  reelIndex,
  targetDigit,
  spinId,
  isSpinning,
  soundEnabled,
  onReelLocked,
}: SlotReelProps) {
  const controls = useAnimation();
  const prevDigitRef = useRef<string>(targetDigit);
  const [lockedSpinId, setLockedSpinId] = useState<number>(0);
  const [activeStrip, setActiveStrip] = useState<string[]>([targetDigit]);
  const lastHandledSpinRef = useRef<number>(0);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const onReelLockedRef = useRef(onReelLocked);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    onReelLockedRef.current = onReelLocked;
  }, [onReelLocked]);

  // Reset motion position cleanly when idle
  useEffect(() => {
    if (spinId === 0 && !isSpinning) {
      lastHandledSpinRef.current = 0;
      prevDigitRef.current = targetDigit;
      controls.set({ y: 0 });
    }
  }, [targetDigit, spinId, isSpinning, controls]);

  const duration = useMemo(() => 1.5 + reelIndex * 0.7, [reelIndex]);

  useEffect(() => {
    if (spinId === 0 || spinId === lastHandledSpinRef.current) return;
    lastHandledSpinRef.current = spinId;

    let cancelled = false;
    let innerRafId = 0;

    const startDigit = prevDigitRef.current;
    const loops = 2 + reelIndex;
    const newStrip: string[] = [startDigit];

    const startNum = DIGITS.indexOf(startDigit);
    let cursor = startNum >= 0 ? startNum : 0;

    const totalSteps = loops * 10 + ((reelIndex * 3) % 7) + 4;
    for (let i = 0; i < totalSteps; i++) {
      cursor = (cursor + 1) % 10;
      newStrip.push(DIGITS[cursor]);
    }

    const targetIndex = newStrip.length;
    newStrip.push(targetDigit);
    newStrip.push(DIGITS[(DIGITS.indexOf(targetDigit) + 1) % 10]);

    const targetY = -(targetIndex * CELL_HEIGHT);

    const outerRafId = requestAnimationFrame(() => {
      if (cancelled) return;
      setActiveStrip(newStrip);
      controls.set({ y: 0 });

      innerRafId = requestAnimationFrame(() => {
        if (cancelled) return;
        controls
          .start({
            y: targetY,
            transition: {
              duration,
              ease: [0.1, 0.88, 0.22, 1],
            },
          })
          .then(() => {
            if (cancelled) return;
            prevDigitRef.current = targetDigit;
            setLockedSpinId(spinId);
            playReelStop(reelIndex, soundEnabledRef.current);
            onReelLockedRef.current(reelIndex, spinId);
          });
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(outerRafId);
      cancelAnimationFrame(innerRafId);
    };
  }, [spinId, targetDigit, reelIndex, duration, controls]);

  const displayedStrip = spinId === 0 ? [targetDigit] : activeStrip;
  const showLockedGlow = spinId > 0 && lockedSpinId === spinId;

  return (
    <div
      className={`relative flex-1 min-w-[54px] max-w-[220px] rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-b from-slate-200 via-white to-slate-200 border-4 sm:border-[5px] transition-all duration-300 shadow-[inset_0_12px_24px_rgba(0,0,0,0.35)] ${
        showLockedGlow
          ? 'border-ny-gold shadow-[0_0_32px_rgba(255,215,0,0.8),inset_0_10px_20px_rgba(0,0,0,0.2)]'
          : isSpinning
          ? 'border-amber-400/80'
          : 'border-slate-600'
      }`}
      style={{ height: CELL_HEIGHT }}
    >
      {/* Top & bottom cylindrical reel shadow */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-black/40 to-transparent z-10" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/40 to-transparent z-10" />

      {/* Center payline subtle guide */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-red-500/15 z-0" />

      <motion.div
        animate={controls}
        className="w-full flex flex-col items-center will-change-transform"
      >
        {displayedStrip.map((digit, idx) => (
          <div
            key={`${spinId}-${reelIndex}-${idx}`}
            style={{ height: CELL_HEIGHT }}
            className={`w-full flex items-center justify-center font-black select-none tabular-nums leading-none tracking-tight ${
              digit === ' ' ? 'text-transparent' : 'text-slate-950'
            } text-6xl sm:text-8xl md:text-[7.25rem] lg:text-[8.75rem] drop-shadow-sm`}
          >
            {digit}
          </div>
        ))}
      </motion.div>
    </div>
  );
}
