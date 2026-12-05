import { motion } from 'framer-motion';
import { ArrowRight, Command, Sparkles } from 'lucide-react';

/**
 * AlgoLog landing hero: headline-as-hero layout with a floating top bar.
 *
 * The interactive ASCII field is rendered by OnboardingFlow behind this
 * component. Every wrapper here is pointer-events-none so the background
 * keeps receiving pointer moves; only real controls opt back in with
 * pointer-events-auto.
 */
export default function Hero38({ onLogin, onSignUp }) {
  const navVariants = {
    hidden: { opacity: 0, y: -18, filter: 'blur(8px)' },
    show: {
      opacity: 1,
      y: 0,
      filter: 'blur(0px)',
      transition: { type: 'spring', damping: 22, stiffness: 180, delay: 0.05 },
    },
  };

  const contentContainerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.13, delayChildren: 0.16 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 22, filter: 'blur(8px)' },
    show: {
      opacity: 1,
      y: 0,
      filter: 'blur(0px)',
      transition: { type: 'spring', damping: 24, stiffness: 100 },
    },
  };

  const titleVariants = {
    hidden: { opacity: 0, y: 44, filter: 'blur(14px)', scale: 0.97 },
    show: {
      opacity: 1,
      y: 0,
      filter: 'blur(0px)',
      scale: 1,
      transition: { type: 'spring', damping: 28, stiffness: 78, mass: 1.15 },
    },
  };

  return (
    <div className="pointer-events-none relative z-10 flex min-h-screen flex-col">
      <motion.nav
        variants={navVariants}
        initial="hidden"
        animate="show"
        className="algolog-topbar flex w-full items-center justify-between px-5 py-5 sm:px-8 md:px-12 lg:px-16"
      >
        <div className="flex items-center gap-2.5">
          <span className="brand-mark">
            <Command size={16} strokeWidth={1.6} />
          </span>
          <span className="hero-wordmark-sm text-[#F0F6FC]">AlgoLog</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5">
          <button type="button" className="algolog-nav-btn" onClick={onLogin}>
            Log In
          </button>
          <button type="button" className="algolog-nav-btn algolog-nav-btn--solid" onClick={onSignUp}>
            Sign Up
          </button>
        </div>
      </motion.nav>

      <main className="flex flex-1 flex-col items-center px-5 pb-16 text-center sm:px-8">
        <motion.div
          variants={contentContainerVariants}
          initial="hidden"
          animate="show"
          className="flex max-w-[880px] flex-col items-center pt-16 sm:pt-20 lg:pt-24"
        >
          <motion.div variants={itemVariants} className="will-change-transform">
            <div className="algolog-pill">
              <Sparkles size={12} strokeWidth={1.7} className="text-[#D29922]" />
              <span>Spaced Repetition &amp; Multi-Platform Analytics</span>
            </div>
          </motion.div>

          <motion.h1
            variants={titleVariants}
            className="hero-display mt-5 text-balance will-change-transform"
          >
            AlgoLog
          </motion.h1>

          <motion.p
            variants={itemVariants}
            className="mt-4 max-w-[660px] text-pretty text-[15px] leading-[1.65] text-[#C9D1D9] will-change-transform sm:text-[17px]"
            style={{ textShadow: '0 1px 22px rgba(13,17,23,0.75), 0 1px 3px rgba(13,17,23,0.8)' }}
          >
            Track every solve across LeetCode, Codeforces, CodeChef, AtCoder, and CSES—with
            automated spaced repetition and rating analytics.
          </motion.p>

          <motion.div
            variants={itemVariants}
            className="pointer-events-auto mt-9 flex w-full flex-col items-stretch gap-3 will-change-transform sm:w-auto sm:flex-row sm:items-center"
          >
            <button type="button" className="algolog-primary-cta" onClick={onSignUp}>
              Sign Up
              <ArrowRight size={16} strokeWidth={1.8} />
            </button>
            <button type="button" className="algolog-secondary-cta" onClick={onLogin}>
              Log In
            </button>
          </motion.div>

          <motion.p
            variants={itemVariants}
            className="mt-8 font-mono text-[10px] uppercase tracking-[0.16em] text-[#8B949E] will-change-transform"
            style={{ textShadow: '0 1px 16px rgba(13,17,23,0.8)' }}
          >
            One workspace · Five platforms · Zero lost history
          </motion.p>
        </motion.div>
      </main>
    </div>
  );
}
