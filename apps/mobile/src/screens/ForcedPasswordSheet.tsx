import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api, refreshAccount } from '../api';
import { resetToRoute } from '../lib/back-navigation';
import { signOutFromGoogleNative } from '../lib/google-signin';
import { forcedPasswordFailureText, passwordFormErrors, type PasswordFormErrors } from '../lib/password-forms';
import { removePushToken } from '../lib/push-native';
import { hapticError } from '../motion/haptics';
import { clearSession, setAccount, useSession } from '../session';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Sheet } from '../ui/Sheet';
import { toast } from '../ui/Toast';
import { fontFamily } from '../ui/fonts';

/**
 * D-121: when the office set this person's password, nothing else can be used until they choose their
 * own. The sheet cannot be dismissed (no backdrop tap, no ×, Back does nothing); "Sign out" is the only
 * way out. EP-AUTH-10 needs no current password while the flag is set.
 */
export function ForcedPasswordSheet() {
  const session = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState<PasswordFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const visible = session.status === 'signed_in' && session.mustChangePassword;
  const busy = saving || signingOut;

  async function save() {
    if (busy) return;
    const found = passwordFormErrors({ hasPassword: false, current: '', next, repeat });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await api.epAuth10({ new_password: next });
      setAccount({ username: session.username, hasPassword: true, mustChangePassword: false });
      setNext('');
      setRepeat('');
      toast.success('Password saved.');
      void refreshAccount();
    } catch (err) {
      hapticError();
      setErrors({ next: forcedPasswordFailureText(err) });
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    if (busy) return;
    setSigningOut(true);
    try {
      await removePushToken();
      await api.epAuth03();
    } catch {
      // The local session is cleared even when offline.
    } finally {
      await signOutFromGoogleNative();
      queryClient.clear();
      await clearSession(false);
      setSigningOut(false);
      setNext('');
      setRepeat('');
      setErrors({});
      resetToRoute(router, '/login');
    }
  }

  return (
    <Sheet
      visible={visible}
      dismissible={false}
      onClose={() => {}}
      title="Choose your own password"
      footer={
        <>
          <Button
            label="Save password"
            variant="primary"
            fullWidth
            loading={saving}
            disabled={busy}
            onPress={() => void save()}
          />
          <Button label="Sign out" variant="ghost" fullWidth disabled={busy} onPress={() => void signOut()} />
        </>
      }
    >
      <View style={styles.form}>
        <Text style={styles.text} maxFontSizeMultiplier={1.3}>
          Your password was set by the office. Choose a new one that only you know.
        </Text>
        <Field
          label="New password"
          value={next}
          onChangeText={setNext}
          error={errors.next}
          help="At least 8 characters."
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Field
          label="Repeat new password"
          value={repeat}
          onChangeText={setRepeat}
          error={errors.repeat}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: space[4],
  },
  text: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textMuted,
  },
});
