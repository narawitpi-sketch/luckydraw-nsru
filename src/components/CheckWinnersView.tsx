import { useMemo, useState } from 'react';
import {
  Search,
  Trophy,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowUpDown,
  Trash2,
  RotateCcw,
  Copy,
  Check,
  LayoutGrid,
  Gift,
  ArrowLeft,
} from 'lucide-react';
import type { DrawConfig, WinnerRecord } from '../types';
import {
  formatSlotNumber,
  formatThaiDateTime,
  getRangeStats,
} from '../utils/numberUtils';

interface CheckWinnersViewProps {
  config: DrawConfig;
  winners: WinnerRecord[];
  onRestoreNumber: (winner: WinnerRecord) => Promise<void>;
  onResetWinners: () => Promise<void>;
  onGoToSlot: () => void;
}

type SortMode = 'latest' | 'round-asc' | 'number-asc';

export function CheckWinnersView({
  config,
  winners,
  onRestoreNumber,
  onResetWinners,
  onGoToSlot,
}: CheckWinnersViewProps) {
  const [checkInput, setCheckInput] = useState<string>('');
  const [listFilter, setListFilter] = useState<string>('');
  const [sortMode, setSortMode] = useState<SortMode>('latest');
  const [copied, setCopied] = useState<boolean>(false);

  const stats = useMemo(() => getRangeStats(config, winners), [config, winners]);
  const [showBoard, setShowBoard] = useState<boolean>(stats.total <= 200);

  const winnerByNumber = useMemo(() => {
    const map = new Map<number, WinnerRecord>();
    for (const w of winners) {
      map.set(w.number, w);
    }
    return map;
  }, [winners]);

  const checkResult = useMemo(() => {
    const trimmed = checkInput.trim();
    if (!trimmed) return null;
    if (!/^\d+$/.test(trimmed)) {
      return { status: 'invalid' as const };
    }
    const parsed = parseInt(trimmed, 10);
    const formatted = formatSlotNumber(
      parsed,
      config.digitCount,
      config.padDigits
    );
    const matchedWinner = winnerByNumber.get(parsed);
    if (matchedWinner) {
      return {
        status: 'won' as const,
        winner: matchedWinner,
      };
    }
    if (parsed >= config.startNumber && parsed <= config.endNumber) {
      return {
        status: 'remaining' as const,
        number: parsed,
        formatted,
      };
    }
    return {
      status: 'out-of-range' as const,
      number: parsed,
      formatted,
    };
  }, [checkInput, config, winnerByNumber]);

  const sortedAndFilteredWinners = useMemo(() => {
    const q = listFilter.trim().toLowerCase();
    const filtered = winners.filter((w) => {
      if (!q) return true;
      const numStr = String(w.number);
      const fmtStr = w.formattedNumber.toLowerCase();
      const prizeStr = (w.prize || '').toLowerCase();
      return (
        fmtStr.includes(q) ||
        numStr.includes(q) ||
        prizeStr.includes(q) ||
        String(w.round).includes(q)
      );
    });

    const copy = [...filtered];
    if (sortMode === 'latest') {
      copy.sort((a, b) => b.round - a.round);
    } else if (sortMode === 'round-asc') {
      copy.sort((a, b) => a.round - b.round);
    } else {
      copy.sort((a, b) => a.number - b.number);
    }
    return copy;
  }, [winners, listFilter, sortMode]);

  const boardNumbers = useMemo(() => {
    if (stats.total > 1000 || stats.total <= 0) return [];
    const arr: number[] = [];
    for (let n = config.startNumber; n <= config.endNumber; n++) {
      arr.push(n);
    }
    return arr;
  }, [config.startNumber, config.endNumber, stats.total]);

  const handleCopyList = async () => {
    if (winners.length === 0) return;
    const lines = [...winners]
      .sort((a, b) => a.round - b.round)
      .map(
        (w) =>
          `รอบที่ #${w.round}: ${w.formattedNumber}${w.prize ? ` (${w.prize})` : ''}`
      );
    const text = `ผลรางวัล Lucky Slot Machine (ช่วง ${formatSlotNumber(
      config.startNumber,
      config.digitCount,
      config.padDigits
    )} - ${formatSlotNumber(
      config.endNumber,
      config.digitCount,
      config.padDigits
    )})\n${lines.join('\n')}`;

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleRestore = async (winner: WinnerRecord) => {
    if (
      !window.confirm(
        `ต้องการคืนหมายเลข ${winner.formattedNumber} (รอบที่ #${winner.round}) กลับเข้าระบบเพื่อสุ่มใหม่หรือไม่?`
      )
    ) {
      return;
    }
    await onRestoreNumber(winner);
  };

  const handleResetAll = async () => {
    if (winners.length === 0) return;
    if (
      !window.confirm(
        `ต้องการล้างเลขที่ถูกรางวัลทั้งหมด (${winners.length} เลข) หรือไม่?`
      )
    ) {
      return;
    }
    await onResetWinners();
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 pb-14 space-y-6">
      {/* Top Quick Checker Card */}
      <div className="rounded-3xl bg-[#0a2313]/90 border border-[#d0ad6b]/35 p-5 sm:p-7 shadow-2xl backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
              <Trophy className="text-[#d0ad6b]" size={26} />
              <span>เช็คเลขที่ถูกรางวัล</span>
            </h2>
            <p className="text-xs sm:text-sm text-[#ebd39f]/70 mt-1">
              กรอกหมายเลขของคุณเพื่อตรวจสอบสถานะรางวัลได้ทันที (ช่วงเลขปัจจุบัน:{' '}
              <span className="font-mono font-bold text-white">
                {formatSlotNumber(
                  config.startNumber,
                  config.digitCount,
                  config.padDigits
                )}{' '}
                -{' '}
                {formatSlotNumber(
                  config.endNumber,
                  config.digitCount,
                  config.padDigits
                )}
              </span>
              )
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToSlot}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#144124] hover:bg-[#1d5b33] text-[#ebd39f] border border-[#d0ad6b]/30 text-xs font-semibold transition-colors"
          >
            <ArrowLeft size={15} /> กลับหน้าสล็อตสุ่มรางวัล
          </button>
        </div>

        {/* Search Number Input */}
        <div className="relative max-w-xl">
          <Search
            size={22}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-[#d0ad6b]"
          />
          <input
            type="text"
            inputMode="numeric"
            value={checkInput}
            onChange={(e) => setCheckInput(e.target.value.replace(/\D/g, ''))}
            placeholder="พิมพ์หมายเลขที่ต้องการตรวจ เช่น 042 หรือ 42"
            className="w-full pl-12 pr-24 py-4 rounded-2xl bg-[#07180d] border-2 border-[#1d5b33] focus:border-[#d0ad6b] focus:outline-none text-white text-xl sm:text-2xl font-mono font-bold tracking-wider placeholder:text-slate-500 placeholder:text-base placeholder:font-sans placeholder:font-normal placeholder:tracking-normal transition-colors"
          />
          {checkInput && (
            <button
              type="button"
              onClick={() => setCheckInput('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-[#144124] hover:bg-[#1d5b33] text-[#ebd39f] text-xs font-medium"
            >
              ล้าง
            </button>
          )}
        </div>

        {/* Instant Verification Result */}
        {checkResult && (
          <div className="mt-5">
            {checkResult.status === 'won' && (
              <div className="rounded-2xl bg-gradient-to-r from-[#144124]/90 via-[#d0ad6b]/20 to-[#144124]/90 border-2 border-[#d0ad6b] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <CheckCircle2
                    size={34}
                    className="text-emerald-300 shrink-0 mt-0.5"
                  />
                  <div>
                    <div className="text-lg sm:text-xl font-black text-[#ebd39f]">
                      ยินดีด้วย! หมายเลข {checkResult.winner.formattedNumber}{' '}
                      ถูกรางวัลแล้ว!
                    </div>
                    <div className="text-sm text-slate-200 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>ออกในรอบที่ #{checkResult.winner.round}</span>
                      {checkResult.winner.prize && (
                        <span className="inline-flex items-center gap-1 bg-[#d0ad6b] text-[#092011] font-bold text-xs px-2.5 py-0.5 rounded-full">
                          <Gift size={12} /> {checkResult.winner.prize}
                        </span>
                      )}
                      <span className="text-xs text-slate-300">
                        เวลา: {formatThaiDateTime(checkResult.winner.drawnAt)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="text-3xl sm:text-4xl font-black font-mono text-[#d0ad6b] bg-[#07180d]/85 px-5 py-2 rounded-xl border border-[#d0ad6b]/45 text-center">
                  {checkResult.winner.formattedNumber}
                </div>
              </div>
            )}

            {checkResult.status === 'remaining' && (
              <div className="rounded-2xl bg-[#0e301a]/80 border border-[#1d5b33] p-4 flex items-center gap-3">
                <Clock size={26} className="text-[#ebd39f] shrink-0" />
                <div>
                  <div className="font-bold text-white text-base">
                    หมายเลข {checkResult.formatted} ยังไม่ออกรางวัล
                  </div>
                  <div className="text-xs sm:text-sm text-slate-300">
                    หมายเลขนี้ยังอยู่ในระบบและมีสิทธิ์ลุ้นรางวัลในรอบถัดไป
                  </div>
                </div>
              </div>
            )}

            {checkResult.status === 'out-of-range' && (
              <div className="rounded-2xl bg-amber-950/50 border border-[#d0ad6b]/45 p-4 flex items-center gap-3">
                <AlertTriangle size={26} className="text-[#d0ad6b] shrink-0" />
                <div>
                  <div className="font-bold text-[#ebd39f] text-base">
                    หมายเลข {checkResult.formatted} ไม่อยู่ในช่วงตัวเลขปัจจุบัน
                  </div>
                  <div className="text-xs sm:text-sm text-[#ebd39f]/80">
                    ช่วงเลขที่เปิดสุ่มคือ{' '}
                    {formatSlotNumber(
                      config.startNumber,
                      config.digitCount,
                      config.padDigits
                    )}{' '}
                    -{' '}
                    {formatSlotNumber(
                      config.endNumber,
                      config.digitCount,
                      config.padDigits
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Summary Pills */}
        <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl bg-[#07180d]/85 border border-[#1d5b33]/60 py-2.5 px-3">
            <div className="text-[11px] text-slate-300">เลขทั้งหมดในช่วง</div>
            <div className="text-lg font-extrabold text-white">
              {stats.total.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-[#07180d]/85 border border-[#d0ad6b]/35 py-2.5 px-3">
            <div className="text-[11px] text-[#ebd39f]/85">ถูกรางวัลแล้ว</div>
            <div className="text-lg font-extrabold text-[#d0ad6b]">
              {winners.length.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-[#07180d]/85 border border-emerald-500/30 py-2.5 px-3">
            <div className="text-[11px] text-emerald-300/85">คงเหลือรอสุ่ม</div>
            <div className="text-lg font-extrabold text-emerald-300">
              {stats.remainingCount.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Winning Numbers Directory */}
      <div className="rounded-3xl bg-[#0a2313]/90 border border-[#1d5b33]/70 p-5 sm:p-6 shadow-xl backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <span>รายการเลขที่ถูกรางวัลทั้งหมด</span>
            <span className="text-xs bg-[#d0ad6b]/20 text-[#d0ad6b] border border-[#d0ad6b]/35 px-2.5 py-0.5 rounded-full">
              {winners.length} เลข
            </span>
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            {winners.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleCopyList}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#144124] hover:bg-[#1d5b33] text-[#ebd39f] border border-[#d0ad6b]/30 text-xs font-medium transition-colors"
                >
                  {copied ? (
                    <>
                      <Check size={14} className="text-emerald-300" /> คัดลอกแล้ว
                    </>
                  ) : (
                    <>
                      <Copy size={14} /> คัดลอกผลทั้งหมด
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-950/70 hover:bg-red-900/80 text-red-200 border border-red-800/60 text-xs font-medium transition-colors"
                >
                  <RotateCcw size={14} /> ล้างผลทั้งหมด
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter & Sort Controls */}
        {winners.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#d0ad6b]/70"
              />
              <input
                type="text"
                value={listFilter}
                onChange={(e) => setListFilter(e.target.value)}
                placeholder="กรองตามเลข, รอบ หรือชื่อรางวัล..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#07180d]/90 border border-[#1d5b33] text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#d0ad6b]"
              />
            </div>
            <div className="flex items-center gap-2">
              <ArrowUpDown size={15} className="text-[#d0ad6b]/70 shrink-0" />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="px-3 py-2 rounded-xl bg-[#07180d]/90 border border-[#1d5b33] text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#d0ad6b]"
              >
                <option value="latest">ล่าสุดก่อน</option>
                <option value="round-asc">รอบที่ 1 → ล่าสุด</option>
                <option value="number-asc">เรียงตามเลข (น้อย → มาก)</option>
              </select>
            </div>
          </div>
        )}

        {winners.length === 0 ? (
          <div className="text-center py-12 text-slate-300 border border-dashed border-[#1d5b33] rounded-2xl">
            <Trophy size={40} className="mx-auto mb-3 text-[#d0ad6b]/50" />
            <p className="font-medium text-white">ยังไม่มีเลขที่ถูกรางวัล</p>
            <p className="text-xs mt-1 text-slate-300/80">
              กลับไปที่หน้า Slot Machine เพื่อเริ่มหมุนสุ่มรางวัลได้เลย
            </p>
          </div>
        ) : sortedAndFilteredWinners.length === 0 ? (
          <div className="text-center py-8 text-slate-300 text-sm">
            ไม่พบรายการที่ตรงกับคำค้นหา &ldquo;{listFilter}&rdquo;
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {sortedAndFilteredWinners.map((w) => (
              <div
                key={w.id}
                className="group rounded-2xl bg-[#07180d]/90 border border-[#1d5b33]/70 hover:border-[#d0ad6b]/55 p-4 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="px-3.5 py-2 rounded-xl bg-gradient-to-br from-[#d0ad6b]/20 to-[#d0ad6b]/5 border border-[#d0ad6b]/45 text-[#d0ad6b] font-mono font-black text-2xl tracking-wider shrink-0">
                    {w.formattedNumber}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-200">
                      รอบที่ #{w.round}
                    </div>
                    {w.prize && (
                      <div className="text-xs text-[#ebd39f] font-medium truncate mt-0.5 flex items-center gap-1">
                        <Gift size={12} className="shrink-0" />
                        <span className="truncate">{w.prize}</span>
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {formatThaiDateTime(w.drawnAt)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleRestore(w)}
                  title="คืนหมายเลขนี้กลับเข้าระบบ"
                  className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/40 transition-colors shrink-0"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Visual Number Board (for ranges up to 1,000 numbers) */}
      {stats.total > 0 && stats.total <= 1000 && (
        <div className="rounded-3xl bg-[#0a2313]/90 border border-[#1d5b33]/70 p-5 sm:p-6 shadow-xl backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <LayoutGrid size={20} className="text-[#d0ad6b]" />
              <div>
                <h3 className="text-base sm:text-lg font-bold text-white">
                  กระดานสถานะตัวเลขทั้งหมด ({stats.total.toLocaleString()} เลข)
                </h3>
                <p className="text-xs text-slate-300/80">
                  เลขที่ขีดฆ่าสีทองคือเลขที่ถูกรางวัลและถูกตัดออกไปแล้ว (คลิกที่เลขเพื่อตรวจรายละเอียด)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowBoard((prev) => !prev)}
              className="px-3.5 py-1.5 rounded-xl bg-[#144124] hover:bg-[#1d5b33] text-[#ebd39f] border border-[#d0ad6b]/30 text-xs font-semibold transition-colors"
            >
              {showBoard ? 'ซ่อนกระดานตัวเลข' : 'แสดงกระดานตัวเลข'}
            </button>
          </div>

          {showBoard && (
            <div className="mt-4 grid grid-cols-5 sm:grid-cols-10 gap-1.5 max-h-[420px] overflow-y-auto pr-1">
              {boardNumbers.map((n) => {
                const isWon = stats.wonInRangeSet.has(n);
                const fmt = formatSlotNumber(
                  n,
                  config.digitCount,
                  config.padDigits
                );
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setCheckInput(fmt);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`py-2 px-1 rounded-lg font-mono text-xs sm:text-sm font-bold transition-all ${
                      isWon
                        ? 'bg-[#d0ad6b]/20 border border-[#d0ad6b]/65 text-[#d0ad6b] line-through decoration-2 decoration-red-400'
                        : 'bg-[#07180d]/85 border border-[#1d5b33]/70 text-slate-200 hover:border-[#d0ad6b]/50 hover:text-white'
                    }`}
                    title={
                      isWon
                        ? `หมายเลข ${fmt} ถูกรางวัลแล้ว`
                        : `หมายเลข ${fmt} ยังไม่ออกรางวัล`
                    }
                  >
                    {fmt}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
