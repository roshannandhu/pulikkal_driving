import { ERRORS, type ErrorCode } from '@pulikkal/shared';
import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { api, IS_MOCK_MODE } from '../api';
import { resetToRoute } from '../lib/back-navigation';
import { leaveBranch } from '../lib/branch-switch';
import { signOutFromGoogleNative } from '../lib/google-signin';
import { onlineState } from '../lib/online';
import { removePushToken } from '../lib/push-native';
import { isOfficeRole, ROLE_LABELS } from '../lib/roles';
import { useReduceMotionSetting } from '../motion/reduce';
import {
  clearSession,
  getCurrentBranchName,
  useSession,
} from '../session';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Sheet } from '../ui/Sheet';
import { toast } from '../ui/Toast';
import { fontFamily } from '../ui/fonts';
import { AccountCard } from './AccountCard';
import { AppInfoCard } from './AppInfoCard';

const COMMON_ERROR_CODES: ErrorCode[] = [
  'INTERNAL',
  'RATE_LIMITED',
  'SERVICE_LIMIT',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'BRANCH_FORBIDDEN',
  'NOT_FOUND',
  'AMOUNT_EXCEEDS_BALANCE',
  'BACKDATE_NOTE_REQUIRED',
  'CLASS_COUNT_OUT_OF_RANGE',
  'CONFIRM_REQUIRED',
  'DUPLICATE_PHONE',
  'WRONG_STATUS',
].filter((code): code is ErrorCode => code in ERRORS);

interface MoreLink {
  label: string;
  route:
    | '/(staff)/staff'
    | '/(staff)/groups'
    | '/(staff)/past-students'
    | '/(staff)/paperwork'
    | '/(staff)/safety'
    | '/(staff)/whatsapp';
}

const OFFICE_LINKS: MoreLink[] = [
  { label: 'Staff and salary', route: '/(staff)/staff' },
  { label: 'Groups', route: '/(staff)/groups' },
  { label: 'Past students', route: '/(staff)/past-students' },
  { label: 'Road Safety Class', route: '/(staff)/safety' },
  { label: 'Paperwork', route: '/(staff)/paperwork' },
  { label: 'WhatsApp', route: '/(staff)/whatsapp' },
];

type MockControlsHandle = {
  get: () => {
    data: 'demo' | 'seed' | 'empty';
    speed: 'normal' | 'slow' | 'instant';
    offline: boolean;
    failNext: { on: 'save' | 'load'; code: ErrorCode; soft?: string[] } | null;
  };
  set: (patch: {
    data?: 'demo' | 'seed' | 'empty';
    speed?: 'normal' | 'slow' | 'instant';
    offline?: boolean;
    failNext?: { on: 'save' | 'load'; code: ErrorCode; soft?: string[] } | null;
  }) => unknown;
  reset: () => unknown;
};

function MockControlsCard() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [mockData, setMockData] = useState<'demo' | 'seed' | 'empty'>('demo');
  const [mockSpeed, setMockSpeed] = useState<'normal' | 'slow' | 'instant'>('normal');
  const [mockOffline, setMockOffline] = useState(false);
  const [failOn, setFailOn] = useState<'save' | 'load'>('save');
  const [failCode, setFailCode] = useState<ErrorCode>('INTERNAL');
  const [armedText, setArmedText] = useState('none');

  async function withControls(fn: (controls: MockControlsHandle) => void) {
    const mod = await import('@pulikkal/mock-api');
    fn(mod.controls as MockControlsHandle);
  }

  return (
    <Card>
      <View style={styles.cardTitleRow}>
        <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
          Mock controls
        </Text>
        <Badge label="Mock data" tone="warning" />
      </View>

      <Text style={styles.controlLabel} maxFontSizeMultiplier={1.3}>
        Data set
      </Text>
      <View style={styles.chipRow}>
        {(['demo', 'seed', 'empty'] as const).map((ds) => (
          <Badge
            key={ds}
            label={ds}
            chip
            active={mockData === ds}
            onPress={() => {
              setMockData(ds);
              void withControls((c) => {
                c.set({ data: ds });
                queryClient.clear();
                toast.info(`Data set: ${ds}`);
              });
            }}
          />
        ))}
      </View>

      <Text style={styles.controlLabel} maxFontSizeMultiplier={1.3}>
        Speed
      </Text>
      <View style={styles.chipRow}>
        {(['normal', 'slow', 'instant'] as const).map((sp) => (
          <Badge
            key={sp}
            label={sp}
            chip
            active={mockSpeed === sp}
            onPress={() => {
              setMockSpeed(sp);
              void withControls((c) => {
                c.set({ speed: sp });
                toast.info(`Speed: ${sp}`);
              });
            }}
          />
        ))}
      </View>

      <View style={styles.switchRow}>
        <Text style={styles.rowText} maxFontSizeMultiplier={1.3}>
          Offline
        </Text>
        <Switch
          value={mockOffline}
          accessibilityLabel="Mock offline mode"
          onValueChange={(next) => {
            setMockOffline(next);
            void withControls((c) => {
              c.set({ offline: next });
              if (next) {
                onlineState.markOffline();
              } else {
                void api
                  .epAuth06()
                  .then(() => {
                    onlineState.markOnline();
                    void queryClient.invalidateQueries();
                    toast.success('Back online');
                  })
                  .catch(() => {});
              }
            });
          }}
        />
      </View>

      <Text style={styles.controlLabel} maxFontSizeMultiplier={1.3}>
        Fail next ({failOn}: {armedText})
      </Text>
      <View style={styles.chipRow}>
        <Badge label="Next save" chip active={failOn === 'save'} onPress={() => setFailOn('save')} />
        <Badge label="Next load" chip active={failOn === 'load'} onPress={() => setFailOn('load')} />
      </View>
      <View style={styles.chipRow}>
        {COMMON_ERROR_CODES.map((code) => (
          <Badge
            key={code}
            label={code}
            chip
            active={failCode === code}
            onPress={() => setFailCode(code)}
          />
        ))}
      </View>
      <View style={styles.btnRow}>
        <Button
          label="Arm"
          variant="dark"
          size="sm"
          onPress={() => {
            void withControls((c) => {
              c.set({ failNext: { on: failOn, code: failCode } });
              setArmedText(`${failOn} -> ${failCode}`);
              toast.info(`Armed ${failOn} -> ${failCode}`);
            });
          }}
        />
        <Button
          label="Clear"
          variant="secondary"
          size="sm"
          onPress={() => {
            void withControls((c) => {
              c.set({ failNext: null });
              setArmedText('none');
              toast.info('Cleared fail next');
            });
          }}
        />
      </View>

      <View style={styles.btnRow}>
        <Button
          label="Reset data"
          variant="secondary"
          size="sm"
          onPress={() => {
            void withControls((c) => {
              c.reset();
              onlineState.resetServiceLimit();
              setMockOffline(false);
              setArmedText('none');
              queryClient.clear();
              toast.success('Sample data reset');
            });
          }}
        />
        <Button
          label="Component kit"
          variant="ghost"
          size="sm"
          onPress={() => router.push('/dev-kit')}
        />
      </View>
    </Card>
  );
}

