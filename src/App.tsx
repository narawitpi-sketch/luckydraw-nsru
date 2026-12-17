import { useCallback, useEffect, useRef, useState } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  onSnapshot,
  getDocs,
  deleteDoc,
} from 'firebase/firestore';
import { Dices, Settings, Trophy, Wifi, WifiOff } from 'lucide-react';
import type { ActivePage, DrawConfig, WinnerRecord } from './types';
import { formatSlotNumber } from './utils/numberUtils';
import { SlotMachineView } from './components/SlotMachineView';
import { CheckWinnersView } from './components/CheckWinnersView';
import { SettingsView } from './components/SettingsView';

// --- Firebase Configuration ---
const firebaseConfig = {
  apiKey: 'AIzaSyD8vFAEhmjSZlrVw8PgkKVvxqaQ1_7deWc',
  authDomain: 'luckydraw-nsru.firebaseapp.com',
  projectId: 'luckydraw-nsru',
  storageBucket: 'luckydraw-nsru.firebasestorage.app',
  messagingSenderId: '113585240182',
  appId: '1:113585240182:web:41f6b8b26f60bd177d4757',
  measurementId: 'G-LJF5RZRSEC',
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = 'my-new-year-party';

const LOCAL_CONFIG_KEY = 'nsru_slot_config_v1';
const LOCAL_WINNERS_KEY = 'nsru_slot_winners_v1';

const DEFAULT_CONFIG: DrawConfig = {
  startNumber: 1,
  endNumber: 100,
  padDigits: true,
  digitCount: 3,
  prizeLabel: '',
  updatedAt: new Date().toISOString(),
};

function loadInitialConfig(): DrawConfig {
  try {
    const raw = localStorage.getItem(LOCAL_CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<DrawConfig>;
    if (
      typeof parsed.startNumber === 'number' &&
      typeof parsed.endNumber === 'number' &&
      typeof parsed.digitCount === 'number'
    ) {
      return {
        startNumber: parsed.startNumber,
        endNumber: parsed.endNumber,
        padDigits: parsed.padDigits ?? true,
        digitCount: parsed.digitCount,
        prizeLabel: parsed.prizeLabel ?? '',
        updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      };
    }
  } catch {
    // Ignore invalid local storage
  }
  return DEFAULT_CONFIG;
}

function loadInitialWinners(): WinnerRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_WINNERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WinnerRecord[];
    if (Array.isArray(parsed)) {
      return parsed.sort((a, b) => b.round - a.round);
    }
  } catch {
    // Ignore invalid local storage
  }
  return [];
}

