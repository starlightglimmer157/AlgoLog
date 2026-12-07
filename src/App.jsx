import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  Command,
  FileText,
  Flame,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Tags,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { auth, db, firebaseReady, googleProvider } from './firebase';
import OnboardingFlow from './components/OnboardingFlow';
import PlatformDashboard from './components/PlatformDashboard';
import PatternLibrary from './components/PatternLibrary';
import PracticeArena from './components/PracticeArena';
import BreakdownDonut from './components/BreakdownDonut';
import { MilestoneConfigModal } from './components/MilestoneTracker';
import {
  ActivityAndRevisionCalendar,
  RevisionCelebrationModal,
  RevisionQueueView,
} from './components/RevisionHub';
import {
  addDaysToDateStr,
  applyReviewRating,
  buildReviewQueue,
  getProblemReviewState,
  normalizeDailyCap,
} from './utils/spacedRepetition';
import {
  assignChronologicalSolveOrder,
  compareProblemsChronological,
  computeCurrentStreak,
  deduplicateProblems,
  formatTimestampDate,
  getCodeforcesProblemKey,
  getLocalDateStr,
  getSafeProblemUrl,
  getTimeGreeting,
} from './utils/analytics';
import { fetchCodeforcesUserData, normalizeCodeforcesHandle } from './utils/codeforces';
import {
  generateOwnershipCode,
  verifyPlatformOwnership,
} from './utils/handleVerification';
import { generateProblemInsight } from './utils/aiInsight';
import {
  classifyProblemsWithAI,
  getDeterministicClassification,
  hasValidPrimaryCategory,
} from './utils/aiClassifier';
import { getDeterministicPatternAssignment } from './utils/categories';
import { getAiKeyStatus } from './utils/aiClient';
import AiRecommendPanel from './components/AiRecommendPanel';
import PlannerPage, { PlannerProgressCard } from './components/PlannerPage';

const EXTENSION_ID = import.meta.env.VITE_ALGOLOG_EXT_ID || 'hmmbkhmeglpefdnpkohplakjgonpdagc';
const seedIds = new Set(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p11']);
const SUPPORTED_PLATFORMS = ['LeetCode', 'Codeforces'];

const LEGACY_LOCAL_KEY = 'algolog-problems-v1';
const LEGACY_SETTINGS_KEY = 'algolog-settings-v1';

const scopedKey = (prefix, uid) => `${prefix}:${uid || 'local'}`;

const defaultSettings = {
  handles: {},
  handlesLocked: false,
  platforms: [...SUPPORTED_PLATFORMS],
  customTopics: [],
  lcMilestone: null,
  cfMilestone: null,
  onboardingComplete: false,
  dailyReviewCap: 5,
};

function isSyncedCodeforcesProblem(p) {
  if (!p || p.platform !== 'Codeforces') return false;
  return Boolean(p.syncedHandle || (typeof p.id === 'string' && p.id.startsWith('cf-')));
}

function loadProblemsForScope(uid) {
  const key = scopedKey(LEGACY_LOCAL_KEY, uid);
  try {
    let raw = localStorage.getItem(key);
    if (!raw && !uid) {
      raw = localStorage.getItem(LEGACY_LOCAL_KEY);
    }
    const saved = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(saved)) return [];
    const clean = saved.filter((p) => p && !seedIds.has(p.id));
    if (clean.length !== saved.length) localStorage.setItem(key, JSON.stringify(clean));
    return clean;
  } catch {
    return [];
  }
}

function saveProblemsForScope(uid, rows) {
  try {
    localStorage.setItem(scopedKey(LEGACY_LOCAL_KEY, uid), JSON.stringify(rows));
  } catch {}
}

function loadSettingsForScope(uid) {
  const key = scopedKey(LEGACY_SETTINGS_KEY, uid);
  try {
    let raw = localStorage.getItem(key);
    if (!raw && !uid) {
      raw = localStorage.getItem(LEGACY_SETTINGS_KEY);
    }
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      ...defaultSettings,
      ...parsed,
      handles: parsed.handles && typeof parsed.handles === 'object' ? parsed.handles : {},
      handlesLocked: Boolean(parsed.handlesLocked),
      platforms: [...SUPPORTED_PLATFORMS],
      customTopics: Array.isArray(parsed.customTopics) ? parsed.customTopics : [],
      lcMilestone: parsed.lcMilestone || null,
      cfMilestone: parsed.cfMilestone || null,
      dailyReviewCap: normalizeDailyCap(parsed.dailyReviewCap ?? defaultSettings.dailyReviewCap),
    };
  } catch {
    return defaultSettings;
  }
}

function saveSettingsForScope(uid, next) {
  try {
    localStorage.setItem(scopedKey(LEGACY_SETTINGS_KEY, uid), JSON.stringify(next));
  } catch {}
}

function loadCfDataForScope(uid) {
  try {
    const raw = localStorage.getItem(scopedKey('algolog-cf-data-v1', uid));
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return { handle: '', profile: null, contests: [] };
    return {
      handle: parsed.handle || '',
      profile: parsed.profile || null,
      contests: Array.isArray(parsed.contests) ? parsed.contests : [],
      extensionConnected: Boolean(parsed.extensionConnected),
      authenticatedSolvedCount: Number(parsed.authenticatedSolvedCount) || 0,
      publicSolvedCount: Number(parsed.publicSolvedCount) || 0,
      syncedAt: parsed.syncedAt || '',
    };
  } catch {
    return {
      handle: '',
      profile: null,
      contests: [],
      extensionConnected: false,
      authenticatedSolvedCount: 0,
      publicSolvedCount: 0,
      syncedAt: '',
    };
  }
}

function saveCfDataForScope(uid, cfData) {
  try {
    localStorage.setItem(scopedKey('algolog-cf-data-v1', uid), JSON.stringify(cfData));
  } catch {}
}

