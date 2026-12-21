import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../../src/api';
import { clearSession, setSelectedBranch, useSession } from '../../src/session';
import { Button } from '../../src/ui/Button';
import { Card } from '../../src/ui/Card';
import { fontFamily } from '../../src/ui/fonts';

export default function AdminOverviewPlaceholder() {
  const session = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();

  async function openBranch(slug: string) {
    queryClient.removeQueries({ queryKey: ['b'] });
    await setSelectedBranch(slug);
    router.replace('/(staff)/(tabs)');
  }

  async function handleSignOut() {
    try {
      await api.epAuth03();
    } catch {
      // Ignore network errors during local sign-out
    }
    queryClient.clear();
    await clearSession(false);
    router.replace('/login');
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title} maxFontSizeMultiplier={1.3}>
        Choose a branch
      </Text>
      <Text style={styles.sub} maxFontSizeMultiplier={1.3}>
        Signed in as {session.user?.name ?? 'Owner'} (full overview arrives in Stage F17)
      </Text>

      <View style={styles.list}>
        {session.branches.map((branch) => (
          <Pressable
            key={branch.id}
            onPress={() => void openBranch(branch.slug)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${branch.name}`}
          >
            <Card>
              <Text style={styles.branchName} maxFontSizeMultiplier={1.3}>
                {branch.name}
              </Text>
              <Text style={styles.branchSlug} maxFontSizeMultiplier={1.3}>
                {branch.slug} · Tap to open branch tabs
              </Text>
            </Card>
          </Pressable>
        ))}
      </View>

      <Button
        label="Sign out"
        variant="danger-outline"
        fullWidth
        onPress={() => void handleSignOut()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space[4], gap: space[4] },
  title: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.pageTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  sub: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textMuted,
  },
  list: { gap: space[3] },
  branchName: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  branchSlug: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
    marginTop: space[1],
  },
});
