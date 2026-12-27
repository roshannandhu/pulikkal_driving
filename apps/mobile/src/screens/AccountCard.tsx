import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, handleMobileApiError, refreshAccount } from '../api';
import { useIsOffline } from '../lib/online';
import {
  cleanUsername,
  passwordFormErrors,
  usernameError,
  type PasswordFormErrors,
} from '../lib/password-forms';
import { hapticError } from '../motion/haptics';
import { setAccount, useSession } from '../session';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Sheet } from '../ui/Sheet';
import { toast } from '../ui/Toast';
import { fontFamily } from '../ui/fonts';

const USERNAME_HELP_TEXT =
  '4 to 20 characters: small letters, numbers, dot or underscore. You can sign in with it instead of your Gmail.';

/**
 * The "Password" and "User ID" items of MOB-MORE with their sheets (D-115, EP-AUTH-10, EP-AUTH-11).
 * Every role sees them: each person sets their own password and user ID.
 */
export function AccountCard() {
  const session = useSession();
  const offline = useIsOffline();
  const { username, hasPassword } = session;

  const [open, setOpen] = useState<'password' | 'username' | null>(null);
  const [saving, setSaving] = useState(false);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<PasswordFormErrors>({});

  const [userId, setUserId] = useState('');
  const [userIdError, setUserIdError] = useState<string | undefined>();

  function openPassword() {
    setCurrent('');
    setNext('');
    setRepeat('');
    setPasswordErrors({});
    setOpen('password');
  }

  function openUsername() {
    setUserId(username ?? '');
    setUserIdError(undefined);
    setOpen('username');
  }

  function close() {
    if (!saving) setOpen(null);
  }

  async function savePassword() {
    if (saving) return;
    const errors = passwordFormErrors({ hasPassword, current, next, repeat });
    setPasswordErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setSaving(true);
    try {
      await api.epAuth10(
        hasPassword ? { current_password: current, new_password: next } : { new_password: next },
      );
      setAccount({ username, hasPassword: true });
      setOpen(null);
      toast.success('Password saved.');
      void refreshAccount();
    } catch (err) {
      hapticError();
      // The sheet covers the toast layer, so a rule error is shown at its field.
      handleMobileApiError(err, {
        onFieldErrors: (fields) =>
          setPasswordErrors({ current: fields.current_password, next: fields.new_password }),
        onRuleError: (message, code) =>
          setPasswordErrors(
            code === 'WRONG_PASSWORD' && hasPassword ? { current: message } : { next: message },
          ),
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveUsername(value: string | null) {
    if (saving) return;
    if (value !== null) {
      const error = usernameError(value);
      setUserIdError(error);
      if (error) return;
    }
    setSaving(true);
    try {
      const answer = await api.epAuth11({ username: value === null ? null : cleanUsername(value) });
      setAccount({ username: answer.username, hasPassword });
      setOpen(null);
      toast.success(value === null ? 'User ID removed.' : 'User ID saved.');
      void refreshAccount();
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onFieldErrors: (fields) => setUserIdError(fields.username ?? Object.values(fields)[0]),
        onRuleError: (message) => setUserIdError(message),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Card padded={false}>
        <Pressable
          onPress={openPassword}
          accessibilityRole="button"
          accessibilityLabel="Password"
          style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
        >
          <Text style={styles.rowText} maxFontSizeMultiplier={1.3}>
            Password
          </Text>
          <Text style={styles.chevron} maxFontSizeMultiplier={1.3}>
            ›
          </Text>
        </Pressable>
        <Pressable
          onPress={openUsername}
          accessibilityRole="button"
          accessibilityLabel="User ID"
          style={({ pressed }) => [
            styles.menuRow,
            styles.menuRowBorder,
            pressed && styles.menuRowPressed,
          ]}
        >
          <Text style={styles.rowText} maxFontSizeMultiplier={1.3}>
            User ID
          </Text>
          <Text style={styles.chevron} maxFontSizeMultiplier={1.3}>
            ›
          </Text>
        </Pressable>
      </Card>

      <Sheet
        visible={open === 'password'}
        onClose={close}
        title={hasPassword ? 'Change password' : 'Set password'}
        footer={
          <Button
            label="Save"
            variant="primary"
            fullWidth
            loading={saving}
            disabled={offline || saving}
            onPress={() => void savePassword()}
          />
        }
      >
        <View style={styles.form}>
          {hasPassword ? (
            <Field
              label="Current password"
              value={current}
              onChangeText={setCurrent}
              error={passwordErrors.current}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
          ) : null}
          <Field
            label="New password"
            value={next}
            onChangeText={setNext}
            error={passwordErrors.next}
            help="At least 8 characters."
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Field
            label="Repeat new password"
            value={repeat}
            onChangeText={setRepeat}
            error={passwordErrors.repeat}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
      </Sheet>

      <Sheet
        visible={open === 'username'}
        onClose={close}
        title="User ID"
        footer={
          <>
            <Button
              label="Save"
              variant="primary"
              fullWidth
              loading={saving}
              disabled={offline || saving}
              onPress={() => void saveUsername(userId)}
            />
            {username ? (
              <Button
                label="Remove user ID"
                variant="secondary"
                fullWidth
                disabled={offline || saving}
                onPress={() => void saveUsername(null)}
              />
            ) : null}
          </>
        }
      >
        <Field
          label="User ID"
          value={userId}
          onChangeText={setUserId}
          error={userIdError}
          help={USERNAME_HELP_TEXT}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
        />
      </Sheet>
    </>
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
  chevron: {
    fontSize: 22,
    color: colors.textMuted,
  },
  form: {
    gap: space[4],
  },
});
