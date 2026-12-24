import * as Haptics from 'expo-haptics';

/** Haptics matching docs/08 §8. Safe no-op if unavailable on the device. */
export function hapticClassPlus(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

export function hapticClassMinus(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function hapticSuccess(): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function hapticError(): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

/** A light vibration: a saved vehicle log entry (docs/10 MOB-VEHICLE-LOG). */
export const hapticLight = hapticClassMinus;
