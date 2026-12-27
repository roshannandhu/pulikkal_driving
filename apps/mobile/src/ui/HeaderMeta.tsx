import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { IS_MOCK_MODE } from '../api';
import { resetToRoute } from '../lib/back-navigation';
import { getCurrentBranchName, setSelectedBranch, useSession } from '../session';
import { Badge } from './Badge';
import { fontFamily } from './fonts';

/**
 * Header metadata shown on tab bars (docs/10 §5, docs/17 §4):
 * - For Super Admin inside a branch: tappable branch chip returning to MOB-ADMIN-OVERVIEW.
 * - In mock mode: "Mock data" warning badge.
 */
export function HeaderMeta({ showBranchChip = false }: { showBranchChip?: boolean }) {
  const session = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const isOwner = session.user?.role === 'super_admin';

  if (!IS_MOCK_MODE && !(showBranchChip && isOwner)) {
    return null;
  }

  return (
    <View style={styles.row}>
      {showBranchChip && isOwner ? (
        <Pressable
          onPress={() => {
            void setSelectedBranch(null).then(() => {
              queryClient.removeQueries({ queryKey: ['b'] });
              resetToRoute(router, '/(admin)/overview');
            });
          }}
          accessibilityRole="button"
          accessibilityLabel={`Branch ${getCurrentBranchName()}. Tap to switch branch.`}
          style={({ pressed }) => [styles.branchChip, pressed && styles.branchChipPressed]}
        >
          <Text style={styles.branchText} maxFontSizeMultiplier={1.2} numberOfLines={1}>
            {getCurrentBranchName()} ▾
          </Text>
        </Pressable>
      ) : null}
      {IS_MOCK_MODE ? <Badge label="Mock data" tone="warning" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    marginRight: space[3],
  },
  branchChip: {
    minHeight: 36,
    maxWidth: 130,
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.charcoal,
    backgroundColor: colors.blackHover,
    paddingHorizontal: space[3],
  },
  branchChipPressed: {
    opacity: 0.8,
  },
  branchText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.white,
  },
});
