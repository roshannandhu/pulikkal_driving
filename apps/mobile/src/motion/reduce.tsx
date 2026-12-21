import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

const REDUCE_KEY = 'pm.reduceMotion';

interface ReduceMotionContextValue {
  inAppReduced: boolean;
  setInAppReduced: (value: boolean) => void;
  reduced: boolean;
}

const ReduceMotionContext = createContext<ReduceMotionContextValue>({
  inAppReduced: false,
  setInAppReduced: () => {},
  reduced: false,
});

export function ReduceMotionProvider({ children }: { children: ReactNode }) {
  const osReduced = useReducedMotion();
  const [inAppReduced, setInAppReducedState] = useState(false);

  useEffect(() => {
    let active = true;
    void SecureStore.getItemAsync(REDUCE_KEY)
      .then((val) => {
        if (active && val === '1') {
          setInAppReducedState(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setInAppReduced = useCallback((value: boolean) => {
    setInAppReducedState(value);
    void SecureStore.setItemAsync(REDUCE_KEY, value ? '1' : '0').catch(() => {});
  }, []);

  return (
    <ReduceMotionContext.Provider
      value={{
        inAppReduced,
        setInAppReduced,
        reduced: Boolean(osReduced) || inAppReduced,
      }}
    >
      {children}
    </ReduceMotionContext.Provider>
  );
}

/** True when either the OS "Remove animations" setting or the in-app switch is on. */
export function useReduceMotion(): boolean {
  return useContext(ReduceMotionContext).reduced;
}

/** Returns [inAppEnabled, setInAppEnabled] for the MOB-MORE "Reduce animations" switch. */
export function useReduceMotionSetting(): [boolean, (value: boolean) => void] {
  const ctx = useContext(ReduceMotionContext);
  return [ctx.inAppReduced, ctx.setInAppReduced];
}
