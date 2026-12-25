import { ApiError } from '@pulikkal/shared';
import { requestTestSession } from '@pulikkal/shared/test-session';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import logoPng from '../assets/logo.png';
import { api, API_BASE_URL, completeTokenSignIn, IS_MOCK_MODE, observedFetch } from '../src/api';
import { signInWithGoogleNative } from '../src/lib/google-signin';
import { homeRouteOf, NO_APP_ROLE_TEXT } from '../src/lib/roles';
import { LoginIntro } from '../src/motion/LoginIntro';
import { clearSession, useSession } from '../src/session';
import { Badge } from '../src/ui/Badge';
import { Button } from '../src/ui/Button';
import { fontFamily } from '../src/ui/fonts';

const SAMPLE_USERS = [
  { email: 'owner@test', name: 'Owner', detail: 'Super Admin · All branches' },
  { email: 'staff.a@test', name: 'Priya', detail: 'Branch Staff · Pulikkal' },
  { email: 'instructor.a@test', name: 'Arun', detail: 'Instructor · Pulikkal' },
  { email: 'vehicle.a@test', name: 'Ravi', detail: 'Vehicle In-charge · Pulikkal' },
  { email: 'staff.b@test', name: 'Branch 2 Staff', detail: 'Branch Staff · Branch 2' },
  { email: 'instructor.b@test', name: 'Branch 2 Instructor', detail: 'Instructor · Branch 2' },
  { email: 'inactive@test', name: 'Inactive Staff', detail: 'Switched off account' },
] as const;

const LOGIN_ERROR_TEXT: Record<string, string> = {
  NOT_REGISTERED: 'This Google account is not registered. Contact the owner.',
  USER_INACTIVE: 'Your account is switched off. Contact the owner.',
  GOOGLE_TOKEN_INVALID: 'Could not verify sign-in. Try again.',
  RATE_LIMITED: 'Too many attempts. Wait a minute and try again.',
};

