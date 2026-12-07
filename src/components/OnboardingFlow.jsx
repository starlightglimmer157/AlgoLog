import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Command,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import GradientASCII from './ui/GradientASCII';
import Hero38 from './ui/hero-38';
import { normalizeCodeforcesHandle } from '../utils/codeforces';
import {
  generateOwnershipCode,
  verifyCodeforcesOwnership,
  verifyLeetCodeOwnership,
} from '../utils/handleVerification';

// AlgoLog ramp: a deeper teal-sage light that fades into the slate canvas.
// Ordered from the brightest light to the darkest, matching the shader's tone
// ramp so the field keeps the React Bits bloom without the pale mint wash.
const SAGE_ASCII_COLORS = ['#39D353', '#26A641', '#0E4429', '#0D1117'];

function AsciiBackground() {
  return (
    <div className="pointer-events-auto absolute inset-0 z-0" aria-hidden="true">
      <GradientASCII
        colors={SAGE_ASCII_COLORS}
        characters=" .:-=+*#%@"
        cellSize={17}
        density={0.92}
        glyphOpacity={0.82}
        glow={0.3}
        softness={0.55}
        scale={1.05}
        flow={0.55}
        speed={0.7}
        gradientOpacity={0.95}
        grain={0.035}
        mouseInteraction
        scrambleRadius={0.14}
        clickEffect="wave"
        intro
        lightMode={false}
        className="h-full w-full"
      />
    </div>
  );
}

function Brand({ compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="brand-mark">
        <Command size={compact ? 14 : 16} strokeWidth={1.6} />
      </span>
      <span className={compact ? 'hero-wordmark-sm' : 'hero-wordmark-sm text-[15px]'}>AlgoLog</span>
    </div>
  );
}

