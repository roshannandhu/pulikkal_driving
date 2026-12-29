import { type GroupMismatch, type Student } from '@pulikkal/shared';
import { useRef, useState } from 'react';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { toast } from '../../../components/ui/Toast';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useAddGroupMembers } from '../../groups/api';

/** The toast of a gender edit that left the student in a group of the other gender with nowhere to go. */
export function staysInGroupText(name: string, current: string, enrolDate: string): string {
  return `Saved. ${name} stays in ${current}: no group of the new gender covers ${enrolDate}.`;
}

interface Offer {
  student: Pick<Student, 'id' | 'name' | 'enrol_date'>;
  current: string;
  suggested: { id: number; name: string };
}

/**
 * "Move {name} to {group}?" after a gender edit (docs/09 SCR-STUDENT-FORM and SCR-STUDENT-PROFILE,
 * BR-GRP-17, D-129). The save has already succeeded and moved nobody: the page that owns the form calls
 * `offer` with the `group_mismatch` of the answer, renders `dialog`, and a yes sends EP-GRP-05 for the
 * suggested group. A no, or a close, changes nothing and the red "Wrong group" mark stays.
 */
export function useMoveToGroupPrompt(slug: string) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const moveMutation = useAddGroupMembers(slug);
  const keys = useRef<IdempotencyKeys>(new Map());

  async function move() {
    if (!offer) return;
    const body = { student_ids: [offer.student.id] };
    try {
      await sendWithKey(keys.current, `moveAfterEdit:${offer.suggested.id}:${offer.student.id}`, body, (key) =>
        moveMutation.mutateAsync({ id: offer.suggested.id, body, idempotencyKey: key }),
      );
      toast.success(`Moved to ${offer.suggested.name}. The software adds them on WhatsApp, or sends the link.`);
      setOffer(null);
    } catch {
      toast.error('Could not move the student. Try again.');
    }
  }

  return {
    /** Opens the question when the answer names a group of the new gender; the caller shows the toast otherwise. */
    offer(student: Offer['student'], mismatch: GroupMismatch) {
      if (mismatch.suggested) {
        setOffer({ student, current: mismatch.current.name, suggested: mismatch.suggested });
      }
    },
    dialog: (
      <ConfirmDialog
        open={offer !== null}
        onOpenChange={(open) => {
          if (!open) setOffer(null);
        }}
        title={offer ? `Move ${offer.student.name} to ${offer.suggested.name}?` : ''}
        consequence={
          offer
            ? `${offer.student.name} is in ${offer.current}, which is a group for the other gender. ${offer.suggested.name} is the group of the new gender that covers ${offer.student.enrol_date}.`
            : ''
        }
        cancelLabel="Not now"
        confirmLabel={offer ? `Move to ${offer.suggested.name}` : 'Move'}
        loading={moveMutation.isPending}
        onConfirm={() => void move()}
      />
    ),
  };
}
