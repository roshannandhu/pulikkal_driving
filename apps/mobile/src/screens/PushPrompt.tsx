import { colors, typeScale } from '@pulikkal/shared/tokens';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { handleMobileApiError } from '../api';
import { PUSH_ASK_BODY, PUSH_ASK_TITLE, PUSH_BLOCKED_TEXT, shouldAskForPush } from '../lib/push';
import {
  PUSH_PROJECT_ID,
  readPushChoice,
  resendPushToken,
  savePushChoice,
  turnOnPush,
} from '../lib/push-native';
import { useSession } from '../session';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { toast } from '../ui/Toast';
import { fontFamily } from '../ui/fonts';

/**
 * D-119: after sign-in, once per phone, asks whether to get alerts. On every later start (and sign-in)
 * with alerts on, the push token is sent again. Renders nothing when the build has no project ID.
 */
export function PushPrompt() {
  const session = useSession();
  const userId = session.status === 'signed_in' ? (session.user?.id ?? null) : null;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!PUSH_PROJECT_ID || !userId) {
      setOpen(false);
      return;
    }
    let live = true;
    void readPushChoice().then((choice) => {
      if (!live) return;
      if (shouldAskForPush(true, choice)) setOpen(true);
      else void resendPushToken();
    });
    return () => {
      live = false;
    };
  }, [userId]);

  async function notNow() {
    if (busy) return;
    setOpen(false);
    await savePushChoice('off');
  }

  async function turnOn() {
    if (busy) return;
    setBusy(true);
    try {
      const permission = await turnOnPush();
      // Refused: asked once is enough. MOB-MORE "Notifications" asks again.
      if (permission !== 'granted') await savePushChoice('off');
      if (permission === 'blocked') toast.error(PUSH_BLOCKED_TEXT);
      setOpen(false);
    } catch (err) {
      // No token or no connection: the question stays, so "Turn on" can be pressed again.
      handleMobileApiError(err);
    } finally {
      setBusy(false);
    }
  }

  if (!PUSH_PROJECT_ID) return null;

  return (
    <Sheet
      visible={open}
      onClose={() => void notNow()}
      title={PUSH_ASK_TITLE}
      footer={
        <>
          <Button label="Turn on" variant="primary" fullWidth loading={busy} onPress={() => void turnOn()} />
          <Button label="Not now" variant="ghost" fullWidth disabled={busy} onPress={() => void notNow()} />
        </>
      }
    >
      <Text style={styles.body} maxFontSizeMultiplier={1.3}>
        {PUSH_ASK_BODY}
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textMuted,
  },
});