/**
 * Shared MOB-MORE screen for every role (docs/10 §6). The links are for staff and the Super Admin only:
 * an instructor and a Vehicle In-charge see the profile, the switch, the version and Sign out (D-109).
 */
export function MoreScreen() {
  const session = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [inAppReduced, setInAppReduced] = useReduceMotionSetting();
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const user = session.user;
  const role = user?.role;
  const isOffice = isOfficeRole(role);
  const isOwner = role === 'super_admin';
  async function confirmSignOut() {
    setSigningOut(true);
    try {
      // D-119: this phone's push token goes first; a failure does not block sign-out.
      await removePushToken();
      await api.epAuth03();
    } catch {
      // Clear local session even if offline
    } finally {
      await signOutFromGoogleNative();
      setSigningOut(false);
      setSignOutOpen(false);
      queryClient.clear();
      await clearSession(false);
      resetToRoute(router, '/login');
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Card>
        <Text style={styles.profileName} maxFontSizeMultiplier={1.3}>
          {user?.name ?? 'User'}
        </Text>
        <Text style={styles.profileMeta} maxFontSizeMultiplier={1.3}>
          {user?.email ?? ''}
        </Text>
        <View style={styles.badgeRow}>
          {role && ROLE_LABELS[role] ? <Badge label={ROLE_LABELS[role]} tone="dark" /> : null}
          <Badge label={getCurrentBranchName()} tone="neutral" />
        </View>
      </Card>

      {isOffice ? (
        <Card padded={false}>
          {OFFICE_LINKS.map((item, idx) => (
            <Pressable
              key={item.route}
              onPress={() => router.push(item.route)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              style={({ pressed }) => [
                styles.menuRow,
                idx > 0 && styles.menuRowBorder,
                pressed && styles.menuRowPressed,
              ]}
            >
              <Text style={styles.rowText} maxFontSizeMultiplier={1.3}>
                {item.label}
              </Text>
              <Text style={styles.chevron} maxFontSizeMultiplier={1.3}>
                ›
              </Text>
            </Pressable>
          ))}
        </Card>
      ) : null}

      {isOwner ? (
        <Card padded={false}>
          <Pressable
            onPress={() => {
              void leaveBranch(router, queryClient);
            }}
            accessibilityRole="button"
            accessibilityLabel="Switch branch"
            style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
          >
            <Text style={styles.rowText} maxFontSizeMultiplier={1.3}>
              Switch branch
            </Text>
            <Text style={styles.chevron} maxFontSizeMultiplier={1.3}>
              ›
            </Text>
          </Pressable>
        </Card>
      ) : null}

      <AccountCard />

      <Card>
        <View style={styles.switchRow}>
          <Text style={styles.rowText} maxFontSizeMultiplier={1.3}>
            Reduce animations
          </Text>
          <Switch
            value={inAppReduced}
            onValueChange={setInAppReduced}
            accessibilityLabel="Reduce animations"
          />
        </View>
      </Card>

      <AppInfoCard />

      {IS_MOCK_MODE ? <MockControlsCard /> : null}

      <Button
        label="Sign out"
        variant="danger-outline"
        fullWidth
        onPress={() => setSignOutOpen(true)}
      />

      <Text style={styles.version} maxFontSizeMultiplier={1.3}>
        Pulikkal Motor
      </Text>

      <Sheet
        visible={signOutOpen}
        onClose={() => {
          if (!signingOut) setSignOutOpen(false);
        }}
        title="Sign out?"
        footer={
          <>
            <Button
              label="Sign out"
              variant="danger-outline"
              fullWidth
              loading={signingOut}
              onPress={() => void confirmSignOut()}
            />
            <Button
              label="Go back"
              variant="ghost"
              fullWidth
              disabled={signingOut}
              onPress={() => setSignOutOpen(false)}
            />
          </>
        }
      >
        <Text style={styles.profileMeta} maxFontSizeMultiplier={1.3}>
          You will need to sign in again to use the app.
        </Text>
      </Sheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: space[4],
    gap: space[4],
    paddingBottom: space[10],
  },
  profileName: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.dialogTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  profileMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textMuted,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    marginTop: space[3],
  },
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
  switchRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space[2],
  },
  sectionTitle: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  controlLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
    marginTop: space[3],
    marginBottom: space[1] + 2,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    marginTop: space[3],
  },
  version: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