function getInitialPage(): ActivePage {
  if (typeof window === 'undefined') return 'slot';
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const pageParam = params.get('page');
  if (hash === '#winners' || hash === '#check' || pageParam === 'winners') {
    return 'winners';
  }
  if (hash === '#settings' || pageParam === 'settings') {
    return 'settings';
  }
  return 'slot';
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isOnlineSynced, setIsOnlineSynced] = useState<boolean>(false);
  const [activePage, setActivePage] = useState<ActivePage>(getInitialPage);
  const [config, setConfig] = useState<DrawConfig>(loadInitialConfig);
  const [winners, setWinners] = useState<WinnerRecord[]>(loadInitialWinners);
  const winnersRef = useRef<WinnerRecord[]>(winners);

  useEffect(() => {
    winnersRef.current = winners;
  }, [winners]);

  // Hash navigation sync
  useEffect(() => {
    const onHashChange = () => {
      setActivePage(getInitialPage());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTo = useCallback((page: ActivePage) => {
    setActivePage(page);
    const targetHash =
      page === 'winners'
        ? '#winners'
        : page === 'settings'
        ? '#settings'
        : '#slot';
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
  }, []);

  // 1. Firebase Anonymous Auth
  useEffect(() => {
    signInAnonymously(auth).catch((err) => {
      console.error('Firebase Auth Error:', err);
    });
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsub();
  }, []);

  // 2. Real-time Firestore sync (Config & Winners)
  useEffect(() => {
    if (!user) return;

    const configRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'slot_config',
      'main'
    );
    const winnersCol = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'slot_winners'
    );

    const unsubConfig = onSnapshot(
      configRef,
      (snap) => {
        setIsOnlineSynced(true);
        if (snap.exists()) {
          const remote = snap.data() as DrawConfig;
          if (
            typeof remote.startNumber === 'number' &&
            typeof remote.endNumber === 'number' &&
            typeof remote.digitCount === 'number'
          ) {
            const normalized: DrawConfig = {
              ...remote,
              prizeLabel: remote.prizeLabel ?? '',
            };
            setConfig(normalized);
            localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(normalized));
          }
        }
      },
      (err) => {
        console.error('Config snapshot error:', err);
        setIsOnlineSynced(false);
      }
    );

    const unsubWinners = onSnapshot(
      winnersCol,
      (snap) => {
        setIsOnlineSynced(true);
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WinnerRecord, 'id'>) }))
          .sort((a, b) => b.round - a.round);
        setWinners(list);
        localStorage.setItem(LOCAL_WINNERS_KEY, JSON.stringify(list));
      },
      (err) => {
        console.error('Winners snapshot error:', err);
        setIsOnlineSynced(false);
      }
    );

    return () => {
      unsubConfig();
      unsubWinners();
    };
  }, [user]);

  const handleSaveConfig = useCallback(
    async (nextConfig: DrawConfig) => {
      const sanitized: DrawConfig = {
        ...nextConfig,
        prizeLabel: nextConfig.prizeLabel ?? '',
      };
      setConfig(sanitized);
      localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(sanitized));
      if (!user) return;
      try {
        const configRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'slot_config',
          'main'
        );
        await setDoc(configRef, sanitized);
      } catch (err) {
        console.error('Failed to save config to Firestore:', err);
      }
    },
    [user]
  );

  const handleAddWinner = useCallback(
    async (winningNumber: number, prize?: string) => {
      if (winnersRef.current.some((w) => w.number === winningNumber)) {
        return;
      }

      const id = String(winningNumber);
      const formattedNumber = formatSlotNumber(
        winningNumber,
        config.digitCount,
        config.padDigits
      );
      const maxRound = winnersRef.current.reduce(
        (m, w) => Math.max(m, w.round),
        0
      );
      const nextRound = maxRound + 1;
      const drawnAt = new Date().toISOString();

      const record: WinnerRecord = {
        id,
        number: winningNumber,
        formattedNumber,
        round: nextRound,
        drawnAt,
        ...(prize ? { prize } : {}),
      };

      const nextWinners = [record, ...winnersRef.current];
      winnersRef.current = nextWinners;
      setWinners(nextWinners);
      localStorage.setItem(LOCAL_WINNERS_KEY, JSON.stringify(nextWinners));

      if (!user) return;
      try {
        const payload: Omit<WinnerRecord, 'id'> = {
          number: winningNumber,
          formattedNumber,
          round: nextRound,
          drawnAt,
          ...(prize ? { prize } : {}),
        };
        const winnerRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'slot_winners',
          id
        );
        await setDoc(winnerRef, payload);
      } catch (err) {
        console.error('Failed to save winner to Firestore:', err);
      }
    },
    [config.digitCount, config.padDigits, user]
  );

  const handleRestoreNumber = useCallback(
    async (winner: WinnerRecord) => {
      setWinners((prev) => {
        const updated = prev.filter((w) => w.id !== winner.id);
        localStorage.setItem(LOCAL_WINNERS_KEY, JSON.stringify(updated));
        return updated;
      });

      if (!user) return;
      try {
        const winnerRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'slot_winners',
          winner.id
        );
        await deleteDoc(winnerRef);
      } catch (err) {
        console.error('Failed to restore winner in Firestore:', err);
      }
    },
    [user]
  );

  const handleResetWinners = useCallback(async () => {
    setWinners([]);
    localStorage.setItem(LOCAL_WINNERS_KEY, JSON.stringify([]));

    if (!user) return;
    try {
      const winnersCol = collection(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'slot_winners'
      );
      const snap = await getDocs(winnersCol);
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    } catch (err) {
      console.error('Failed to reset winners in Firestore:', err);
    }
  }, [user]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#07180d] via-[#144124] to-[#081c0f] text-white font-sans relative overflow-x-hidden">
      {/* Decorative Background Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/4 w-[28rem] h-[28rem] bg-[#d0ad6b]/15 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-[26rem] h-[26rem] bg-[#1e6036]/25 rounded-full blur-3xl" />
      </div>

      {activePage === 'slot' ? (
        <div className="relative z-10">
          <SlotMachineView
            config={config}
            winners={winners}
            isOnlineSynced={isOnlineSynced}
            onAddWinner={handleAddWinner}
            onGoToWinners={() => navigateTo('winners')}
            onGoToSettings={() => navigateTo('settings')}
          />
        </div>
      ) : (
        <>
          {/* Header for Winners & Settings Views */}
          <header className="sticky top-0 z-40 bg-[#092011]/90 backdrop-blur-lg border-b border-[#d0ad6b]/30">
            <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/Lucky%20slot%20icon.png"
                  alt="Lucky Slot NSRU"
                  className="w-11 h-11 rounded-xl bg-white p-0.5 object-contain shadow-lg shrink-0"
                />
                <div>
                  <h1 className="text-base sm:text-lg font-black tracking-tight text-white leading-tight">
                    Lucky Slot Machine
                  </h1>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#ebd39f]/70">
                    <span>ระบบสุ่มเลขรางวัล NSRU</span>
                    <span>•</span>
                    {isOnlineSynced ? (
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <Wifi size={11} /> ซิงค์ออนไลน์
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <WifiOff size={11} /> บันทึกในเครื่อง
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <nav className="flex flex-wrap items-center gap-1.5 bg-[#0e301a] p-1 rounded-2xl border border-[#d0ad6b]/25">
                <button
                  type="button"
                  onClick={() => navigateTo('slot')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-[#ebd39f]/85 hover:text-white hover:bg-[#144124] transition-all"
                >
                  <Dices size={16} />
                  <span>หน้าจอสล็อต (Full)</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('winners')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    activePage === 'winners'
                      ? 'bg-gradient-to-r from-[#ebd39f] to-[#d0ad6b] text-[#0b2615] shadow-md'
                      : 'text-[#ebd39f]/85 hover:text-white hover:bg-[#144124]'
                  }`}
                >
                  <Trophy size={16} />
                  <span>เช็คเลขที่ถูกรางวัล</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                      activePage === 'winners'
                        ? 'bg-[#0b2615]/20 text-[#0b2615]'
                        : 'bg-[#d0ad6b]/20 text-[#d0ad6b]'
                    }`}
                  >
                    {winners.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('settings')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    activePage === 'settings'
                      ? 'bg-gradient-to-r from-[#ebd39f] to-[#d0ad6b] text-[#0b2615] shadow-md'
                      : 'text-[#ebd39f]/85 hover:text-white hover:bg-[#144124]'
                  }`}
                >
                  <Settings size={16} />
                  <span>ตั้งค่า</span>
                </button>
              </nav>
            </div>
          </header>

          <main className="relative z-10 pt-6 sm:pt-8">
            {activePage === 'winners' ? (
              <CheckWinnersView
                config={config}
                winners={winners}
                onRestoreNumber={handleRestoreNumber}
                onResetWinners={handleResetWinners}
                onGoToSlot={() => navigateTo('slot')}
              />
            ) : (
              <SettingsView
                config={config}
                winners={winners}
                onSaveConfig={handleSaveConfig}
                onResetWinners={handleResetWinners}
                onGoToSlot={() => navigateTo('slot')}
                onGoToWinners={() => navigateTo('winners')}
              />
            )}
          </main>
        </>
      )}
    </div>
  );
}
