/**
 * Lazy wrapper around `@react-native-google-signin/google-signin` (docs/10 §4).
 * Loaded only when real Google sign-in or sign-out runs so mock mode and tests remain dependency-free.
 */
export async function signInWithGoogleNative(
  webClientId: string,
): Promise<{ status: 'success'; idToken: string } | { status: 'cancelled' }> {
  const { GoogleSignin, statusCodes } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  try {
    const result = await GoogleSignin.signIn();
    if (result.type !== 'success') {
      return { status: 'cancelled' };
    }
    const idToken = result.data.idToken;
    if (!idToken) {
      throw new Error('Google sign-in returned no ID token.');
    }
    return { status: 'success', idToken };
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (code === String(statusCodes.SIGN_IN_CANCELLED) || code === '12501') {
      return { status: 'cancelled' };
    }
    throw err;
  }
}

export async function signOutFromGoogleNative(): Promise<void> {
  try {
    const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
    await GoogleSignin.signOut();
  } catch {
    // Ignore when running in mock mode or when native Google Play Services is unavailable.
  }
}