function loadPlannerForScope(uid) {
  try {
    const raw = localStorage.getItem(scopedKey('algolog-planner-v1', uid));
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function savePlannerForScope(uid, plan) {
  try {
    localStorage.setItem(scopedKey('algolog-planner-v1', uid), JSON.stringify(plan));
  } catch {}
}

function queryLeetCodeExtension() {
  return new Promise((resolve) => {
    if (
      !window.chrome?.runtime?.sendMessage ||
      !EXTENSION_ID ||
      EXTENSION_ID === 'YOUR_COPIED_EXTENSION_ID'
    ) {
      resolve(null);
      return;
    }
    try {
      window.chrome.runtime.sendMessage(EXTENSION_ID, { type: 'SYNC_ALL_LEETCODE' }, (response) => {
        if (window.chrome.runtime.lastError) resolve(null);
        else resolve(response);
      });
    } catch {
      resolve(null);
    }
  });
}

function compareChronologicalDesc(a, b) {
  return compareProblemsChronological(a, b, false);
}

function samePlatform(value, target) {
  return String(value || '').trim().toLowerCase() === String(target || '').trim().toLowerCase();
}

function problemHasNotes(problem) {
  return Boolean(String(problem?.notes || '').trim()) || Boolean(problem?.aiInsight?.coreTrick);
}

/**
 * Preserves every distinct Codeforces problem (by contestId + index / group /
 * sourceId) while deduplicating LeetCode problems cleanly. Distinct problems
 * that share a title, have no rating, or belong to a gym/private group are
 * never collapsed.
 */
function getCanonicalProblems(rows = []) {
  const supported = (rows || []).filter((p) =>
    p && SUPPORTED_PLATFORMS.some((platform) => samePlatform(platform, p.platform))
  );
  return deduplicateProblems(supported).sort(compareChronologicalDesc);
}

function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(!auth);
  const [authLoading, setAuthLoading] = useState(false);
  const [problems, setProblems] = useState(() => loadProblemsForScope(null));
  const [cfData, setCfData] = useState(() => loadCfDataForScope(null));
  const [view, setView] = useState('Dashboard');
  const [selectedPlatform, setSelectedPlatform] = useState('LeetCode');
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [filter, setFilter] = useState('All platforms');
  const [sortAsc, setSortAsc] = useState(false);
  const [modal, setModal] = useState(false);
  const [milestoneModal, setMilestoneModal] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [notesModalProblem, setNotesModalProblem] = useState(null);
  const [practiceProblem, setPracticeProblem] = useState(null);
  const [practiceIsRevision, setPracticeIsRevision] = useState(false);
  const [celebrationData, setCelebrationData] = useState(null);
  const [mobile, setMobile] = useState(false);
  const [month, setMonth] = useState(new Date());
  const [toast, setToast] = useState('');
  const [settings, setSettings] = useState(() => loadSettingsForScope(null));
  const [syncing, setSyncing] = useState('');
  const [syncMessage, setSyncMessage] = useState('');
  const [syncError, setSyncError] = useState(false);
  const [forceWizard, setForceWizard] = useState(false);
  const [planner, setPlanner] = useState(() => loadPlannerForScope(null));

  const problemsRef = useRef(problems);
  problemsRef.current = problems;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const userRef = useRef(user);
  userRef.current = user;

  const toastTimerRef = useRef(null);
  const searchInputRef = useRef(null);
  const didInitialLcSync = useRef(false);
  const lastAutoSyncedCfHandle = useRef('');
  const syncControllersRef = useRef({});
  const syncGenRef = useRef({ Codeforces: 0, LeetCode: 0 });
  const autoClassifyRef = useRef(null);

  const notify = useCallback((s) => {
    setToast(s);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 3000);
  }, []);

  const abortSync = useCallback((platform) => {
    if (syncControllersRef.current[platform]) {
      syncControllersRef.current[platform].abort();
      delete syncControllersRef.current[platform];
    }
    syncGenRef.current[platform] = (syncGenRef.current[platform] || 0) + 1;
  }, []);

  const insightInFlightRef = useRef(new Set());
  const classificationInFlightRef = useRef(new Set());
  const reclassifiedOnceRef = useRef(new Set());

  const needsClassification = useCallback((p) => {
    if (!p || !p.id || !p.title) return false;
    if (!hasValidPrimaryCategory(p)) return true;
    if (p.categorizedBy === 'ai') return false;
    return !reclassifiedOnceRef.current.has(p.id);
  }, []);

  const autoClassifyRows = useCallback((rows) => {
    const classify = autoClassifyRef.current;
    if (!classify || !rows?.length) return;
    Promise.resolve()
      .then(() => classify(rows))
      .catch((err) => console.warn('[auto-classify]', err?.message || err));
  }, []);

  const autoGenerateInsights = useCallback((rows) => {
    if (!rows?.length || !getAiKeyStatus().ready) return;
    const pending = rows
      .filter((p) => p?.id && p?.title && !p.aiInsight?.coreTrick && !insightInFlightRef.current.has(p.id))
      .slice(0, 8);
    if (!pending.length) return;

    pending.forEach((p) => insightInFlightRef.current.add(p.id));
    (async () => {
      for (const problem of pending) {
        try {
          const aiInsight = await generateProblemInsight(problem);
          const activeUser = userRef.current;
          if (activeUser && db) {
            await setDoc(
              doc(db, 'users', activeUser.uid, 'problems', problem.id),
              { aiInsight },
              { merge: true }
            );
          }
          setProblems((prev) => {
            const next = prev.map((x) => (x.id === problem.id ? { ...x, aiInsight } : x));
            if (!activeUser || !db) saveProblemsForScope(null, next);
            return next;
          });
        } catch (err) {
          console.warn('[auto-insight]', err?.message || err);
        } finally {
          insightInFlightRef.current.delete(problem.id);
        }
      }
    })();
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'Escape') {
        if (confirmDialog) setConfirmDialog(null);
        else if (milestoneModal) setMilestoneModal(null);
        else if (modal) setModal(false);
        else if (notesModalProblem) setNotesModalProblem(null);
        else if (celebrationData) setCelebrationData(null);
        else if (document.activeElement === searchInputRef.current) {
          setSearchFocused(false);
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDialog, milestoneModal, modal, notesModalProblem, celebrationData]);

  useEffect(() => {
    if (!authReady) return;
    saveSettingsForScope(user?.uid || null, settings);
  }, [settings, user?.uid, authReady]);

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    let prevUid = '__init__';
    return onAuthStateChanged(auth, async (u) => {
      const nextUid = u?.uid || null;
      if (prevUid !== '__init__' && prevUid !== nextUid) {
        abortSync('Codeforces');
        abortSync('LeetCode');
        didInitialLcSync.current = false;
        lastAutoSyncedCfHandle.current = '';
        setSyncing('');
        setSyncMessage('');
        setSyncError(false);
        setPracticeProblem(null);
        setNotesModalProblem(null);
      }
      prevUid = nextUid;
      setUser(u);

      if (u && db) {
        setProblems([]);
        setCfData({ handle: '', profile: null, contests: [] });
        setSettings(defaultSettings);
        setPlanner(loadPlannerForScope(u.uid));

        try {
          const userSnap = await getDoc(doc(db, 'users', u.uid));
          if (userSnap.exists()) {
            const data = userSnap.data();
            if (data.settings || data.handlesLocked !== undefined) {
              const loadedSettings = {
                ...defaultSettings,
                ...(data.settings || {}),
                handles: data.settings?.handles || {},
                handlesLocked:
                  data.handlesLocked !== undefined
                    ? Boolean(data.handlesLocked)
                    : Boolean(data.settings?.handlesLocked),
                platforms: [...SUPPORTED_PLATFORMS],
                customTopics: Array.isArray(data.settings?.customTopics) ? data.settings.customTopics : [],
                lcMilestone: data.settings?.lcMilestone || null,
                cfMilestone: data.settings?.cfMilestone || null,
              };
              setSettings((prev) =>
                prev.onboardingComplete && !loadedSettings.onboardingComplete ? prev : loadedSettings
              );
            }
            if (data.cfData) {
              setCfData({
                handle: data.cfData.handle || '',
                profile: data.cfData.profile || null,
                contests: Array.isArray(data.cfData.contests) ? data.cfData.contests : [],
              });
            }
            if (data.planner && Array.isArray(data.planner.items)) {
              setPlanner(data.planner);
              savePlannerForScope(u.uid, data.planner);
            }
          }
        } catch (err) {
          console.error('[firestore] settings load error:', err);
        }
      } else {
        setProblems(loadProblemsForScope(null));
        setSettings(loadSettingsForScope(null));
        setCfData(loadCfDataForScope(null));
        setPlanner(loadPlannerForScope(null));
      }
      setAuthReady(true);
    });
  }, [abortSync]);

  useEffect(() => {
    if (!authReady) return;
    if (!user || !db) {
      saveProblemsForScope(null, problems);
      return;
    }
    const q = collection(db, 'users', user.uid, 'problems');
    return onSnapshot(
      q,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((p) => !seedIds.has(p.id))
          .sort(compareChronologicalDesc);
        setProblems(rows);
      },
      (err) => {
        console.error('[firestore] snapshot error:', err);
        notify(`Firestore error: ${err.code}`);
      }
    );
  }, [user, authReady, notify]);

  useEffect(() => {
    if (!authReady) return;
    if (!user || !db) {
      saveCfDataForScope(null, cfData);
    }
  }, [cfData, user, authReady]);

  useEffect(() => {
    if (!authReady) return;
    if (!user || !db) {
      savePlannerForScope(null, planner);
    }
  }, [planner, user, authReady]);

  const handleSignIn = async (intent = 'login') => {
    if (authLoading || user) return true;
    if (!firebaseReady) {
      notify('Add Firebase keys to .env.local and restart Vite');
      return false;
    }
    setAuthLoading(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      if (credential?.user) {
        setUser(credential.user);
        userRef.current = credential.user;
      }
      notify(intent === 'signup' ? 'Account ready — connect your profiles' : 'Signed in with Google');
      return true;
    } catch (error) {
      if (error?.code !== 'auth/popup-closed-by-user') {
        notify(`${error?.code || 'auth/error'}: ${error?.message || 'Sign-in failed'}`);
      }
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      abortSync('Codeforces');
      abortSync('LeetCode');
      if (auth) await signOut(auth);
      setUser(null);
      setProblems(loadProblemsForScope(null));
      setSettings(loadSettingsForScope(null));
      setCfData(loadCfDataForScope(null));
      setPlanner(loadPlannerForScope(null));
      setPracticeProblem(null);
      setNotesModalProblem(null);
      lastAutoSyncedCfHandle.current = '';
      didInitialLcSync.current = false;
      setForceWizard(true);
      notify('Signed out');
    } catch {
      notify('Sign out failed');
    }
  };

  const saveSettings = useCallback(async (nextOrUpdater) => {
    const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(settingsRef.current) : nextOrUpdater;
    setSettings(next);
    settingsRef.current = next;
    const activeUser = userRef.current;
    if (activeUser && db) {
      try {
        await setDoc(
          doc(db, 'users', activeUser.uid),
          { settings: next, handlesLocked: Boolean(next.handlesLocked) },
          { merge: true }
        );
      } catch (err) {
        console.error('[firestore] saveSettings error:', err);
      }
    }
    return next;
  }, []);

  const clearCodeforcesSyncedState = useCallback(async () => {
    const activeUser = userRef.current;
    const staleCfDocs = problemsRef.current.filter(isSyncedCodeforcesProblem);

    setProblems((prev) => prev.filter((p) => !isSyncedCodeforcesProblem(p)));
    setCfData({ handle: '', profile: null, contests: [] });
    setSyncMessage('');
    setSyncError(false);

    if (notesModalProblem && isSyncedCodeforcesProblem(notesModalProblem)) {
      setNotesModalProblem(null);
    }
    if (practiceProblem && isSyncedCodeforcesProblem(practiceProblem)) {
      setPracticeProblem(null);
      setPracticeIsRevision(false);
    }

    if (activeUser && db) {
      try {
        for (let offset = 0; offset < staleCfDocs.length; offset += 400) {
          const batch = writeBatch(db);
          staleCfDocs.slice(offset, offset + 400).forEach((p) => {
            batch.delete(doc(db, 'users', activeUser.uid, 'problems', p.id));
          });
          await batch.commit();
        }
        await setDoc(
          doc(db, 'users', activeUser.uid),
          { cfData: { handle: '', profile: null, contests: [] } },
          { merge: true }
        );
      } catch (err) {
        console.error('[firestore] clearCodeforces error:', err);
      }
    } else {
      const cleaned = problemsRef.current.filter((p) => !isSyncedCodeforcesProblem(p));
      saveProblemsForScope(null, cleaned);
      saveCfDataForScope(null, { handle: '', profile: null, contests: [] });
    }
  }, [notesModalProblem, practiceProblem]);

  const syncProfile = useCallback(
    async (platform, { silent = false, overrideHandle = null, forceRefresh = false } = {}) => {
      const rawHandle = (overrideHandle ?? settingsRef.current.handles?.[platform] ?? '').trim();
      if (!rawHandle && platform !== 'LeetCode') {
        if (!silent) {
          setSyncError(true);
          setSyncMessage(`Enter your ${platform} handle first.`);
        }
        return;
      }

      if (platform === 'Codeforces' && forceRefresh) {
        if (!silent) setSyncMessage('Force refreshing from Codeforces…');
        try {
          localStorage.removeItem(scopedKey('algolog-cf-data-v1', userRef.current?.uid || null));
        } catch {}
        setCfData({ handle: '', profile: null, contests: [] });
      }

      abortSync(platform);
      const controller = new AbortController();
      syncControllersRef.current[platform] = controller;
      const myGen = syncGenRef.current[platform];

      setSyncing(platform);
      if (!silent) {
        setSyncMessage('');
        setSyncError(false);
      }

      const activeUser = userRef.current;

      try {
        if (platform === 'Codeforces') {
          const cleanInputHandle = normalizeCodeforcesHandle(rawHandle);
          if (!cleanInputHandle) return;

          const activeNormalized = (cfData.handle || '').toLowerCase();
          const targetNormalized = cleanInputHandle.toLowerCase();
          const handleChanged = Boolean(activeNormalized && activeNormalized !== targetNormalized);

          if (handleChanged) {
            await clearCodeforcesSyncedState();
          }

          if (syncGenRef.current[platform] !== myGen) return;

          const result = await fetchCodeforcesUserData(cleanInputHandle, { signal: controller.signal });
          if (syncGenRef.current[platform] !== myGen) return;

          lastAutoSyncedCfHandle.current = result.handle;

          const sameHandleExisting = new Map();
          const staleCfIdsToDelete = [];

          for (const p of problemsRef.current) {
            if (!isSyncedCodeforcesProblem(p)) continue;
            const pHandle = (p.syncedHandle || '').toLowerCase();
            const belongsToTarget = pHandle === result.normalizedHandle || (!pHandle && !handleChanged);
            if (belongsToTarget) {
              const key = getCodeforcesProblemKey(p);
              if (key && !sameHandleExisting.has(key)) sameHandleExisting.set(key, p);
            } else {
              staleCfIdsToDelete.push(p.id);
            }
          }

          const importedIds = new Set();
          let newCount = 0;

          const mergedCfProblems = result.problems.map((p) => {
            importedIds.add(p.id);
            const matchKey = getCodeforcesProblemKey(p);
            const existing = sameHandleExisting.get(matchKey) || sameHandleExisting.get(p.id);
            if (!existing) {
              newCount++;
              return p;
            }
            const rev = getProblemReviewState(existing);
            const revState = rev.status === 'mastered' ? 'mastered' : 'active';
            return {
              ...p,
              solvedAt: p.solvedTimestamp ? p.solvedAt : existing.solvedAt || p.solvedAt,
              solvedTimestamp: p.solvedTimestamp || existing.solvedTimestamp || 0,
              solvedAtEstimated: p.solvedTimestamp ? false : existing.solvedAtEstimated ?? true,
              latestAcId: p.latestAcId || existing.latestAcId || null,
              submittedCode: existing.submittedCode || '',
              submittedLangLabel: existing.submittedLangLabel || '',
              topics: existing.customAssigned ? existing.topics : p.topics,
              primaryCategory: existing.primaryCategory || p.primaryCategory || null,
              subPattern: existing.subPattern || p.subPattern || '',
              categorizedAt: existing.categorizedAt || null,
              categorizedBy: existing.categorizedBy || null,
              notes: existing.notes || p.notes,
              savedCode: existing.savedCode || '',
              savedLang: existing.savedLang || 'cpp',
              reviewState: revState,
              mastered: rev.status === 'mastered',
              masteredAt: existing.masteredAt || null,
              lastReviewedAt: existing.lastReviewedAt || null,
              lastPracticedAt: existing.lastPracticedAt || '',
              reviewStage: rev.reviewStage,
              nextReviewDate: rev.nextReviewDate,
              reviewCount: rev.reviewCount,
              reviewDates: rev.nextReviewDate ? [rev.nextReviewDate] : [],
            };
          });

          for (const p of problemsRef.current) {
            if (isSyncedCodeforcesProblem(p) && !importedIds.has(p.id)) {
              staleCfIdsToDelete.push(p.id);
            }
          }
          const uniqueStaleIds = [...new Set(staleCfIdsToDelete)];

          const nonSyncedCfAndOthers = problemsRef.current.filter((p) => !isSyncedCodeforcesProblem(p));
          const nextRows = [...nonSyncedCfAndOthers, ...mergedCfProblems].sort(compareChronologicalDesc);

          const nextCfData = {
            handle: result.handle,
            profile: result.profile,
            contests: result.contests,
            extensionConnected: Boolean(result.extensionConnected),
            authenticatedSolvedCount: Number(result.authenticatedSolvedCount) || 0,
            publicSolvedCount: Number(result.publicSolvedCount) || 0,
            syncedAt: new Date().toISOString(),
            excludedCounts: result.excludedCounts || { gym: 0, ongoing: 0, privateContest: 0 },
          };

          if (syncGenRef.current[platform] !== myGen) return;

          setCfData(nextCfData);
          setProblems(nextRows);

          if (activeUser && db) {
            for (let offset = 0; offset < uniqueStaleIds.length; offset += 400) {
              const delBatch = writeBatch(db);
              uniqueStaleIds.slice(offset, offset + 400).forEach((id) => {
                delBatch.delete(doc(db, 'users', activeUser.uid, 'problems', id));
              });
              await delBatch.commit();
            }
            for (let offset = 0; offset < mergedCfProblems.length; offset += 400) {
              const batch = writeBatch(db);
              mergedCfProblems.slice(offset, offset + 400).forEach((p) => {
                batch.set(doc(db, 'users', activeUser.uid, 'problems', p.id), p, { merge: true });
              });
              await batch.commit();
            }
            await setDoc(doc(db, 'users', activeUser.uid), { cfData: nextCfData }, { merge: true });
          } else {
            saveProblemsForScope(null, nextRows);
            saveCfDataForScope(null, nextCfData);
          }

          autoClassifyRows(mergedCfProblems);
          autoGenerateInsights(mergedCfProblems.filter((p) => !p.aiInsight?.coreTrick));

          if (!silent) {
            const privateCount = Number(result.authenticatedSolvedCount) || 0;
            const extensionNote = result.extensionConnected
              ? ` · ${privateCount} via authenticated browser history`
              : ' · install the AlgoLog extension for private-group solves';
            setSyncError(false);
            setSyncMessage(
              `Synced @${result.handle}: ${mergedCfProblems.length} verified problems & ${result.contests.length} rated contests${extensionNote}.`
            );
            notify(`${mergedCfProblems.length} Codeforces problems synced`);
          } else if (newCount > 0) {
            notify(`Auto-synced ${newCount} new Codeforces problem${newCount === 1 ? '' : 's'}`);
          }
          return;
        }

        if (platform === 'LeetCode') {
          let imported = [];
          const extResult = await queryLeetCodeExtension();
          if (syncGenRef.current[platform] !== myGen) return;

          if (extResult) {
            if (!extResult.ok) throw new Error(extResult.error);
            imported = extResult.questions.map((q) => {
              const rawTs = Number(q.solvedTimestamp) || 0;
              const ts = rawTs > 1e12 ? Math.floor(rawTs / 1000) : rawTs;
              const dateStr = ts ? formatTimestampDate(ts) : '';
              const nextReviewDate = ts ? formatTimestampDate(ts + 86400) : null;
              return {
                id: `lc-${q.titleSlug}`,
                sourceId: q.titleSlug,
                platform: 'LeetCode',
                title: q.title,
                number: q.frontendQuestionId || '',
                difficulty: q.difficulty || 'Unrated',
                topics: q.topicTags?.map((t) => t.name) || [],
                tags: q.topicTags?.map((t) => t.name) || [],
                solvedAt: dateStr,
                solvedTimestamp: ts,
                solvedAtEstimated: ts === 0,
                latestAcId: q.latestAcId || null,
                attempts: 1,
                notes: '',
                url: `https://leetcode.com/problems/${q.titleSlug}/`,
                reviewState: 'active',
                reviewStage: 0,
                nextReviewDate,
                reviewCount: 0,
                reviewDates: nextReviewDate ? [nextReviewDate] : [],
              };
            });
          } else {
            if (!rawHandle) return;
            const queryText = `
              query userSync($username: String!) {
                matchedUser(username: $username) { username }
                recentAcSubmissionList(username: $username, limit: 50) {
                  id
                  title
                  titleSlug
                  timestamp
                }
              }
            `;
            const res = await fetch('/api/leetcode', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ query: queryText, variables: { username: rawHandle } }),
              signal: controller.signal,
            });
            if (!res.ok) throw new Error(`LeetCode proxy responded with HTTP ${res.status}`);
            const json = await res.json();
            if (!json.data?.matchedUser) throw new Error(`No public LeetCode profile found for "${rawHandle}".`);

            const list = json.data.recentAcSubmissionList || [];
            const uniqueBySlug = new Map();
            for (const submission of list) {
              if (!submission?.titleSlug) continue;
              const prev = uniqueBySlug.get(submission.titleSlug);
              const prevTs = Number(prev?.timestamp) || Infinity;
              const nextTs = Number(submission.timestamp) || Infinity;
              if (!prev || nextTs < prevTs) uniqueBySlug.set(submission.titleSlug, submission);
            }
            const unique = [...uniqueBySlug.values()].sort(
              (a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0)
            );
            let details = {};
            const safeSlugs = unique.map((x) => x.titleSlug).filter((s) => /^[a-z0-9-]+$/.test(s));

            for (let i = 0; i < safeSlugs.length; i += 20) {
              const chunk = safeSlugs.slice(i, i + 20);
              if (!chunk.length) continue;
              try {
                const detailQuery = `query { ${chunk
                  .map(
                    (slug, idx) =>
                      `q${i + idx}: question(titleSlug: "${slug}") { questionFrontendId difficulty topicTags { name } }`
                  )
                  .join(' ')} }`;
                const detailRes = await fetch('/api/leetcode', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ query: detailQuery }),
                  signal: controller.signal,
                });
                if (detailRes.ok) {
                  const chunkData = (await detailRes.json()).data || {};
                  details = { ...details, ...chunkData };
                }
              } catch (err) {
                if (err?.name === 'AbortError') throw err;
              }
            }

            imported = unique.map((x) => {
              const slugIdx = safeSlugs.indexOf(x.titleSlug);
              const q = slugIdx !== -1 ? details[`q${slugIdx}`] : null;
              const ts = Number(x.timestamp) || 0;
              const dateStr = ts ? formatTimestampDate(ts) : getLocalDateStr(0);
              const nextReviewDate = ts ? formatTimestampDate(ts + 86400) : null;
              return {
                id: `lc-${x.titleSlug}`,
                sourceId: x.titleSlug,
                platform: 'LeetCode',
                title: x.title,
                number: q?.questionFrontendId || '',
                difficulty: q?.difficulty || 'Unrated',
                topics: q?.topicTags?.map((t) => t.name) || [],
                tags: q?.topicTags?.map((t) => t.name) || [],
                solvedAt: dateStr,
                solvedTimestamp: ts,
                latestAcId: x.id || null,
                attempts: 1,
                notes: '',
                url: `https://leetcode.com/problems/${x.titleSlug}/`,
                reviewState: 'active',
                reviewStage: 0,
                nextReviewDate,
                reviewCount: 0,
                reviewDates: nextReviewDate ? [nextReviewDate] : [],
              };
            });
          }

          if (syncGenRef.current[platform] !== myGen) return;

          const existingMap = new Map(problemsRef.current.map((p) => [p.id, p]));
          let newCount = 0;

          imported.forEach((p) => {
            const existing = existingMap.get(p.id);
            if (!existing) newCount++;
            const existingRevState = existing ? getProblemReviewState(existing) : null;
            let mergedItem = p;
            if (existing) {
              const existingTs = Number(existing.solvedTimestamp) || 0;
              const nextTs = Number(p.solvedTimestamp) || 0;
              const existingIsExact = existingTs > 0 && !existing.solvedAtEstimated;
              let mergedTs = 0;
              if (nextTs > 0 && existingIsExact) mergedTs = Math.min(existingTs, nextTs);
              else if (nextTs > 0) mergedTs = nextTs;
              else if (existingIsExact) mergedTs = existingTs;
              else mergedTs = existingTs || 0;
              mergedItem = {
                ...p,
                solvedAt: mergedTs ? formatTimestampDate(mergedTs) : '',
                solvedTimestamp: mergedTs,
                solvedAtEstimated: nextTs > 0 ? false : !existingIsExact,
                latestAcId: p.latestAcId || existing.latestAcId || null,
                submittedCode: existing.submittedCode || '',
                submittedLangLabel: existing.submittedLangLabel || '',
                topics: existing.customAssigned ? existing.topics : p.topics,
                primaryCategory: existing.primaryCategory || p.primaryCategory || null,
                subPattern: existing.subPattern || p.subPattern || '',
                categorizedAt: existing.categorizedAt || null,
                categorizedBy: existing.categorizedBy || null,
                notes: existing.notes || p.notes,
                savedCode: existing.savedCode || '',
                savedLang: existing.savedLang || 'cpp',
                reviewState: existingRevState.status === 'mastered' ? 'mastered' : 'active',
                mastered: existingRevState.status === 'mastered',
                masteredAt: existing.masteredAt || null,
                lastReviewedAt: existing.lastReviewedAt || null,
                reviewStage: existingRevState.reviewStage,
                nextReviewDate: existingRevState.nextReviewDate,
                reviewCount: existingRevState.reviewCount,
                reviewDates: existingRevState.nextReviewDate ? [existingRevState.nextReviewDate] : [],
              };
            }
            existingMap.set(p.id, mergedItem);
          });

          const lcRows = [...existingMap.values()].filter((p) => p.platform === 'LeetCode');
          const otherRows = problemsRef.current.filter((p) => p.platform !== 'LeetCode');
          const timestampBefore = new Map(lcRows.map((p) => [p.id, Number(p.solvedTimestamp) || 0]));
          const orderedLcRows = assignChronologicalSolveOrder(lcRows);

          const rows = [...otherRows, ...orderedLcRows].sort(compareChronologicalDesc);
          const importedIds = new Set(imported.map((p) => p.id));
          const rowsToPersist = orderedLcRows.filter(
            (row) =>
              importedIds.has(row.id) ||
              Number(row.solvedTimestamp || 0) !== (timestampBefore.get(row.id) || 0)
          );

          if (activeUser && db) {
            for (let offset = 0; offset < rowsToPersist.length; offset += 400) {
              const batch = writeBatch(db);
              rowsToPersist.slice(offset, offset + 400).forEach((row) => {
                batch.set(doc(db, 'users', activeUser.uid, 'problems', row.id), row, { merge: true });
              });
              await batch.commit();
            }
          } else {
            setProblems(rows);
            saveProblemsForScope(null, rows);
          }

          autoClassifyRows(rowsToPersist);
          autoGenerateInsights(rowsToPersist.filter((p) => !p.aiInsight?.coreTrick));

          if (window.chrome?.runtime?.sendMessage && EXTENSION_ID && EXTENSION_ID !== 'YOUR_COPIED_EXTENSION_ID') {
            const needCode = orderedLcRows
              .filter((p) => p.latestAcId && !p.submittedCode)
              .sort((a, b) => compareProblemsChronological(a, b, false))
              .slice(0, 8);
            if (needCode.length) {
              (async () => {
                for (const item of needCode) {
                  try {
                    const resp = await new Promise((resolve) => {
                      window.chrome.runtime.sendMessage(
                        EXTENSION_ID,
                        { type: 'FETCH_LC_SUBMISSION_CODE', submissionId: item.latestAcId },
                        (r) => resolve(window.chrome.runtime.lastError || !r?.ok ? null : r)
                      );
                    });
                    const details = resp?.details;
                    if (!details?.code) continue;
                    const submittedCode = details.code;
                    const submittedLangLabel = details.lang?.verboseName || details.lang?.name || '';
                    if (activeUser && db) {
                      await setDoc(
                        doc(db, 'users', activeUser.uid, 'problems', item.id),
                        { submittedCode, submittedLangLabel },
                        { merge: true }
                      );
                    } else {
                      setProblems((prev) => {
                        const next = prev.map((x) =>
                          x.id === item.id ? { ...x, submittedCode, submittedLangLabel } : x
                        );
                        saveProblemsForScope(null, next);
                        return next;
                      });
                    }
                  } catch {}
                }
              })();
            }
          }

          if (!silent) {
            setSyncError(false);
            setSyncMessage(`Synced ${imported.length} LeetCode problems (${newCount} new).`);
            notify(`${imported.length} LeetCode problems synced`);
          } else if (newCount > 0) {
            notify(`Auto-synced ${newCount} new LeetCode problem${newCount === 1 ? '' : 's'}`);
          }
          return;
        }

        if (!silent) notify(`${platform} dashboard ready — log problems manually`);
      } catch (e) {
        if (e?.name === 'AbortError') return;
        console.error(`[sync:${platform}]`, e);
        if (!silent) {
          setSyncError(true);
          setSyncMessage(e.message || `Failed to sync ${platform}`);
        }
      } finally {
        if (syncGenRef.current[platform] === myGen) {
          setSyncing((curr) => (curr === platform ? '' : curr));
          delete syncControllersRef.current[platform];
        }
      }
    },
    [abortSync, autoClassifyRows, autoGenerateInsights, cfData.handle, clearCodeforcesSyncedState, notify]
  );

  useEffect(() => {
    if (!authReady || didInitialLcSync.current) return;
    if (!settings.handles?.LeetCode && EXTENSION_ID === 'YOUR_COPIED_EXTENSION_ID') return;
    didInitialLcSync.current = true;
    syncProfile('LeetCode', { silent: true });
  }, [authReady, settings.handles?.LeetCode, syncProfile]);

  useEffect(() => {
    if (!authReady) return;
    const cfHandle = (settings.handles?.Codeforces || '').trim();
    if (!cfHandle || cfHandle === lastAutoSyncedCfHandle.current) return;
    lastAutoSyncedCfHandle.current = cfHandle;
    syncProfile('Codeforces', { silent: true, overrideHandle: cfHandle, forceRefresh: true });
  }, [authReady, settings.handles?.Codeforces, syncProfile]);

  useEffect(() => {
    const onAutoSync = () => syncProfile('LeetCode', { silent: true });
    window.addEventListener('algolog:auto-sync', onAutoSync);
    return () => window.removeEventListener('algolog:auto-sync', onAutoSync);
  }, [syncProfile]);

  const handleSaveHandleFromSettings = async (platform, rawValue) => {
    const trimmed = String(rawValue || '').trim();
    if (platform === 'Codeforces') {
      if (!trimmed) {
        await confirmAndDisconnectHandle('Codeforces');
        return;
      }
      let cleanHandle = '';
      try {
        cleanHandle = normalizeCodeforcesHandle(trimmed);
      } catch (err) {
        setSyncError(true);
        setSyncMessage(err.message);
        return;
      }

      const prevHandle = (settingsRef.current.handles?.Codeforces || '').trim();
      if (prevHandle && prevHandle.toLowerCase() !== cleanHandle.toLowerCase()) {
        await clearCodeforcesSyncedState();
      }
      lastAutoSyncedCfHandle.current = cleanHandle;
      await saveSettings((prev) => ({
        ...prev,
        handles: { ...prev.handles, Codeforces: cleanHandle },
      }));
      await syncProfile('Codeforces', { silent: false, overrideHandle: cleanHandle, forceRefresh: true });
      return;
    }

    await saveSettings((prev) => ({
      ...prev,
      handles: { ...prev.handles, [platform]: trimmed },
    }));
    if (platform === 'LeetCode' && trimmed) {
      await syncProfile('LeetCode', { silent: false, overrideHandle: trimmed });
    } else if (trimmed) {
      notify(`Saved ${platform} handle`);
    }
  };

  const confirmAndDisconnectHandle = (platformName) => {
    const existingHandle = settingsRef.current.handles?.[platformName];
    if (!existingHandle) return;
    setConfirmDialog({
      title: `Disconnect ${platformName} Account?`,
      message:
        platformName === 'Codeforces'
          ? `Disconnect "${existingHandle}" from Codeforces? Synced Codeforces submissions and contest history for this handle will be cleared so another handle cannot mix with it.`
          : `Disconnect "${existingHandle}" from ${platformName}?`,
      confirmLabel: 'Disconnect Account',
      danger: true,
      onConfirm: async () => {
        if (platformName === 'Codeforces') {
          abortSync('Codeforces');
          lastAutoSyncedCfHandle.current = '';
          await clearCodeforcesSyncedState();
        }
        await saveSettings((prev) => {
          const nextHandles = { ...(prev.handles || {}) };
          delete nextHandles[platformName];
          return { ...prev, handles: nextHandles };
        });
        notify(`Disconnected ${platformName} account`);
      },
    });
  };

  const updateProblemFields = async (p, patch, { silent = false } = {}) => {
    const updated = { ...p, ...patch };
    try {
      if (user && db) {
        // Persist only the changed keys so concurrent updates (submitted code,
        // review state, notes) never clobber each other.
        await setDoc(doc(db, 'users', user.uid, 'problems', p.id), patch, { merge: true });
      } else {
        setProblems((prev) => {
          const rows = prev.map((x) => (x.id === p.id ? { ...x, ...patch } : x));
          saveProblemsForScope(null, rows);
          return rows;
        });
      }
      setNotesModalProblem((curr) => (curr?.id === p.id ? { ...curr, ...patch } : curr));
      setPracticeProblem((curr) => (curr?.id === p.id ? { ...curr, ...patch } : curr));
      if (patch.submittedCode && !updated.aiInsight?.coreTrick) {
        autoGenerateInsights([updated]);
      }
      if (!silent) notify('Saved');
    } catch (err) {
      console.error('[updateProblemFields]', err);
      notify('Could not save changes');
    }
  };

  const savePlanner = async (nextPlan) => {
    setPlanner(nextPlan);
    savePlannerForScope(user?.uid || null, nextPlan);
    if (user && db) {
      try {
        await setDoc(doc(db, 'users', user.uid), { planner: nextPlan }, { merge: true });
      } catch (err) {
        console.error('[firestore] savePlanner error:', err);
        notify('Could not save the plan');
        return;
      }
    }
    notify(nextPlan ? 'Planner updated' : 'Plan removed');
  };

  const persistClassifications = useCallback(async (assignments = []) => {
    if (!assignments.length) return;
    const byId = new Map(assignments.map((a) => [a.id, a]));
    const stampedAt = new Date().toISOString();

    const activeUser = userRef.current;

    if (activeUser && db) {
      const ids = [...byId.keys()];
      for (let offset = 0; offset < ids.length; offset += 400) {
        const batch = writeBatch(db);
        ids.slice(offset, offset + 400).forEach((id) => {
          const assignment = byId.get(id);
          batch.set(
            doc(db, 'users', activeUser.uid, 'problems', id),
            {
              primaryCategory: assignment.primaryCategory,
              subPattern: assignment.subPattern || '',
              categorizedAt: stampedAt,
              categorizedBy: assignment.categorizedBy || 'auto',
            },
            { merge: true }
          );
        });
        await batch.commit();
      }
    }

    setProblems((prev) => {
      const next = prev.map((p) => {
        const assignment = byId.get(p.id);
        return assignment
          ? {
              ...p,
              primaryCategory: assignment.primaryCategory,
              subPattern: assignment.subPattern || '',
              categorizedAt: stampedAt,
              categorizedBy: assignment.categorizedBy || 'auto',
            }
          : p;
      });
      if (!activeUser || !db) saveProblemsForScope(null, next);
      return next;
    });
  }, []);

  const classifyProblemRows = useCallback(
    async (rows) => {
      const pending = (rows || []).filter(
        (p) => needsClassification(p) && !classificationInFlightRef.current.has(p.id)
      );
      if (!pending.length) return 0;

      pending.forEach((p) => {
        classificationInFlightRef.current.add(p.id);
        reclassifiedOnceRef.current.add(p.id);
      });
      try {
        const ruleAssigned = [];
        const aiPending = [];
        for (const p of pending) {
          if (getDeterministicPatternAssignment(p)) ruleAssigned.push(p);
          else aiPending.push(p);
        }

        if (ruleAssigned.length) {
          const deterministic = ruleAssigned
            .map(getDeterministicClassification)
            .filter((a) => a.id && a.primaryCategory);
          if (deterministic.length) await persistClassifications(deterministic);
        }

        let assignments = [];
        if (aiPending.length && getAiKeyStatus().ready) {
          assignments = await classifyProblemsWithAI(aiPending, {
            batchSize: 25,
            onBatch: persistClassifications,
          });
        }

        const assignedIds = new Set(assignments.map((a) => a.id));
        const fallback = aiPending
          .filter((p) => !assignedIds.has(p.id))
          .map(getDeterministicClassification)
          .filter((a) => a.id && a.primaryCategory);

        if (fallback.length) await persistClassifications(fallback);
        return pending.length;
      } finally {
        pending.forEach((p) => classificationInFlightRef.current.delete(p.id));
      }
    },
    [needsClassification, persistClassifications]
  );

  autoClassifyRef.current = classifyProblemRows;

  const addProblem = async (p) => {
    const nextRev = addDaysToDateStr(p.solvedAt, 1);
    const row = {
      ...p,
      solvedTimestamp: Math.floor(Date.now() / 1000),
      createdAt: new Date().toISOString(),
      reviewState: 'active',
      mastered: false,
      masteredAt: null,
      lastReviewedAt: null,
      reviewStage: 0,
      nextReviewDate: nextRev,
      reviewCount: 0,
      reviewDates: [nextRev],
    };
    try {
      if (user && db) {
        const ref = await addDoc(collection(db, 'users', user.uid, 'problems'), row);
        const created = { ...row, id: ref.id };
        autoClassifyRows([created]);
        autoGenerateInsights([created]);
      } else {
        const created = { ...row, id: crypto.randomUUID() };
        setProblems((prev) => {
          const rows = [created, ...prev];
          saveProblemsForScope(null, rows);
          return rows;
        });
        autoClassifyRows([created]);
        autoGenerateInsights([created]);
      }
      setModal(false);
      notify('Problem added to your log');
    } catch (err) {
      console.error('[addProblem]', err);
      notify('Could not add problem');
    }
  };

  const removeProblem = async (id) => {
    try {
      if (user && db) {
        await deleteDoc(doc(db, 'users', user.uid, 'problems', id));
      } else {
        setProblems((prev) => {
          const rows = prev.filter((p) => p.id !== id);
          saveProblemsForScope(null, rows);
          return rows;
        });
      }
      setNotesModalProblem(null);
      notify('Problem removed');
    } catch (err) {
      console.error('[removeProblem]', err);
      notify('Could not remove problem');
    }
  };

  const uniqueProblems = useMemo(() => getCanonicalProblems(problems), [problems]);

  useEffect(() => {
    if (!authReady) return;
    const pending = uniqueProblems.filter(needsClassification);
    if (pending.length) autoClassifyRows(pending);
  }, [uniqueProblems, authReady, autoClassifyRows, needsClassification]);

  const quickSearchMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return uniqueProblems
      .filter((p) =>
        `${p.title} ${p.number} ${p.platform} ${(p.topics || []).join(' ')}`.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [uniqueProblems, search]);

  const topics = useMemo(() => {
    const counts = {};
    uniqueProblems.forEach((p) => (p.topics || []).forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [uniqueProblems]);

  const attempts = useMemo(
    () => uniqueProblems.reduce((n, p) => n + Math.max(1, Number(p.attempts) || 1), 0),
    [uniqueProblems]
  );

  const dailyReviewCap = normalizeDailyCap(settings.dailyReviewCap);

  const reviewQueue = useMemo(() => {
    const built = buildReviewQueue(uniqueProblems, { dailyCap: dailyReviewCap });
    if (built && Array.isArray(built.queue)) return built;
    return {
      todayStr: getLocalDateStr(0),
      dailyCap: dailyReviewCap,
      target: dailyReviewCap,
      queue: [],
      completedToday: [],
      newToday: [],
      dueReviews: [],
      scheduledCount: 0,
      completedCount: 0,
      remainingCount: 0,
    };
  }, [uniqueProblems, dailyReviewCap]);

  const due = reviewQueue.remainingCount;

  const streak = useMemo(() => computeCurrentStreak(uniqueProblems), [uniqueProblems]);

  const persistReviewRating = async (problem, rating, { silent = false } = {}) => {
    const advancement = applyReviewRating(problem, rating);
    await updateProblemFields(
      problem,
      {
        reviewState: advancement.reviewState,
        mastered: advancement.mastered,
        masteredAt: advancement.masteredAt,
        reviewStage: advancement.reviewStage,
        nextReviewDate: advancement.nextReviewDate,
        reviewCount: advancement.reviewCount,
        lastReviewedAt: advancement.lastReviewedAt,
        reviewDates: advancement.reviewDates,
      },
      { silent }
    );
    return advancement;
  };

  const handleRevisionComplete = async (problem) => {
    const advancement = await persistReviewRating(problem, 'good', { silent: true });
    setPracticeProblem(null);
    setPracticeIsRevision(false);
    setCelebrationData({
      problem,
      completedStageMeta: advancement.completedStageMeta,
      stageMeta: advancement.stageMeta,
      nextReviewDate: advancement.nextReviewDate,
      streak,
    });
  };

  const handleRateRevision = async (problem, rating) => {
    const advancement = await persistReviewRating(problem, rating, { silent: true });
    const label =
      rating === 'again'
        ? 'Reset to Stage 1 · due tomorrow'
        : advancement.mastered
        ? 'Marked as Mastered'
        : `Advanced to Stage ${advancement.reviewStage + 1}`;
    notify(`${problem.title} · ${label}`);
  };

  const sidebarPlatforms = SUPPORTED_PLATFORMS;

  const platformSolvedCounts = useMemo(
    () => ({
      LeetCode: uniqueProblems.filter((p) => samePlatform(p.platform, 'LeetCode')).length,
      Codeforces: uniqueProblems.filter((p) => samePlatform(p.platform, 'Codeforces')).length,
    }),
    [uniqueProblems]
  );

  useEffect(() => {
    if (filter === 'All platforms') return;
    if (sidebarPlatforms.some((platform) => samePlatform(platform, filter))) return;
    setFilter('All platforms');
  }, [filter, sidebarPlatforms]);

  const nav = [
    ['Dashboard', LayoutDashboard],
    ['Topics', Tags],
    ['Planner', ClipboardList],
    ['Calendar', CalendarDays],
    ['Reviews', BookOpen],
    ['Settings', Settings2],
  ];

  const changeView = (v) => {
    if (v === 'Topics') setFilter('All platforms');
    setView(v);
    setMobile(false);
  };

  const showOnboarding =
    authReady &&
    (forceWizard || (firebaseReady && !user) || (!settings.onboardingComplete && uniqueProblems.length === 0));

  if (showOnboarding) {
    return (
      <>
        <OnboardingFlow
          user={user}
          authLoading={authLoading}
          firebaseReady={firebaseReady}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          settings={settings}
          onSaveSettings={saveSettings}
          onSyncPlatform={syncProfile}
          syncing={syncing}
          syncMessage={syncMessage}
          onComplete={async (patch = {}) => {
            setForceWizard(false);
            await saveSettings((prev) => ({
              ...prev,
              ...patch,
              handles: { ...prev.handles, ...(patch.handles || {}) },
              onboardingComplete: true,
            }));
          }}
        />
        {toast && (
          <div className="toast">
            <Check size={15} strokeWidth={1.5} />
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <Command size={16} strokeWidth={1.5} />
          </div>
          <span>
            algo<span className="brand-light">log</span>
          </span>
          <button className="mobile-close icon-btn" onClick={() => setMobile(false)}>
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <nav>
          {nav.map(([name, Icon]) => (
            <button
              key={name}
              className={`nav-item ${view === name ? 'active' : ''}`}
              onClick={() => changeView(name)}
            >
              <Icon size={15} strokeWidth={1.5} />
              <span>{name}</span>
              {name === 'Reviews' && due > 0 && <i className="nav-count">{due}</i>}
            </button>
          ))}
        </nav>

        <div className="side-section">
          <div className="section-title">PLATFORMS</div>
          <button
            className={`platform-link ${view === 'Dashboard' ? 'selected' : ''}`}
            onClick={() => {
              setFilter('All platforms');
              changeView('Dashboard');
            }}
          >
            <span className="platform-dot all-dot">✳</span>
            <span>All platforms</span>
            <span className="platform-count">{uniqueProblems.length}</span>
          </button>
          {sidebarPlatforms.map((platform) => (
            <button
              key={platform}
              className={`platform-link ${
                view === 'PlatformDashboard' && selectedPlatform === platform ? 'selected' : ''
              }`}
              onClick={() => {
                setSelectedPlatform(platform);
                setFilter(platform);
                changeView('PlatformDashboard');
              }}
            >
              <span className={`platform-dot ${platform === 'LeetCode' ? 'lc-dot' : 'cf-dot'}`}>
                {platform === 'LeetCode' ? 'L' : 'C'}
              </span>
              <span>{platform}</span>
              <span className="platform-count">
                {uniqueProblems.filter((p) => p.platform === platform).length}
              </span>
            </button>
          ))}
        </div>

        <div className="sidebar-bottom">
          {user ? (
            <div className="profile-row" style={{ cursor: 'default' }}>
              <div className="avatar">{user.displayName?.[0] || 'U'}</div>
              <div className="profile-name">
                <b>{user.displayName || user.email}</b>
              </div>
              <button className="icon-btn" title="Sign out" onClick={handleSignOut}>
                <LogOut size={14} strokeWidth={1.5} />
              </button>
            </div>
          ) : (
            <button className="profile-row" onClick={() => setForceWizard(true)}>
              <div className="avatar">A</div>
              <div className="profile-name">
                <b>{firebaseReady ? 'Sign in with Google' : 'Local Workspace'}</b>
                <small>{firebaseReady ? 'Open login & setup' : 'Open setup wizard'}</small>
              </div>
              <ChevronDown size={14} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </aside>

      {mobile && <div className="scrim" onClick={() => setMobile(false)} />}

      <main className="main-area">
        <header className="topbar">
          <div className="crumb">
            <button className="icon-btn hamburger" onClick={() => setMobile(true)}>
              <Menu size={17} strokeWidth={1.5} />
            </button>
            <span>Workspace</span>
            <span className="crumb-slash">/</span>
            <b>{view === 'PlatformDashboard' ? selectedPlatform : view}</b>
          </div>

          <div className="top-actions">
            <div className="search-wrap">
              <div className="search-box">
                <Search size={14} strokeWidth={1.5} />
                <input
                  ref={searchInputRef}
                  placeholder="Search problems..."
                  value={search}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && search.trim()) {
                      changeView('Topics');
                      setSearchFocused(false);
                    }
                  }}
                />
                {search && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ padding: 2 }}
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                  >
                    <X size={12} strokeWidth={1.5} />
                  </button>
                )}
                <kbd>⌘ K</kbd>
              </div>

              {searchFocused && search.trim() && view !== 'Topics' && (
                <div className="quick-search-popover">
                  <div className="qs-head">
                    <span>Matches</span>
                    <button
                      type="button"
                      className="text-button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        changeView('Topics');
                        setSearchFocused(false);
                      }}
                    >
                      Open in Topics <ArrowRight size={11} strokeWidth={1.5} />
                    </button>
                  </div>
                  {quickSearchMatches.length === 0 ? (
                    <div className="qs-empty">No problems match “{search}”</div>
                  ) : (
                    quickSearchMatches.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="qs-item"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSearchFocused(false);
                          setPracticeIsRevision(false);
                          setPracticeProblem(p);
                        }}
                      >
                        <span className={`platform-mini ${p.platform === 'LeetCode' ? 'mini-lc' : 'mini-cf'}`}>
                          {p.platform === 'LeetCode' ? 'L' : 'C'}
                        </span>
                        <span className="qs-title">{p.title}</span>
                        <span className="qs-meta">{p.difficulty}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              className="secondary-btn compact-btn"
              onClick={handleSignOut}
              title="Log out or switch account"
            >
              <LogOut size={13} strokeWidth={1.5} /> Log out
            </button>
          </div>
        </header>

        <div className="page-content">
          <div className="view-transition" key={view + selectedPlatform}>
            {view === 'Dashboard' ? (
              <Dashboard
                problems={uniqueProblems}
                attempts={attempts}
                streak={streak}
                topics={topics}
                due={due}
                dailyCap={dailyReviewCap}
                cfProfile={cfData.profile}
                uid={user?.uid || null}
                planner={planner}
                openPlanner={() => changeView('Planner')}
                setView={changeView}
                openAdd={() => setModal(true)}
                openNotes={setNotesModalProblem}
                openPractice={(p) => {
                  setPracticeIsRevision(false);
                  setPracticeProblem(p);
                }}
              />
            ) : view === 'PlatformDashboard' ? (
              <PlatformDashboard
                platform={selectedPlatform}
                problems={uniqueProblems}
                handle={settings.handles?.[selectedPlatform]}
                cfProfile={cfData.profile}
                cfContests={cfData.contests}
                syncing={syncing}
                onSync={syncProfile}
                onOpenNotes={setNotesModalProblem}
                onOpenPractice={(p) => {
                  setPracticeIsRevision(false);
                  setPracticeProblem(p);
                }}
                uid={user?.uid || null}
                milestone={selectedPlatform === 'Codeforces' ? settings.cfMilestone : settings.lcMilestone}
                onOpenMilestone={() => setMilestoneModal(selectedPlatform)}
                streak={streak}
              />
            ) : view === 'Planner' ? (
              <PlannerPage
                plan={planner}
                problems={uniqueProblems}
                onSavePlan={savePlanner}
                onDeletePlan={() => savePlanner(null)}
                onOpenPractice={(p) => {
                  setPracticeIsRevision(false);
                  setPracticeProblem(p);
                }}
              />
            ) : view === 'Topics' ? (
              <PatternLibrary
                problems={uniqueProblems}
                filter={filter}
                setFilter={setFilter}
                sortAsc={sortAsc}
                toggleSort={() => setSortAsc((v) => !v)}
                search={search}
                setSearch={setSearch}
                openAdd={() => setModal(true)}
                openNotes={setNotesModalProblem}
                openPractice={(p) => {
                  setPracticeIsRevision(false);
                  setPracticeProblem(p);
                }}
                platforms={sidebarPlatforms}
                uid={user?.uid || null}
                cfRating={cfData.profile?.rating || 0}
                title="Topics"
                eyebrow="TOPIC LIBRARY"
              />
            ) : view === 'Calendar' ? (
              <ActivityAndRevisionCalendar
                problems={uniqueProblems}
                month={month}
                setMonth={setMonth}
                dailyCap={dailyReviewCap}
                onOpenNotes={setNotesModalProblem}
                onPractice={(p) => {
                  setPracticeIsRevision(false);
                  setPracticeProblem(p);
                }}
                onStartRevisionPractice={(p) => {
                  setPracticeIsRevision(true);
                  setPracticeProblem(p);
                }}
              />
            ) : view === 'Settings' ? (
              <SettingsPage
                settings={settings}
                user={user}
                syncing={syncing}
                syncMessage={syncMessage}
                syncError={syncError}
                onSaveHandle={handleSaveHandleFromSettings}
                syncProfile={syncProfile}
                disconnectHandle={confirmAndDisconnectHandle}
                sidebarPlatforms={sidebarPlatforms}
                onOpenWizard={() => setForceWizard(true)}
                onSignOut={handleSignOut}
                dailyCap={dailyReviewCap}
                onChangeDailyCap={(value) =>
                  saveSettings((prev) => ({ ...prev, dailyReviewCap: normalizeDailyCap(value) }))
                }
              />
            ) : (
              <RevisionQueueView
                problems={uniqueProblems}
                dailyCap={dailyReviewCap}
                onRateRevision={handleRateRevision}
                onStartRevisionPractice={(p) => {
                  setPracticeIsRevision(true);
                  setPracticeProblem(p);
                }}
                onOpenNotes={setNotesModalProblem}
                onAddProblem={() => setModal(true)}
              />
            )}
          </div>
        </div>
      </main>

      {milestoneModal && (
        <MilestoneConfigModal
          milestone={milestoneModal === 'Codeforces' ? settings.cfMilestone : settings.lcMilestone}
          stats={{
            solved: platformSolvedCounts[milestoneModal] || 0,
            cfRating: cfData.profile?.rating || 0,
            streak,
          }}
          types={milestoneModal === 'Codeforces' ? ['cf_rating', 'cf_solved'] : ['solved']}
          milestoneKey={milestoneModal === 'Codeforces' ? 'cfMilestone' : 'lcMilestone'}
          platformLabel={milestoneModal}
          onClose={() => setMilestoneModal(null)}
          onSave={async (nextMilestone) => {
            const key = milestoneModal === 'Codeforces' ? 'cfMilestone' : 'lcMilestone';
            await saveSettings((prev) => ({ ...prev, [key]: nextMilestone }));
            setMilestoneModal(null);
            notify('Milestone updated');
          }}
          onClear={async () => {
            const key = milestoneModal === 'Codeforces' ? 'cfMilestone' : 'lcMilestone';
            await saveSettings((prev) => ({ ...prev, [key]: null }));
            setMilestoneModal(null);
            notify('Milestone cleared');
          }}
        />
      )}

      {confirmDialog && (
        <ConfirmActionModal
          dialog={confirmDialog}
          onCancel={() => setConfirmDialog(null)}
          onConfirm={async () => {
            const fn = confirmDialog.onConfirm;
            setConfirmDialog(null);
            await fn();
          }}
        />
      )}

      {modal && <ProblemModal close={() => setModal(false)} save={addProblem} platforms={sidebarPlatforms} />}

      {notesModalProblem && (
        <NotesModal
          key={notesModalProblem.id}
          problem={notesModalProblem}
          close={() => setNotesModalProblem(null)}
          remove={removeProblem}
          saveNotes={async (p, notes) => {
            await updateProblemFields(p, { notes });
            setNotesModalProblem(null);
          }}
          saveInsight={async (p, aiInsight) => {
            await updateProblemFields(p, { aiInsight }, { silent: true });
          }}
          openPractice={(p) => {
            setNotesModalProblem(null);
            setPracticeIsRevision(false);
            setPracticeProblem(p);
          }}
          onResetReview={(p) => handleRateRevision(p, 'again')}
        />
      )}

      {practiceProblem && (
        <PracticeArena
          key={practiceProblem.id}
          problem={practiceProblem}
          onClose={() => {
            setPracticeProblem(null);
            setPracticeIsRevision(false);
          }}
          onSaveProblemData={updateProblemFields}
          isRevisionMode={practiceIsRevision}
          onRevisionComplete={handleRevisionComplete}
        />
      )}

      <RevisionCelebrationModal data={celebrationData} onClose={() => setCelebrationData(null)} />

      {toast && (
        <div className="toast">
          <Check size={15} strokeWidth={1.5} />
          {toast}
        </div>
      )}
    </div>
  );
}

