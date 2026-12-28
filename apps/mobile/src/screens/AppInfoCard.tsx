import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import Constants from 'expo-constants';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { UPDATE_STATE_TEXT } from '../lib/app-update';
import { restartForUpdate, updateChecker, UPDATES_ON, useUpdateState } from '../lib/app-update-native';
import { PUSH_BLOCKED_TEXT, pushFailureText } from '../lib/push';
import { onPushChange, PUSH_PROJECT_ID, readPushOn, turnOnPush } from '../lib/push-native';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { fontFamily } from '../ui/fonts';

/**
 * MOB-MORE "Notifications" (D-119): On or Off. A tap while Off asks Android and sends the token; a tap
 * while On opens the Android settings of the app. The state is read again when the screen gains focus,
 * when the app comes back from Android settings, and when the question sheet saves a choice.
 */
function NotificationsRow() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const refresh = useCallback(() => {
    void readPushOn().then((value) => {
      setOn(value);
      if (value) setNote(null);
    });
  }, []);

  useFocusEffect(refresh);
  useEffect(() => onPushChange(refresh), [refresh]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  async function onPress() {
    if (busy || on === null) return;
    if (on) {
      await Linking.openSettings().catch(() => {});
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const permission = await turnOnPush();
      setOn(permission === 'granted');
      if (permission === 'blocked') {
        setNote(PUSH_BLOCKED_TEXT);
        await Linking.openSettings().catch(() => {});
      }
    } catch (err) {
      setNote(pushFailureText(err, 'row'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable
      onPress={() => void onPress()}
      disabled={busy || on === null}
      accessibilityRole="button"
      accessibilityLabel={`Notifications, ${on ? 'On' : 'Off'}`}
      style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
    >
      <View style={styles.rowTextWrap}>
        <Text style={styles.rowText} maxFontSizeMultiplier={1.3}>
          Notifications
        </Text>
        {note ? (
          <Text style={styles.rowNote} maxFontSizeMultiplier={1.3}>
            {note}
          </Text>
        ) : null}
      </View>
      <Text style={styles.rowValue} maxFontSizeMultiplier={1.3}>
        {on === null ? '' : on ? 'On' : 'Off'}
      </Text>
    </Pressable>
  );
}

/**
 * The Notifications row, the version and the update rows of MOB-MORE. Every role has them, and the
 * Super Admin's overview shows the same card (docs/10 MOB-MORE, MOB-ADMIN-OVERVIEW).
 */
export function AppInfoCard() {
  const version = Constants.expoConfig?.version ?? '0.1.0';
  const updateState = useUpdateState();

  return (
    <Card padded={false}>
      {PUSH_PROJECT_ID ? <NotificationsRow /> : null}
      <View style={[styles.menuRow, PUSH_PROJECT_ID ? styles.menuRowBorder : null]}>
        <Text style={styles.rowText} maxFontSizeMultiplier={1.3}>
          Version {version}
        </Text>
      </View>
      {UPDATES_ON && updateState !== 'ready' ? (
        <Pressable
          onPress={() => void updateChecker.check(true)}
          disabled={updateState === 'checking'}
          accessibilityRole="button"
          accessibilityLabel="Check for update"
          style={({ pressed }) => [styles.menuRow, styles.menuRowBorder, pressed && styles.menuRowPressed]}
        >
          <View style={styles.rowTextWrap}>
            <Text style={styles.rowText} maxFontSizeMultiplier={1.3}>
              Check for update
            </Text>
            {UPDATE_STATE_TEXT[updateState] ? (
              <Text style={styles.rowNote} maxFontSizeMultiplier={1.3}>
                {UPDATE_STATE_TEXT[updateState]}
              </Text>
            ) : null}
          </View>
        </Pressable>
      ) : null}
      {UPDATES_ON && updateState === 'ready' ? (
        <View style={[styles.menuRow, styles.menuRowBorder]}>
          <View style={styles.rowTextWrap}>
            <Text style={styles.rowText} maxFontSizeMultiplier={1.3}>
              Update ready
            </Text>
            <Text style={styles.rowNote} maxFontSizeMultiplier={1.3}>
              {UPDATE_STATE_TEXT.ready}
            </Text>
          </View>
          <Button label="Restart" variant="primary" size="sm" onPress={() => void restartForUpdate()} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  menuRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
  },
  menuRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  menuRowPressed: {
    backgroundColor: colors.muted,
  },
  rowText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  rowTextWrap: {
    flex: 1,
    paddingVertical: space[2],
    gap: 2,
  },
  rowNote: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  rowValue: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textMuted,
  },
});
