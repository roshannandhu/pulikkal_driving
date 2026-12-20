import { Button } from '../../../components/ui/Button';

/**
 * SCR-ERROR daily limit full-page view (docs/09 §5, docs/02 §10).
 * Shown without the app shell whenever any response returns SERVICE_LIMIT.
 */
export function ServiceLimitScreen() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-8 text-center">
      <div className="w-full max-w-md rounded-md border border-border bg-surface p-8 shadow-xs">
        <div className="mx-auto mb-6 h-24 w-24 overflow-hidden rounded-full">
          <img
            src="/brand/logo-256.webp"
            alt="Pulikkal Motor Driving School logo"
            width={96}
            height={96}
            className="h-full w-full object-cover"
          />
        </div>
        <h1 className="text-[18px] font-bold leading-[1.35] text-text">
          The system has reached today&apos;s free usage limit. Contact the owner.
        </h1>
        <p className="mt-2 text-[14px] text-text-secondary">
          It will work again after 5:30 am.
        </p>
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </div>
      </div>
    </main>
  );
}
