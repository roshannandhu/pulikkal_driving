import { colors } from '@pulikkal/shared/tokens';

export function DevPlaceholderPage() {
  return (
    <main className="min-h-screen p-8" style={{ backgroundColor: colors.bg, color: colors.text }}>
      <h1 className="text-xl font-bold">Developer pages</h1>
      <p className="mt-2 text-sm" style={{ color: colors.textSecondary }}>
        Available only in development and mock mode. Galleries and mock controls are added in
        stages F03, F04 and F07.
      </p>
    </main>
  );
}
