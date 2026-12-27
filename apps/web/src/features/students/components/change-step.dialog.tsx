import type { StudentStage } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Select } from '../../../components/ui/Select';
import { useIsOffline } from '../../../lib/app-status';
import { STAGE_LABELS, STAGE_ORDER } from '../labels';

export interface ChangeStepDialogProps {
  stage: StudentStage;
  open: boolean;
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with a stage other than the present one. */
  onSave: (stage: StudentStage) => void;
}

/**
 * "Change step by hand" (D-116, More on the staff profile): the pick-any-stage select that stood on
 * the Overview tab, so that nothing the next-step button does not offer is lost.
 */
export function ChangeStepDialog({
  stage,
  open,
  saving,
  onOpenChange,
  onSave,
}: ChangeStepDialogProps) {
  const isOffline = useIsOffline();
  const [value, setValue] = useState<StudentStage>(stage);
  useEffect(() => {
    if (open) setValue(stage);
  }, [open, stage]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Change step by hand"
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={saving}
            disabled={isOffline || value === stage}
            onClick={() => onSave(value)}
          >
            Save step
          </Button>
        </>
      }
    >
      <Select
        label="Stage"
        value={value}
        onChange={(v) => setValue(v as StudentStage)}
        options={STAGE_ORDER.map((s) => ({ value: s, label: STAGE_LABELS[s] }))}
      />
    </Dialog>
  );
}
