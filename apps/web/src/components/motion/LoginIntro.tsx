import { motion } from 'motion/react';
import { type ReactNode, useEffect, useState } from 'react';
import { useReduceMotion } from './MotionProvider';
import { ShinyText } from './ShinyText';
import { MOTION_CONSTANTS, ms, standardEase } from './transitions';

const SCHOOL_WORDS = ['Pulikkal', 'Motor', 'Driving', 'School'];

export interface LoginBrandIntroProps {
  className?: string;
}

/**
 * Brand side of M-login-intro (docs/08 §4.5):
 * - 0–450 ms: logo roundel (112 px) opacity 0→1, scale 0.9→1, rotate −15°→0°
 * - 200–650 ms: title word-by-word opacity 0→1, y 6→0, 40 ms apart (no blur)
 * - From 650 ms: "Since 2011" with ShinyText
 * Reduced motion: everything visible at once.
 */
export function LoginBrandIntro({ className }: LoginBrandIntroProps) {
  const { reduceMotion } = useReduceMotion();
  const [shineActive, setShineActive] = useState(false);

  useEffect(() => {
    if (reduceMotion) {
      setShineActive(false);
      return;
    }
    const timer = window.setTimeout(() => setShineActive(true), 650);
    return () => window.clearTimeout(timer);
  }, [reduceMotion]);

  return (
    <div
      data-motion="M-login-intro-brand"
      data-reduced={reduceMotion ? 'true' : 'false'}
      className={`relative z-10 flex flex-col items-center gap-4 text-center ${className ?? ''}`}
    >
      <motion.div
        className="mb-3 h-28 w-28 overflow-hidden rounded-full"
        initial={reduceMotion ? false : { opacity: 0, scale: 0.9, rotate: -15 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ duration: ms.emphasis, ease: standardEase }}
      >
        <img
          src="/brand/logo-256.webp"
          alt="Pulikkal Motor Driving School logo"
          width={112}
          height={112}
          className="h-full w-full object-cover"
        />
      </motion.div>

      <h1 className="font-display text-2xl font-bold uppercase tracking-[0.02em] text-white md:text-[28px]">
        {SCHOOL_WORDS.map((word, idx) => (
          <motion.span
            key={word}
            className="mr-1.5 inline-block last:mr-0"
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: ms.base,
              delay: reduceMotion ? 0 : 0.2 + idx * 0.04,
              ease: standardEase,
            }}
          >
            {word}
          </motion.span>
        ))}
      </h1>

      <ShinyText
        text="Since 2011"
        active={shineActive}
        className="text-sm font-medium tracking-wide"
      />
    </div>
  );
}

export interface LoginCardIntroProps {
  children: ReactNode;
  className?: string;
}

/**
 * Card side of M-login-intro (docs/08 §4.5):
 * - 350–650 ms: sign-in card opacity 0→1, y 16→0 (interactive from frame 0)
 * Reduced motion: visible at once.
 */
export function LoginCardIntro({ children, className }: LoginCardIntroProps) {
  const { reduceMotion } = useReduceMotion();

  return (
    <motion.div
      data-motion="M-login-intro-card"
      data-reduced={reduceMotion ? 'true' : 'false'}
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: MOTION_CONSTANTS.cardRisePx }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: ms.slow,
        delay: reduceMotion ? 0 : 0.35,
        ease: standardEase,
      }}
    >
      {children}
    </motion.div>
  );
}

export interface LoginIntroProps {
  card: ReactNode;
  className?: string;
}

/**
 * M-login-intro (docs/08 §4.5):
 * - 0–450 ms: logo roundel (112 px) opacity 0→1, scale 0.9→1, rotate −15°→0°
 * - 200–650 ms: title word-by-word opacity 0→1, y 6→0, 40 ms apart (no blur)
 * - 350–650 ms: sign-in card opacity 0→1, y 16→0 (interactive from frame 0)
 * - From 650 ms: "Since 2011" with ShinyText
 * Reduced motion: everything visible at once.
 */
export function LoginIntro({ card, className }: LoginIntroProps) {
  const { reduceMotion } = useReduceMotion();

  return (
    <div
      data-motion="M-login-intro"
      data-reduced={reduceMotion ? 'true' : 'false'}
      className={`relative z-10 flex flex-col items-center gap-4 text-center ${className ?? ''}`}
    >
      <LoginBrandIntro />
      <LoginCardIntro className="mt-2 w-full max-w-sm">{card}</LoginCardIntro>
    </div>
  );
}
