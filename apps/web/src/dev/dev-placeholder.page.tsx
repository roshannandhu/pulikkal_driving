import { Link } from 'react-router';

export function DevPlaceholderPage() {
  return (
    <main className="min-h-screen bg-bg p-8 text-text">
      <h1 className="font-display text-2xl font-bold uppercase tracking-[0.02em]">
        Developer pages
      </h1>
      <p className="mt-2 text-sm text-text-secondary">
        Available only in development and mock mode. Mock controls arrive in stage F07.
      </p>
      <ul className="mt-4 space-y-2 text-sm">
        <li>
          <Link to="/dev/components" className="font-semibold text-red underline">
            Open component gallery (/dev/components)
          </Link>
        </li>
        <li>
          <Link to="/dev/motion" className="font-semibold text-red underline">
            Open motion gallery (/dev/motion)
          </Link>
        </li>
      </ul>
    </main>
  );
}