export default function OnboardingFlow({
  user,
  authLoading,
  firebaseReady,
  onSignIn,
  onSignOut,
  settings,
  onSaveSettings,
  onSyncPlatform,
  syncing,
  syncMessage,
  onComplete,
}) {
  const [view, setView] = useState(() => (user ? 'profiles' : 'landing'));
  const [authMode, setAuthMode] = useState('signup');
  const [lcHandle, setLcHandle] = useState(settings.handles?.LeetCode || '');
  const [cfHandle, setCfHandle] = useState(settings.handles?.Codeforces || '');
  const [localError, setLocalError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationResult, setVerificationResult] = useState(null);
  const handlesLocked = Boolean(user && settings.handlesLocked);

  useEffect(() => {
    setLcHandle(settings.handles?.LeetCode || '');
    setCfHandle(settings.handles?.Codeforces || '');
  }, [settings.handles?.LeetCode, settings.handles?.Codeforces]);

  // Authenticated users who still need profile setup should never be sent
  // back to the public marketing hero.
  useEffect(() => {
    if (user && view === 'landing' && !settings.onboardingComplete) setView('profiles');
  }, [user, view, settings.onboardingComplete]);

  const openAuth = (mode) => {
    setAuthMode(mode);
    setLocalError('');
    setView('auth');
  };

  const switchAuthMode = (mode) => {
    setAuthMode(mode);
    setLocalError('');
  };

  const handleAuth = async () => {
    if (authBusy) return;
    setLocalError('');

    // Local mode keeps the original offline onboarding working without
    // pretending a Firebase account exists.
    if (!firebaseReady) {
      if (authMode === 'login') {
        await onComplete({});
      } else {
        setView('profiles');
      }
      return;
    }

    setAuthBusy(true);
    try {
      const ok = await onSignIn(authMode);
      if (!ok) return;

      if (authMode === 'login') {
        // Existing accounts go straight to the dashboard with their saved
        // handles; profile setup is only part of the sign-up journey.
        await onComplete({});
      } else {
        setView('profiles');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const verifyOwnership = async () => {
    if (!verificationCode || verificationBusy) return;
    setVerificationBusy(true);
    setVerificationResult(null);
    try {
      const cleanCf = cfHandle.trim() ? normalizeCodeforcesHandle(cfHandle) : '';
      const [leetcode, codeforces] = await Promise.all([
        lcHandle.trim()
          ? verifyLeetCodeOwnership(lcHandle.trim(), verificationCode).catch(() => false)
          : Promise.resolve(null),
        cleanCf
          ? verifyCodeforcesOwnership(cleanCf, verificationCode).catch(() => false)
          : Promise.resolve(null),
      ]);
      setVerificationResult({ leetcode, codeforces });
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleProfilesFinish = async () => {
    setLocalError('');
    const cleanLc = lcHandle.trim();

    let cleanCf = '';
    try {
      cleanCf = normalizeCodeforcesHandle(cfHandle);
    } catch (err) {
      setLocalError(err.message);
      return;
    }

    const nextHandles = { ...settings.handles, LeetCode: cleanLc, Codeforces: cleanCf };
    await onSaveSettings({
      ...settings,
      handles: nextHandles,
      handlesLocked: Boolean(user),
      onboardingComplete: true,
    });

    // Preserve the existing incremental sync behaviour. Each platform is
    // fetched independently so one failing API does not discard the other.
    if (cleanLc) {
      await onSyncPlatform('LeetCode', { overrideHandle: cleanLc });
    }
    if (cleanCf) {
      await onSyncPlatform('Codeforces', { overrideHandle: cleanCf });
    }

    await onComplete({ handles: nextHandles });
  };

  const handleSkipProfiles = async () => {
    await onComplete({ handles: settings.handles || {} });
  };

  return (
    <div className="algolog-shell">
      <AsciiBackground />
      <div className="algolog-veil absolute inset-0 z-0" aria-hidden="true" />

      {view === 'landing' && (
        <Hero38 onLogin={() => openAuth('login')} onSignUp={() => openAuth('signup')} />
      )}

      {view !== 'landing' && (
        <div className="pointer-events-none relative z-10 flex min-h-screen w-full flex-col">
          <header className="flex w-full items-center justify-between px-5 py-5 sm:px-8 md:px-12 lg:px-16">
            <Brand />
            <div className="pointer-events-auto flex items-center gap-2.5">
              {user && (
                <button type="button" className="algolog-nav-btn hidden sm:inline-flex" onClick={onSignOut}>
                  <LogOut size={13} strokeWidth={1.6} />
                  Sign out
                </button>
              )}
              <button
                type="button"
                className="algolog-nav-btn"
                onClick={() => {
                  setLocalError('');
                  setView('landing');
                }}
              >
                <ArrowLeft size={13} strokeWidth={1.6} />
                Home
              </button>
            </div>
          </header>

          <main className="flex flex-1 items-center justify-center px-4 pb-14 pt-3 sm:px-6">
            {view === 'auth' && (
              <motion.section
                initial={{ opacity: 0, y: 22, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="algolog-auth-card pointer-events-auto w-full max-w-[460px]"
              >
                <div className="auth-mode-switch" role="tablist" aria-label="Authentication mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'login'}
                    className={authMode === 'login' ? 'active' : ''}
                    onClick={() => switchAuthMode('login')}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'signup'}
                    className={authMode === 'signup' ? 'active' : ''}
                    onClick={() => switchAuthMode('signup')}
                  >
                    Sign Up
                  </button>
                </div>

                <div className="auth-card-head">
                  <span className="eyebrow">
                    <Sparkles size={11} strokeWidth={1.7} />
                    {authMode === 'login' ? 'WELCOME BACK' : 'CREATE YOUR WORKSPACE'}
                  </span>
                  <h2>{authMode === 'login' ? 'Log in to AlgoLog' : 'Start tracking every solve'}</h2>
                  <p>
                    {authMode === 'login'
                      ? 'Pick up exactly where you left off. Your handles, notes, and spaced-repetition schedule are already waiting.'
                      : 'Create your account first, then connect LeetCode and Codeforces in the next step.'}
                  </p>
                </div>

                <button
                  type="button"
                  className="algolog-auth-primary"
                  onClick={handleAuth}
                  disabled={authBusy || authLoading}
                >
                  {authBusy || authLoading ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      {authMode === 'login' ? 'Signing in…' : 'Creating account…'}
                    </>
                  ) : (
                    <>
                      {authMode === 'login' ? 'Continue with Google' : 'Create account with Google'}
                      <ArrowRight size={15} strokeWidth={1.8} />
                    </>
                  )}
                </button>

                {!firebaseReady && (
                  <p className="auth-local-note">
                    Firebase is not configured. Continue in local mode to explore the workspace on this device.
                  </p>
                )}

                {localError && <div className="sync-message error">{localError}</div>}

                <p className="auth-switch-copy">
                  {authMode === 'login' ? 'New to AlgoLog?' : 'Already have an account?'}{' '}
                  <button
                    type="button"
                    className="text-button auth-inline-link"
                    onClick={() => switchAuthMode(authMode === 'login' ? 'signup' : 'login')}
                  >
                    {authMode === 'login' ? 'Create an account' : 'Log in'}
                  </button>
                </p>
              </motion.section>
            )}

            {view === 'profiles' && (
              <motion.section
                initial={{ opacity: 0, y: 22, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="algolog-auth-card algolog-profiles-card pointer-events-auto w-full max-w-[560px]"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="eyebrow">
                    <Sparkles size={11} strokeWidth={1.7} />
                    STEP 2 OF 2 · CONNECT YOUR CODING PROFILES
                  </span>
                  {user && (
                    <button type="button" className="auth-text-btn sm:hidden" onClick={onSignOut}>
                      <LogOut size={12} strokeWidth={1.7} /> Sign out
                    </button>
                  )}
                </div>

                <div className="auth-card-head">
                  <h2>Connect Your Coding Profiles</h2>
                  <p>
                    Link your public profiles so AlgoLog can import accepted solves, preserve exact solve dates,
                    and build your spaced-repetition queue automatically.
                  </p>
                </div>

                <div className="profile-field-grid">
                  <label className="onboarding-field">
                    <span>LeetCode Username</span>
                    <input
                      autoFocus
                      value={lcHandle}
                      onChange={(e) => {
                        setLcHandle(e.target.value);
                        setLocalError('');
                      }}
                      placeholder="e.g. your_leetcode_id"
                      autoComplete="username"
                      disabled={handlesLocked}
                      readOnly={handlesLocked}
                    />
                    <small>Used for chronological solve history and difficulty analytics.</small>
                  </label>

                  <label className="onboarding-field">
                    <span>Codeforces Handle</span>
                    <input
                      value={cfHandle}
                      onChange={(e) => {
                        setCfHandle(e.target.value);
                        setLocalError('');
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && handleProfilesFinish()}
                      placeholder="e.g. your_cf_handle"
                      autoComplete="username"
                      disabled={handlesLocked}
                      readOnly={handlesLocked}
                    />
                    <small>Imports every accepted problem across contests and gyms.</small>
                  </label>
                </div>

                {handlesLocked ? (
                  <div className="handle-lock-note">
                    <Lock size={13} strokeWidth={1.6} />
                    <span>Handles are locked to your Google account. Change them in Settings with ownership verification.</span>
                  </div>
                ) : user ? (
                  <div className="ownership-verify">
                    <div className="ownership-verify-head">
                      <span>
                        <ShieldCheck size={13} strokeWidth={1.6} /> Verify ownership (optional)
                      </span>
                      <small>Add the code to your Codeforces name or LeetCode About Me.</small>
                    </div>
                    {verificationCode ? (
                      <div className="ownership-verify-row">
                        <code>{verificationCode}</code>
                        <button
                          type="button"
                          className="secondary-btn compact-btn"
                          onClick={verifyOwnership}
                          disabled={verificationBusy}
                        >
                          {verificationBusy ? <Loader2 size={12} className="spin" /> : <ShieldCheck size={12} strokeWidth={1.6} />}
                          {verificationBusy ? 'Checking…' : 'Verify code'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="secondary-btn compact-btn"
                        onClick={() => {
                          setVerificationCode(generateOwnershipCode());
                          setVerificationResult(null);
                        }}
                      >
                        Generate verification code
                      </button>
                    )}
                    {verificationResult && (
                      <div className="ownership-verify-result">
                        {verificationResult.leetcode !== null && (
                          <span className={verificationResult.leetcode ? 'ok' : 'pending'}>
                            LeetCode {verificationResult.leetcode ? 'verified' : 'code not found yet'}
                          </span>
                        )}
                        {verificationResult.codeforces !== null && (
                          <span className={verificationResult.codeforces ? 'ok' : 'pending'}>
                            Codeforces {verificationResult.codeforces ? 'verified' : 'code not found yet'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ) : null}

                {(localError || syncMessage) && (
                  <div className={`sync-message ${localError ? 'error' : ''}`}>{localError || syncMessage}</div>
                )}

                <div className="onboarding-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={handleSkipProfiles}
                    disabled={Boolean(syncing)}
                  >
                    Skip for now
                  </button>
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={handleProfilesFinish}
                    disabled={Boolean(syncing)}
                  >
                    {syncing ? (
                      <>
                        <Loader2 size={14} className="spin" /> Syncing {syncing}…
                      </>
                    ) : (
                      <>
                        <Check size={14} strokeWidth={1.8} /> Finish Setup
                      </>
                    )}
                  </button>
                </div>

                <p className="auth-local-note">
                  You can change or disconnect these handles later from Settings.
                </p>
              </motion.section>
            )}
          </main>
        </div>
      )}
    </div>
  );
}