export default function LoginScreen() {
  const router = useRouter();
  const session = useSession();
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const version = Constants.expoConfig?.version ?? '0.1.0';
  // A signed-in role the app does not know was sent here by the index gate (docs/10 §4 step 6, D-109).
  const { denied } = useLocalSearchParams<{ denied?: string }>();
  const shownError =
    errorText ?? (denied ? NO_APP_ROLE_TEXT : session.expiredNotice ? 'Please sign in again' : null);

  useEffect(() => {
    if (denied) void clearSession(false);
  }, [denied]);

  async function handleGoogleSignIn() {
    if (IS_MOCK_MODE || googleBusy || busyEmail) return;
    const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
    if (!webClientId) {
      setErrorText('Google sign-in is not configured in this build.');
      return;
    }
    setErrorText(null);
    setGoogleBusy(true);
    try {
      const result = await signInWithGoogleNative(webClientId);
      if (result.status === 'cancelled') {
        return;
      }
      const authRes = await api.epAuth01({
        credential: result.idToken,
        login_slug: 'app',
        client: 'android',
      });
      if (!('token' in authRes) || !authRes.token) {
        setErrorText('Unexpected sign-in answer.');
        return;
      }
      const me = await completeTokenSignIn(authRes.token);
      const home = homeRouteOf(me.user.role);
      if (!home) {
        await clearSession(false);
        setErrorText(NO_APP_ROLE_TEXT);
        return;
      }
      router.replace(home);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorText(LOGIN_ERROR_TEXT[err.code] ?? err.message);
      } else {
        setErrorText('No internet connection');
      }
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleSampleSignIn(email: string) {
    if (busyEmail || googleBusy) return;
    setErrorText(null);
    setBusyEmail(email);
    try {
      const res = await requestTestSession(
        {
          client: 'android',
          baseUrl: API_BASE_URL,
          validateResponses: __DEV__ || IS_MOCK_MODE,
          fetch: observedFetch,
        },
        { email, client: 'android' },
      );
      if (!('token' in res)) {
        setErrorText('Unexpected sign-in answer.');
        return;
      }
      const me = await completeTokenSignIn(res.token);
      // Route by role, each one named (docs/10 §4 step 6, D-109). No role falls through to the staff tabs.
      const home = homeRouteOf(me.user.role);
      if (!home) {
        await clearSession(false);
        setErrorText(NO_APP_ROLE_TEXT);
        return;
      }
      router.replace(home);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorText(LOGIN_ERROR_TEXT[err.code] ?? err.message);
      } else {
        setErrorText('No internet connection');
      }
    } finally {
      setBusyEmail(null);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.top}>
        <LoginIntro>
          <View style={styles.logoWrap}>
            <Image source={logoPng} style={styles.logo} accessibilityLabel="Pulikkal Motor logo" />
          </View>
        </LoginIntro>

        <Text style={styles.title} maxFontSizeMultiplier={1.3}>
          Pulikkal Motor
        </Text>

        {IS_MOCK_MODE ? <Badge label="Mock data" tone="warning" /> : null}
      </View>

      <View style={styles.actions}>
        <Button
          label="Sign in with Google"
          variant="secondary"
          size="md"
          fullWidth
          loading={googleBusy}
          disabled={IS_MOCK_MODE || Boolean(busyEmail) || googleBusy}
          onPress={() => void handleGoogleSignIn()}
        />

        {shownError ? (
          <View style={styles.errorBox} accessibilityRole="alert">
            <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
              {shownError}
            </Text>
          </View>
        ) : null}

        {IS_MOCK_MODE || __DEV__ ? (
          <View style={styles.localPanel}>
            <Text style={styles.localTitle} maxFontSizeMultiplier={1.3}>
              Local sign-in (mock mode)
            </Text>
            {SAMPLE_USERS.map((u) => {
              const isBusy = busyEmail === u.email;
              return (
                <Pressable
                  key={u.email}
                  disabled={Boolean(busyEmail)}
                  onPress={() => void handleSampleSignIn(u.email)}
                  accessibilityRole="button"
                  accessibilityLabel={`Sign in as ${u.name}, ${u.detail}`}
                  style={({ pressed }) => [
                    styles.userRow,
                    pressed && styles.userRowPressed,
                    Boolean(busyEmail) && !isBusy && styles.userRowDim,
                  ]}
                >
                  <View style={styles.userInfo}>
                    <Text style={styles.userName} maxFontSizeMultiplier={1.3}>
                      {isBusy ? `Signing in as ${u.name}…` : u.name}
                    </Text>
                    <Text style={styles.userDetail} maxFontSizeMultiplier={1.3}>
                      {u.detail} · {u.email}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>

      <Text style={styles.version} maxFontSizeMultiplier={1.3}>
        Version {version}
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
    justifyContent: 'space-between',
    paddingHorizontal: space[5],
    paddingTop: space[12],
    paddingBottom: space[8],
    gap: space[6],
  },
  top: {
    alignItems: 'center',
    gap: space[3],
  },
  logoWrap: {
    width: 120,
    height: 120,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: colors.white,
  },
  logo: {
    width: 120,
    height: 120,
  },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 28,
    fontWeight: '700',
    color: colors.white,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  actions: {
    gap: space[4],
  },
  errorBox: {
    borderRadius: radius.sm,
    backgroundColor: colors.redSoft,
    borderWidth: 1,
    borderColor: colors.redBorder,
    paddingHorizontal: space[3],
    paddingVertical: space[2] + 2,
  },
  errorText: {
    fontFamily: fontFamily.sansMedium,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '500',
    color: colors.dangerText,
    textAlign: 'center',
  },
  localPanel: {
    borderRadius: radius.md,
    backgroundColor: colors.charcoal,
    padding: space[3],
    gap: space[2],
  },
  localTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.warningBorder,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: space[1],
  },
  userRow: {
    minHeight: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.blackHover,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    justifyContent: 'center',
  },
  userRowPressed: {
    opacity: 0.85,
  },
  userRowDim: {
    opacity: 0.5,
  },
  userInfo: {
    gap: 2,
  },
  userName: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.white,
  },
  userDetail: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textOnBlack,
  },
  version: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSubtle,
    textAlign: 'center',
  },
});
