// Stage A01: what Vitest can check without a phone. These read the source, the way the D-114 tests do.
// They do not replace the walk on a device (docs/13 section 9).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('A01 wiring', () => {
  it('bug 1: the hardware Back rule is wired once, in the root shell, and uses the pure function', () => {
    expect(read('app/_layout.tsx')).toContain('useHardwareBack()');
    const hook = read('src/lib/use-hardware-back.ts');
    expect(hook).toContain('decideHardwareBack(');
    expect(hook).toContain('hardwareBackPress');
    // The tab layouts and screens add no handler of their own for the rows of D-122.
    for (const rel of ['app/(staff)/(tabs)/_layout.tsx', 'app/(admin)/overview.tsx', 'app/login.tsx']) {
      expect(read(rel)).not.toContain('hardwareBackPress');
    }
  });

  it('bug 2: a push failure is shown inside the sheet, not as a toast, and the row refreshes', () => {
    const prompt = read('src/screens/PushPrompt.tsx');
    expect(prompt).toContain('pushFailureText(err');
    expect(prompt).not.toContain('handleMobileApiError');
    const row = read('src/screens/AppInfoCard.tsx');
    expect(row).toContain('useFocusEffect');
    expect(row).toContain('onPushChange');
    expect(row).toContain('Linking.openSettings()');
    expect(row).not.toMatch(/disabled=\{[^}]*on !== false/);
    expect(read('src/lib/push-native.ts')).toMatch(/savePushChoice[\s\S]*changeListeners/);
  });

  it('bug 4: bill photos use the normalised base address, and nothing else reads the raw variable', () => {
    const money = read('app/(staff)/(tabs)/money.tsx');
    expect(money).toContain('${API_BASE_URL}/api/files/');
    expect(money).not.toContain('process.env.EXPO_PUBLIC_API_BASE_URL');
  });

  it('bug 5: "No internet connection" is not the answer for every non-server error', () => {
    const api = read('src/api.ts');
    expect(api).toContain('nonApiErrorText(err)');
    expect(api).not.toContain("toast.error('No internet connection')");
  });

  it('bug 6: the Super Admin overview has the account card and the app info card', () => {
    const overview = read('app/(admin)/overview.tsx');
    expect(overview).toContain('<AccountCard />');
    expect(overview).toContain('<AppInfoCard />');
    expect(read('src/screens/MoreScreen.tsx')).toContain('<AppInfoCard />');
  });

  it('bug 7: the query focus follows the app state', () => {
    const layout = read('app/_layout.tsx');
    expect(layout).toContain('focusManager.setFocused(state === \'active\')');
  });

  it('bug 8: an unknown address shows "This page does not exist." and a way home', () => {
    const screen = read('app/+not-found.tsx');
    expect(screen).toContain('This page does not exist.');
    expect(screen).toContain('Go home');
    expect(screen).toContain('homeRouteOf(');
  });

  it('bug 9: the forced sheet cannot be dismissed and is mounted for every role', () => {
    const sheet = read('src/screens/ForcedPasswordSheet.tsx');
    expect(sheet).toContain('dismissible={false}');
    expect(sheet).toContain('Choose your own password');
    expect(sheet).toContain('Your password was set by the office. Choose a new one that only you know.');
    expect(sheet).toContain('Save password');
    expect(sheet).toContain('api.epAuth10({ new_password: next })');
    expect(read('app/_layout.tsx')).toContain('<ForcedPasswordSheet />');
    const ui = read('src/ui/Sheet.tsx');
    expect(ui).toContain('dismissible = true');
    expect(ui).toContain('onRequestClose={dismissible ? onClose : noop}');
  });

  it('bug 10: the two help lines follow D-121', () => {
    expect(read('app/login.tsx')).toContain('First time? Use the password the office gave you, or sign in with Google.');
    expect(read('app/forgot-password.tsx')).toContain(
      'No email? Ask the office to reset your password, or sign in with the Google button.',
    );
  });
});
