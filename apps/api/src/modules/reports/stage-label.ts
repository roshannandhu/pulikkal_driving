const STAGE_LABELS: Record<string, string> = {
  enrolled: 'Enrolled',
  learners_applied: "Learner's applied",
  learners_passed: "Learner's passed",
  test_scheduled: 'Test scheduled',
  test_passed: 'Test passed',
  licence_issued: 'Licence issued',
};

export function getStageLabel(stage: string): string {
  return STAGE_LABELS[stage] ?? stage;
}