function ConfirmActionModal({ dialog, onCancel, onConfirm }) {
  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 1300 }}
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div className="modal" style={{ maxWidth: 420 }}>
        <div className="modal-heading" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className={`stat-icon ${dialog.danger ? 'orange' : 'green'}`} style={{ marginBottom: 0 }}>
              <AlertTriangle size={16} strokeWidth={1.5} />
            </div>
            <h2 style={{ fontSize: 16 }}>{dialog.title}</h2>
          </div>
          <button className="icon-btn" onClick={onCancel}>
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
        <p className="muted-copy" style={{ lineHeight: 1.55, marginBottom: 20 }}>
          {dialog.message}
        </p>
        <div className="modal-actions">
          <button type="button" className="secondary-btn" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className={dialog.danger ? 'delete-btn' : 'primary-btn'}
            onClick={onConfirm}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function Dashboard({
  problems,
  attempts,
  streak,
  topics,
  due,
  dailyCap,
  cfProfile,
  uid,
  planner,
  openPlanner,
  setView,
  openAdd,
  openNotes,
  openPractice,
}) {
  const [greeting, setGreeting] = useState(() => getTimeGreeting());

  useEffect(() => {
    const updateGreeting = () => setGreeting(getTimeGreeting());
    const timer = setInterval(updateGreeting, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  const solved = problems.length;

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="eyebrow">
            <span className="live-dot" /> PORTFOLIO OVERVIEW
          </div>
          <h1>{greeting}</h1>
          <p className="subhead">
            Unified problem-solving telemetry across connected platforms
            {cfProfile?.rating ? ` · CF ${cfProfile.rating}` : ''}.
          </p>
        </div>
        <button className="primary-btn" onClick={openAdd}>
          <Plus size={15} strokeWidth={1.5} /> Log problem
        </button>
      </div>

      <div className="kpi-strip">
        <Stat icon={Target} label="Problems solved" value={solved} foot="deduplicated across platforms" tone="sage" />
        <Stat icon={Activity} label="Total attempts" value={attempts} foot="cumulative submissions" tone="gold" />
        <Stat
          icon={Flame}
          label="Current streak"
          value={`${streak}d`}
          foot={streak ? 'Active daily cadence' : 'Solve today to start'}
          tone="sky"
        />
        <Stat
          icon={BookOpen}
          label="Reviews due"
          value={due}
          foot={`• Daily cap: ${dailyCap} reviews`}
          tone="violet"
        />
      </div>

      <div className="dashboard-grid">
        <section className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <h2>Activity</h2>
              <p>Solving cadence across the last 26 weeks</p>
            </div>
          </div>
          <ActivityHeatmap problems={problems} />
          <div className="heat-legend">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((x) => (
              <i key={x} className={`heat-cell heat-${x}`} />
            ))}
            <span>More</span>
            <span className="heat-total">
              <b>{solved}</b> logged
            </span>
          </div>
        </section>

        <section className="panel difficulty-panel">
          <div className="panel-heading">
            <div>
              <h2>Breakdown</h2>
              <p>Verified distribution</p>
            </div>
            <button className="more-btn" onClick={() => setView('Topics')}>
              View log <ArrowUpRight size={13} strokeWidth={1.5} />
            </button>
          </div>
          <BreakdownDonut problems={problems} />
        </section>
      </div>

      <div className="dashboard-grid lower-grid">
        <section className="panel topics-panel">
          <div className="panel-heading">
            <div>
              <h2>Top topics</h2>
              <p>Most practiced patterns</p>
            </div>
            <button className="more-btn" onClick={() => setView('Topics')}>
              All topics <ArrowUpRight size={13} strokeWidth={1.5} />
            </button>
          </div>
          {topics.length === 0 ? (
            <div className="muted-copy" style={{ fontSize: 12, paddingTop: 6 }}>
              No topic tags recorded yet.
            </div>
          ) : (
            <div className="topic-bars">
              {topics.slice(0, 5).map(([name, count], i) => (
                <div className="topic-bar-row" key={name}>
                  <span>{name}</span>
                  <div className="bar-track">
                    <i
                      style={{
                        width: `${Math.max(8, (count / Math.max(1, topics[0]?.[1])) * 100)}%`,
                        background: ['#2EA043', '#D29922', '#388BFD', '#F85149', '#A371F7'][i % 5],
                      }}
                    />
                  </div>
                  <b>{count}</b>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel recent-panel">
          <div className="panel-heading">
            <div>
              <h2>Recently solved</h2>
              <p>Jump straight into notes or practice</p>
            </div>
            <button className="more-btn" onClick={() => setView('Topics')}>
              See all <ArrowUpRight size={13} strokeWidth={1.5} />
            </button>
          </div>
          {problems.length === 0 ? (
            <div className="muted-copy" style={{ fontSize: 12, paddingTop: 6 }}>
              No solved problems yet. Sync a profile in Settings or log one manually.
            </div>
          ) : (
            <div className="recent-list">
              {problems.slice(0, 4).map((p) => {
                const safeUrl = getSafeProblemUrl(p);
                return (
                  <div className="recent-item" key={p.id}>
                    <div className={`platform-mini ${p.platform === 'LeetCode' ? 'mini-lc' : 'mini-cf'}`}>
                      {p.platform === 'LeetCode' ? 'L' : 'C'}
                    </div>
                    <div className="recent-title">
                      <b>
                        {safeUrl ? (
                          <a href={safeUrl} target="_blank" rel="noreferrer" className="problem-ext-link">
                            {p.title}
                          </a>
                        ) : (
                          p.title
                        )}
                      </b>
                      <small>
                        {p.platform} · {p.solvedAt}
                      </small>
                    </div>
                    <div className="row-action-btns">
                      <button className="secondary-btn compact-btn" onClick={() => openNotes(p)}>
                        <FileText size={12} strokeWidth={1.5} /> Notes
                        {problemHasNotes(p) && <i className="notes-dot" title="Saved notes or AI insight" />}
                      </button>
                      <button className="primary-btn compact-btn" onClick={() => openPractice(p)}>
                        <Play size={12} strokeWidth={1.5} /> Practice
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="dashboard-grid lower-grid">
        <AiRecommendPanel
          problems={problems}
          uid={uid}
          count={3}
          cacheScope="dashboard"
          cfRating={cfProfile?.rating || 0}
        />
        <PlannerProgressCard plan={planner} problems={problems} onOpen={openPlanner} />
      </div>
    </>
  );
}

function Stat({ icon: Icon, label, value, foot, tone }) {
  return (
    <div className="kpi-cell">
      <div className="kpi-top">
        <span className="stat-label">{label}</span>
        <Icon size={14} strokeWidth={1.5} className={`stat-icon-inline ${tone}`} />
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">{foot}</div>
    </div>
  );
}

function ActivityHeatmap({ problems }) {
  const [hoveredCell, setHoveredCell] = useState(null);
  const dates = useMemo(() => Array.from({ length: 182 }, (_, i) => getLocalDateStr(i - 181)), []);

  const counts = useMemo(() => {
    const map = {};
    problems.forEach((p) => {
      if (!p || p.solvedAtEstimated) return;
      if (!Number(p.solvedTimestamp) || !p.solvedAt) return;
      map[p.solvedAt] = (map[p.solvedAt] || 0) + 1;
    });
    return map;
  }, [problems]);

  const monthLabels = useMemo(() => {
    const seen = new Set();
    const labels = [];
    for (let i = 0; i < dates.length; i += 7) {
      const d = new Date(`${dates[i]}T12:00:00`);
      const label = d.toLocaleDateString('en', { month: 'short' });
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (!seen.has(key)) {
        seen.add(key);
        labels.push(label);
      }
    }
    return labels;
  }, [dates]);

  return (
    <div className="heatmap-wrap" style={{ position: 'relative' }}>
      <div className="month-labels">
        {monthLabels.map((m, idx) => (
          <span key={`${m}-${idx}`}>{m}</span>
        ))}
      </div>
      <div className="heatmap-grid">
        {dates.map((d, i) => {
          const count = counts[d] || 0;
          return (
            <i
              key={d}
              className={`heat-cell heat-${Math.min(4, count)}`}
              onMouseEnter={() => setHoveredCell({ date: d, count })}
              onMouseLeave={() => setHoveredCell(null)}
              style={{ gridColumn: Math.floor(i / 7) + 1, gridRow: ((new Date(`${d}T12:00:00`).getDay() + 6) % 7) + 1 }}
            />
          );
        })}
      </div>
      <div className="weekday-labels">
        <span>Mon</span>
        <span>Wed</span>
        <span>Fri</span>
      </div>
      {hoveredCell && (
        <div className="heatmap-tooltip">
          <b>{hoveredCell.count} solved</b> on {hoveredCell.date}
        </div>
      )}
    </div>
  );
}

function SettingsPage({
  settings,
  user,
  syncing,
  syncMessage,
  syncError,
  onSaveHandle,
  syncProfile,
  disconnectHandle,
  sidebarPlatforms,
  onOpenWizard,
  onSignOut,
  dailyCap,
  onChangeDailyCap,
}) {
  const [draftHandles, setDraftHandles] = useState(() => ({ ...(settings.handles || {}) }));
  const [verifyingPlatform, setVerifyingPlatform] = useState(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationDraft, setVerificationDraft] = useState('');
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationError, setVerificationError] = useState('');
  const handlesLocked = Boolean(user && settings.handlesLocked);

  useEffect(() => {
    setDraftHandles({ ...(settings.handles || {}) });
  }, [settings.handles]);

  const startVerification = (platform) => {
    setVerifyingPlatform(platform);
    setVerificationCode(generateOwnershipCode());
    setVerificationDraft((settings.handles?.[platform] || '').trim());
    setVerificationError('');
  };

  const cancelVerification = () => {
    setVerifyingPlatform(null);
    setVerificationCode('');
    setVerificationDraft('');
    setVerificationError('');
  };

  const verifyAndSave = async (platform) => {
    const nextHandle = verificationDraft.trim();
    if (!verificationCode || !nextHandle) {
      setVerificationError('Enter a handle and use the generated verification code.');
      return;
    }
    setVerificationBusy(true);
    setVerificationError('');
    try {
      const verified = await verifyPlatformOwnership(platform, nextHandle, verificationCode);
      if (!verified) {
        setVerificationError(
          `The code was not found on your ${platform} profile. Add "${verificationCode}" to your public profile and try again.`
        );
        return;
      }
      await onSaveHandle(platform, nextHandle);
      setDraftHandles((prev) => ({ ...prev, [platform]: nextHandle }));
      cancelVerification();
    } catch (err) {
      setVerificationError(err?.message || 'Ownership verification failed.');
    } finally {
      setVerificationBusy(false);
    }
  };

  return (
    <>
      <div className="page-title-row">
        <div>
          <div className="eyebrow">ACCOUNTS & SOURCES</div>
          <h1>Settings</h1>
          <p className="subhead">Manage your LeetCode and Codeforces handles and workspace session.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="secondary-btn" onClick={onOpenWizard}>
            Open Setup Wizard
          </button>
          <button className="delete-btn" onClick={onSignOut}>
            <LogOut size={13} strokeWidth={1.5} /> Sign Out
          </button>
        </div>
      </div>

      <div className="settings-grid">
        <section className="panel settings-panel">
          <div className="panel-heading">
            <div>
              <h2>Connected handles</h2>
              <p>
                Your handles are bound to your Google account and score only LeetCode and Codeforces. Updating a
                locked handle requires ownership verification.
              </p>
            </div>
          </div>

          {handlesLocked && (
            <div className="handle-lock-note" style={{ marginBottom: 12 }}>
              <Lock size={13} strokeWidth={1.6} />
              <span>Handles are locked. Use “Verify to change” and place the generated code on your public profile.</span>
            </div>
          )}

          {sidebarPlatforms.map((platform) => {
            const committed = (settings.handles?.[platform] || '').trim();
            const verifying = verifyingPlatform === platform;
            const locked = handlesLocked && !verifying;
            const draft = verifying ? verificationDraft : draftHandles[platform] ?? '';
            const isDirty = draft.trim() !== committed;

            return (
              <form
                className="handle-row settings-handle-row"
                key={platform}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (locked) return;
                  if (verifying) verifyAndSave(platform);
                  else onSaveHandle(platform, draft);
                }}
              >
                <div className={`platform-mini ${platform === 'LeetCode' ? 'mini-lc' : 'mini-cf'}`}>
                  {platform === 'LeetCode' ? 'L' : 'C'}
                </div>
                <label>
                  <b>
                    {platform} handle
                    {syncing === platform && <span style={{ color: '#3FB950', fontWeight: 400 }}> (Syncing…)</span>}
                    {locked && (
                      <span className="handle-locked-chip">
                        <Lock size={9} strokeWidth={2} /> Locked
                      </span>
                    )}
                  </b>
                  <input
                    value={verifying ? verificationDraft : draft}
                    disabled={locked}
                    readOnly={locked}
                    onChange={(e) => {
                      if (verifying) setVerificationDraft(e.target.value);
                      else setDraftHandles((prev) => ({ ...prev, [platform]: e.target.value }));
                    }}
                    placeholder={
                      platform === 'Codeforces' ? 'Single CF handle (e.g. tourist)' : `Your ${platform} username`
                    }
                  />
                </label>

                {verifying ? (
                  <div className="handle-verify-actions">
                    <button
                      type="button"
                      className="secondary-btn compact-btn"
                      onClick={cancelVerification}
                      disabled={verificationBusy}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="primary-btn compact-btn" disabled={verificationBusy}>
                      {verificationBusy ? 'Verifying…' : 'Verify & Save'}
                    </button>
                  </div>
                ) : locked ? (
                  <div className="handle-verify-actions">
                    <button type="button" className="secondary-btn compact-btn" onClick={() => startVerification(platform)}>
                      <ShieldCheck size={12} strokeWidth={1.6} /> Verify to change
                    </button>
                    {committed && (
                      <button
                        type="button"
                        className="secondary-btn compact-btn"
                        onClick={() => syncProfile(platform, { overrideHandle: committed, forceRefresh: true })}
                        disabled={syncing === platform}
                      >
                        <RefreshCw size={12} strokeWidth={1.5} className={syncing === platform ? 'spin' : ''} />
                        {syncing === platform ? 'Syncing…' : 'Sync'}
                      </button>
                    )}
                  </div>
                ) : isDirty ? (
                  <button type="submit" className="primary-btn compact-btn" disabled={syncing === platform}>
                    Save & Sync
                  </button>
                ) : committed ? (
                  <button
                    type="button"
                    className="secondary-btn compact-btn"
                    onClick={() => syncProfile(platform, { overrideHandle: committed, forceRefresh: true })}
                    disabled={syncing === platform}
                  >
                    <RefreshCw size={12} strokeWidth={1.5} className={syncing === platform ? 'spin' : ''} />
                    {syncing === platform ? 'Syncing…' : 'Sync'}
                  </button>
                ) : null}

                {committed && !verifying && (
                  <button
                    type="button"
                    className="icon-btn danger-hover"
                    title={`Disconnect ${platform} account`}
                    onClick={() => disconnectHandle(platform)}
                  >
                    <Trash2 size={14} strokeWidth={1.5} />
                  </button>
                )}

                {verifying && (
                  <div className="handle-verify-panel">
                    <div className="handle-verify-code">
                      <small>Verification code</small>
                      <code>{verificationCode}</code>
                    </div>
                    <p>
                      Add <b>{verificationCode}</b> to your{' '}
                      {platform === 'Codeforces' ? 'Codeforces first or last name' : 'LeetCode About Me or real name'},
                      then press Verify &amp; Save. You can remove it afterwards.
                    </p>
                    {verificationError && <div className="sync-message error">{verificationError}</div>}
                  </div>
                )}
              </form>
            );
          })}

          {syncMessage && <div className={`sync-message ${syncError ? 'error' : ''}`}>{syncMessage}</div>}
        </section>

        <section className="panel settings-panel review-cap-panel">
          <div className="panel-heading">
            <div>
              <h2>Daily review cap</h2>
              <p>
                Choose how many Stage 1–4 checkpoints appear each day. Missed reviews roll forward quietly to the next
                day — they never create a red alert.
              </p>
            </div>
            <span className="review-cap-value">{dailyCap} / day</span>
          </div>

          <div className="review-cap-control">
            <input
              type="range"
              min={3}
              max={15}
              step={1}
              value={dailyCap}
              onChange={(e) => onChangeDailyCap(Number(e.target.value))}
              aria-label="Daily review cap"
            />
            <div className="review-cap-scale">
              <span>3 · light</span>
              <span>9 · steady</span>
              <span>15 · intense</span>
            </div>
          </div>

          <div className="review-cap-hint">
            <Clock size={13} strokeWidth={1.5} />
            <span>
              New LeetCode and Codeforces solves enter Stage 1 immediately and join today's queue. Due weekly and
              monthly checkpoints share the same daily cap.
            </span>
          </div>
        </section>
      </div>
    </>
  );
}

function ProblemModal({ close, save, platforms }) {
  const [form, setForm] = useState({
    title: '',
    platform: 'LeetCode',
    number: '',
    difficulty: 'Medium',
    topics: '',
    solvedAt: getLocalDateStr(0),
    attempts: 1,
    notes: '',
  });
  const set = (k, v) => setForm((s) => ({ ...s, [k]: v }));
  const submit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const topics = form.topics
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    save({
      ...form,
      title: form.title.trim(),
      topics,
      tags: topics,
      attempts: Math.max(1, Number(form.attempts) || 1),
    });
  };
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-heading">
          <h2>Log a problem</h2>
          <button type="button" className="icon-btn" onClick={close}>
            <X size={17} strokeWidth={1.5} />
          </button>
        </div>
        <div className="form-grid">
          <label className="wide">
            Problem name
            <input required autoFocus value={form.title} onChange={(e) => set('title', e.target.value)} />
          </label>
          <label>
            Platform
            <select value={form.platform} onChange={(e) => set('platform', e.target.value)}>
              {platforms.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Difficulty / Rating
            <input value={form.difficulty} onChange={(e) => set('difficulty', e.target.value)} />
          </label>
          <label>
            Date solved
            <input type="date" value={form.solvedAt} onChange={(e) => set('solvedAt', e.target.value)} />
          </label>
          <label className="wide">
            Topics (comma-separated)
            <input value={form.topics} onChange={(e) => set('topics', e.target.value)} placeholder="Array, Binary Search" />
          </label>
          <label className="wide">
            Strategy Notes
            <textarea rows="3" value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="secondary-btn" onClick={close}>
            Cancel
          </button>
          <button className="primary-btn" type="submit">
            Save problem
          </button>
        </div>
      </form>
    </div>
  );
}

function NotesModal({ problem: p, close, remove, saveNotes, saveInsight, openPractice, onResetReview }) {
  const [tab, setTab] = useState('notes');
  const [notes, setNotes] = useState(p.notes || '');
  const [insight, setInsight] = useState(p.aiInsight || null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [regenerateCount, setRegenerateCount] = useState(0);
  const autoInsightRequestedRef = useRef(false);
  const safeUrl = getSafeProblemUrl(p);
  const isMastered =
    p.reviewState === 'mastered' || p.mastered === true || Number(p.reviewStage) >= 4;
  const hasInsight = Boolean(insight?.coreTrick);
  const topicList = [...new Set([...(p.topics || []), ...(p.tags || [])].filter(Boolean))];

  useEffect(() => {
    setInsight(p.aiInsight || null);
  }, [p.aiInsight]);

  const generateInsight = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const next = await generateProblemInsight(p);
      setInsight(next);
      setRegenerateCount((prev) => prev + 1);
      if (saveInsight) await saveInsight(p, next);
    } catch (err) {
      setAiError(err?.message || 'Solution summary is unavailable right now.');
    } finally {
      setAiLoading(false);
    }
  };

  const retryWithAlternateModel = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const next = await generateProblemInsight(p, { forceNew: true });
      setInsight(next);
      setRegenerateCount((prev) => prev + 1);
      if (saveInsight) await saveInsight(p, next);
    } catch (err) {
      setAiError(`Retry failed: ${err?.message || 'Please check your API keys and try again.'}`);
    } finally {
      setAiLoading(false);
    }
  };

  const generateExecutiveSummary = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const summary = await generateProblemInsight(p, { summaryMode: true });
      setInsight((prev) => ({
        ...prev,
        executiveSummary: summary.executiveSummary || 'No executive summary available.',
        generatedAt: new Date().toISOString(),
      }));
      if (saveInsight)
        await saveInsight(p, {
          ...p.aiInsight,
          executiveSummary: summary.executiveSummary,
        });
    } catch (err) {
      setAiError(`Summary generation failed: ${err?.message || 'Try again later.'}`);
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    if (hasInsight || autoInsightRequestedRef.current) return;
    autoInsightRequestedRef.current = true;
    generateInsight();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasInsight]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="detail-modal notes-modal">
        <div className="modal-heading">
          <div>
            <div className="detail-platform">
              {p.platform} · #{p.number || '—'} · {p.difficulty || 'Unrated'}
            </div>
            <h2>
              {safeUrl ? (
                <a href={safeUrl} target="_blank" rel="noreferrer" className="problem-ext-link">
                  {p.title} <ArrowUpRight size={14} strokeWidth={1.5} />
                </a>
              ) : (
                p.title
              )}
            </h2>
          </div>
          <button className="icon-btn" onClick={close}>
            <X size={17} strokeWidth={1.5} />
          </button>
        </div>

        <div className="notes-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'notes'}
            className={tab === 'notes' ? 'active' : ''}
            onClick={() => setTab('notes')}
          >
            <FileText size={13} strokeWidth={1.5} /> My Notes
            {String(notes).trim() && <i className="notes-dot" title="Personal notes saved" />}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ai'}
            className={tab === 'ai' ? 'active' : ''}
            onClick={() => setTab('ai')}
          >
            <Sparkles size={13} strokeWidth={1.5} /> AI Trick &amp; Complexity
            {hasInsight && <i className="notes-dot" title="AI insight cached" />}
          </button>
        </div>

        {tab === 'notes' ? (
          <label className="notes-label">
            Strategy &amp; Approach Notes
            <textarea
              rows="7"
              placeholder="Write down the intuition, data structures used, time/space complexity, and pitfalls..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
        ) : (
          <div className="ai-insight-pane">
            <div className="ai-insight-context">
              <span>{p.platform}</span>
              <span>{p.difficulty || 'Unrated'}</span>
              {topicList.slice(0, 4).map((tag) => (
                <span key={tag} className="ai-context-tag">
                  {tag}
                </span>
              ))}
            </div>

            {aiError && (
              <div className="ai-insight-error">
                <AlertTriangle size={13} strokeWidth={1.5} /> {aiError}
              </div>
            )}

            {hasInsight ? (
              <div className="ai-insight-card">
                <div className="ai-insight-block">
                  <small>Core Trick / Invariant</small>
                  <p>{insight.coreTrick}</p>
                </div>
                <div className="ai-insight-grid">
                  <div className="ai-insight-block">
                    <small>Optimal Time</small>
                    <b>{insight.timeComplexity}</b>
                  </div>
                  <div className="ai-insight-block">
                    <small>Optimal Space</small>
                    <b>{insight.spaceComplexity}</b>
                  </div>
                </div>
                <div className="ai-insight-foot">
                  <span>
                    {insight.generatedAt
                      ? `Cached ${new Date(insight.generatedAt).toLocaleString()}`
                      : 'Cached locally'}
                  </span>
                  <div className="ai-insight-actions">
                    {regenerateCount > 0 && (
                      <button
                        className="tertiary-btn compact-btn"
                        onClick={retryWithAlternateModel}
                        disabled={aiLoading}
                        title="Retry with alternate AI model"
                      >
                        <RefreshCw size={11} strokeWidth={1.5} className={aiLoading ? 'spin' : ''} /> Alternate
                      </button>
                    )}
                    <button
                      className="tertiary-btn compact-btn"
                      onClick={generateExecutiveSummary}
                      disabled={aiLoading}
                      title="Generate executive summary"
                    >
                      <FileText size={11} strokeWidth={1.5} /> Summary
                    </button>
                    <button className="secondary-btn compact-btn" onClick={generateInsight} disabled={aiLoading}>
                      <RefreshCw size={12} strokeWidth={1.5} className={aiLoading ? 'spin' : ''} /> Regenerate
                    </button>
                  </div>
                </div>
                {insight.executiveSummary && (
                  <div className="ai-insight-block executive-summary">
                    <small>Executive Summary</small>
                    <p>{insight.executiveSummary}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="ai-insight-empty">
                <Sparkles size={22} strokeWidth={1.4} className={aiLoading ? 'spin' : ''} />
                <b>{aiLoading ? 'Generating solution summary…' : 'Solution summary unavailable right now'}</b>
                <p>
                  {aiLoading
                    ? 'Finding the core trick or invariant behind the optimal solution, plus its time and space complexity.'
                    : 'This summary generates automatically the next time you open the problem.'}
                </p>
              </div>
            )}
          </div>
        )}

        <div className="modal-actions">
          <button className="delete-btn" onClick={() => remove(p.id)}>
            <X size={13} strokeWidth={1.5} /> Remove
          </button>
          <div className="action-right">
            {isMastered && onResetReview && (
              <button className="secondary-btn" onClick={() => onResetReview(p)}>
                <RotateCcw size={13} strokeWidth={1.5} /> Reset review
              </button>
            )}
            <button className="secondary-btn" onClick={() => openPractice(p)}>
              <Play size={13} strokeWidth={1.5} /> Practice
            </button>
            <button className="primary-btn" onClick={() => saveNotes(p, notes)}>
              <Check size={14} strokeWidth={1.5} /> Save Notes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;