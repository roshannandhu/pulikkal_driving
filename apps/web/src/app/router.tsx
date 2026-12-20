import { colors } from '@pulikkal/shared/tokens';
import { createBrowserRouter } from 'react-router';

function PlaceholderPage() {
  return (
    <main
      className="flex min-h-screen flex-col items-center justify-center p-8 text-center"
      style={{ backgroundColor: colors.bg }}
    >
      <div className="mb-7 h-28 w-28 overflow-hidden rounded-full">
        <img
          src="/brand/logo-256.webp"
          alt="Pulikkal Motor Driving School logo"
          width={112}
          height={112}
          className="h-full w-full object-cover"
        />
      </div>
      <h1 className="text-2xl font-bold tracking-tight" style={{ color: colors.text }}>
        Pulikkal Motor Driving School
      </h1>
      <p className="mt-2 text-sm" style={{ color: colors.textSecondary }}>
        Since 2011
      </p>
    </main>
  );
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <PlaceholderPage />,
  },
]);
