import { enrolGroupOutcome } from '@pulikkal/shared';
import { toast } from '../../components/ui/Toast';

/**
 * D-113, docs/09 SCR-STUDENTS "The group at enrolment": after a student is saved, say which group they
 * went to. A step that needs office staff, or no group at all, stays on screen until dismissed (an error
 * toast), so that it is not read too late.
 */
export function toastEnrolOutcome(
  res: Parameters<typeof enrolGroupOutcome>[0],
  name: string,
  audience: 'staff' | 'instructor',
  enrolDate: string,
): void {
  const outcome = enrolGroupOutcome(res, name, audience, enrolDate);
  if (!outcome) return;
  if (outcome.warn) toast.error(outcome.text);
  else toast.info(outcome.text);
}
