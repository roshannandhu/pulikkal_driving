import { GROUP_SETUP_STEPS } from '@pulikkal/shared';

/** "How to set up the groups" (docs/09 SCR-GROUPS, D-113): the same five lines on web and Android. */
export function SetupSteps() {
  return (
    <div className="space-y-1.5 rounded-md border border-border bg-subtle p-3">
      <h3 className="text-[13px] font-bold text-text">How to set up the groups</h3>
      <ol className="list-decimal space-y-1 pl-5 text-[13px] text-text-secondary">
        {GROUP_SETUP_STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </div>
  );
}
