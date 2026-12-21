import { LazyMotion, MotionConfig } from 'motion/react';
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

const REDUCE_MOTION_STORAGE_KEY = 'pm.reduceMotion';

const loadFeatures = () => import('./features').then((mod) => mod.default);

interface ReduceMotionContextValue {
  /** True when either the system preference or the in-app switch requests reduced motion. */
  reduceMotion: boolean;
  /** True when the user switched "Reduce animations" on in the app menu. */
  userSetting: boolean;
  /** Updates the in-app "Reduce animations" setting (persisted in localStorage). */
  setReduceMotion: (enabled: boolean) => void;
}

const ReduceMotionContext = createContext<ReduceMotionContextValue>({
  reduceMotion: false,
  userSetting: false,
  setReduceMotion: () => {},
});

function readStoredSetting(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readSystemSetting(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const [userSetting, setUserSetting] = useState<boolean>(readStoredSetting);
  const [systemSetting, setSystemSetting] = useState<boolean>(readSystemSetting);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setSystemSetting(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (userSetting) {
      document.documentElement.setAttribute('data-reduce-motion', 'true');
    } else {
      document.documentElement.removeAttribute('data-reduce-motion');
    }
  }, [userSetting]);

  const setReduceMotion = useCallback((enabled: boolean) => {
    setUserSetting(enabled);
    if (typeof window !== 'undefined') {
      try {
        if (enabled) {
          window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, '1');
        } else {
          window.localStorage.removeItem(REDUCE_MOTION_STORAGE_KEY);
        }
      } catch {
        // localStorage may be unavailable
      }
    }
  }, []);

  const value = useMemo<ReduceMotionContextValue>(
    () => ({
      reduceMotion: userSetting || systemSetting,
      userSetting,
      setReduceMotion,
    }),
    [userSetting, systemSetting, setReduceMotion],
  );

  return (
    <ReduceMotionContext.Provider value={value}>
      <MotionConfig reducedMotion={userSetting ? 'always' : 'user'}>
        <LazyMotion features={loadFeatures} strict>
          {children}
        </LazyMotion>
      </MotionConfig>
    </ReduceMotionContext.Provider>
  );
}

export function useReduceMotion(): ReduceMotionContextValue {
  return useContext(ReduceMotionContext);
}
