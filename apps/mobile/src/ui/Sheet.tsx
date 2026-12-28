import { colors, duration, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useEffect, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from '../motion/reduce';
import { fontFamily } from './fonts';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** False: no backdrop tap, no ×, and Back does nothing (D-121 "Choose your own password"). */
  dismissible?: boolean;
}

function noop() {}

/** Bottom sheet with M-sheet slide (300 ms up / 200 ms down) + backdrop fade (docs/08 §8). */
export function Sheet({ visible, onClose, title, children, footer, dismissible = true }: SheetProps) {
  const reduced = useReduceMotion();
  const translateY = useSharedValue(reduced ? 0 : 400);
  const backdropOpacity = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (!visible) return;
    if (reduced) {
      translateY.value = 0;
      backdropOpacity.value = 1;
      return;
    }
    translateY.value = 320;
    backdropOpacity.value = 0;
    translateY.value = withTiming(0, {
      duration: duration.slow,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
    backdropOpacity.value = withTiming(1, { duration: duration.base });
  }, [visible, reduced, translateY, backdropOpacity]);

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const backdropAnimStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={dismissible ? onClose : noop}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Animated.View style={[styles.backdrop, backdropAnimStyle]}>
          {dismissible ? (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close sheet"
            />
          ) : null}
        </Animated.View>
        <Animated.View style={[styles.panel, sheetAnimStyle]}>
          <View style={styles.header}>
            <Text style={styles.title} maxFontSizeMultiplier={1.3} numberOfLines={2}>
              {title}
            </Text>
            {dismissible ? (
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={styles.closeBtn}
              >
                <Text style={styles.closeText} maxFontSizeMultiplier={1.3}>
                  ×
                </Text>
              </Pressable>
            ) : null}
          </View>
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.backdrop,
  },
  panel: {
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  title: {
    flex: 1,
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.dialogTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  closeText: {
    fontSize: 24,
    lineHeight: 24,
    color: colors.textSecondary,
  },
  body: {
    maxHeight: '100%',
  },
  bodyContent: {
    padding: space[4],
    gap: space[3],
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.subtle,
    padding: space[4],
    gap: space[2],
  },
});
