import { colors, duration, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutDown } from 'react-native-reanimated';
import { useReduceMotion } from '../motion/reduce';
import { fontFamily } from './fonts';

type ToastTone = 'success' | 'error' | 'info';

/** One button on a toast, such as "Undo" (D-116). A toast with a button stays 10 seconds. */
export interface ToastAction {
  label: string;
  onPress: () => void;
}

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
  action?: ToastAction;
}

type Listener = (items: ToastItem[]) => void;

let seq = 0;
let queue: ToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) {
    l(queue);
  }
}

function push(tone: ToastTone, message: string, action?: ToastAction) {
  const id = ++seq;
  queue = [...queue, { id, tone, message, action }].slice(-3);
  emit();
  setTimeout(() => dismiss(id), action ? 10_000 : 3500);
}

function dismiss(id: number) {
  queue = queue.filter((t) => t.id !== id);
  emit();
}

export const toast = {
  success: (message: string, action?: ToastAction) => push('success', message, action),
  error: (message: string) => push('error', message),
  info: (message: string) => push('info', message),
};

const TONE_BG: Record<ToastTone, string> = {
  success: colors.black,
  error: colors.red,
  info: colors.black,
};

/** Toast overlay (max 3 visible, M-toast FadeInUp 200ms / FadeOutDown 150ms). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const reduced = useReduceMotion();
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    listeners.add(setItems);
    return () => {
      listeners.delete(setItems);
    };
  }, []);

  return (
    <View style={styles.root}>
      {children}
      <View pointerEvents="box-none" style={styles.overlay}>
        {items.map((item) => {
          const content = (
            <Pressable
              onPress={() => dismiss(item.id)}
              accessibilityRole="alert"
              style={[styles.toast, { backgroundColor: TONE_BG[item.tone] }]}
            >
              <Text style={styles.text} maxFontSizeMultiplier={1.3}>
                {item.message}
              </Text>
              {item.action ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    dismiss(item.id);
                    item.action?.onPress();
                  }}
                  style={styles.action}
                >
                  <Text style={styles.actionText} maxFontSizeMultiplier={1.3}>
                    {item.action.label}
                  </Text>
                </Pressable>
              ) : null}
            </Pressable>
          );

          if (reduced) {
            return <View key={item.id}>{content}</View>;
          }

          return (
            <Animated.View
              key={item.id}
              entering={FadeInUp.duration(duration.base)}
              exiting={FadeOutDown.duration(duration.fast)}
            >
              {content}
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    bottom: space[6],
    gap: space[2],
  },
  toast: {
    minHeight: 44,
    borderRadius: radius.sm,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '700',
    color: colors.white,
    textDecorationLine: 'underline',
  },
  text: {
    flex: 1,
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.white,
  },
});
