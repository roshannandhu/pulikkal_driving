import { ApiError } from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { nonApiErrorText } from '../src/lib/error-text';
import { api } from '../src/api';
import { goBackOrFallback, type MobileRouterLike } from '../src/lib/back-navigation';
import { useIsOffline } from '../src/lib/online';
import { loginError } from '../src/lib/password-forms';
import { Button } from '../src/ui/Button';
import { Card } from '../src/ui/Card';
import { Field } from '../src/ui/Field';
import { fontFamily } from '../src/ui/fonts';

/**
 * Forgot password (D-115, EP-AUTH-08). Public: opened from MOB-LOGIN while signed out.
 * The emailed link opens the web page, so the app has no reset screen.
 */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const offline = useIsOffline();
  const [login, setLogin] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function send() {
    if (busy) return;
    const error = loginError(login);
    setFieldError(error);
    if (error) return;
    setSent(false);
    setBusy(true);
    try {
      await api.epAuth08({ login: login.trim() });
      setSent(true);
    } catch (err) {
      setFieldError(err instanceof ApiError ? err.message : nonApiErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
        Forgot password
      </Text>

      <Card style={styles.form}>
        <Field
          label="Gmail or user ID"
          value={login}
          onChangeText={setLogin}
          error={fieldError}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {sent ? (
          <View style={styles.sentBox} accessibilityRole="alert">
            <Text style={styles.sentText} maxFontSizeMultiplier={1.3}>
              If this account exists, a link was sent to its Gmail. It works for 30 minutes.
            </Text>
          </View>
        ) : null}
        <Button
          label="Send reset link"
          variant="primary"
          fullWidth
          loading={busy}
          disabled={offline || busy}
          onPress={() => void send()}
        />
        <Button
          label="Back to sign in"
          variant="ghost"
          size="sm"
          fullWidth
          onPress={() => goBackOrFallback(router as unknown as MobileRouterLike, '/login')}
        />
      </Card>

      <Text style={styles.note} maxFontSizeMultiplier={1.3}>
        No email? Ask the office to reset your password, or sign in with the Google button.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.black,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: space[5],
    paddingVertical: space[8],
    gap: space[5],
  },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 28,
    fontWeight: '700',
    color: colors.white,
    textAlign: 'center',
  },
  form: {
    gap: space[4],
  },
  sentBox: {
    borderRadius: radius.sm,
    backgroundColor: colors.muted,
    paddingHorizontal: space[3],
    paddingVertical: space[2] + 2,
  },
  sentText: {
    fontFamily: fontFamily.sansMedium,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '500',
    color: colors.text,
  },
  note: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textOnBlack,
    textAlign: 'center',
  },
});
