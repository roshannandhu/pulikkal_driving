import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { hapticSuccess } from './haptics';
import { SuccessCheck } from './SuccessCheck';

export interface PaymentSavedProps {
  playKey: number;
  onDone?: () => void;
}

/** M-payment-saved (docs/08 §8): success check + success haptic, then notifies parent. */
export function PaymentSaved({ playKey, onDone }: PaymentSavedProps) {
  useEffect(() => {
    hapticSuccess();
    const timer = setTimeout(() => {
      onDone?.();
    }, 800);
    return () => clearTimeout(timer);
  }, [playKey, onDone]);

  return (
    <View style={styles.wrap}>
      <SuccessCheck size={48} playKey={playKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
