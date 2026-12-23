import {
  GROUP_JOIN_LINES,
  NO_GROUP_FOR_DATE_LINE,
  groupJoinKind,
  type PassedGroupChoice,
} from '@pulikkal/shared';
import { Select } from '../../../components/ui/Select';
import { formatPeriodRange } from '../labels';

export interface PassedGroupFieldProps {
  /** "WhatsApp group", or "Boys group" and "Girls group" when both are shown. */
  label: string;
  /** The answer of EP-STU-20 for this gender; undefined while it loads or when it could not load. */
  choice: PassedGroupChoice | undefined;
  /** The chosen group, or null for no group. */
  value: number | null;
  /** Left out for an instructor, who sees the group and cannot change it (BR-GRP-12). */
  onChange?: (groupId: number | null) => void;
  /** Said when there is no group, in place of the office wording (the instructor's sentence). */
  noGroupText?: string;
  loadFailed?: boolean;
}

const LABEL_CLASS = 'text-[13px] font-semibold leading-[1.3] text-text';
const LINE_CLASS = 'text-[12px] leading-[1.4] text-text-secondary';

/**
 * The WhatsApp group shown before a pass is saved (docs/09 SCR-STUDENTS, BR-GRP-12, D-103): the group of
 * the student's gender and pass date, and under it what will happen there. Office staff may choose
 * another group of the same gender; while a group is suggested the field cannot be left empty.
 */
export function PassedGroupField({
  label,
  choice,
  value,
  onChange,
  noGroupText,
  loadFailed = false,
}: PassedGroupFieldProps) {
  if (!choice) {
    return (
      <div className="flex flex-col gap-1.5">
        <p className={LABEL_CLASS}>{label}</p>
        <p className={LINE_CLASS} role={loadFailed ? 'alert' : 'status'}>
          {loadFailed
            ? 'Could not load the WhatsApp groups. The student is placed in the group of this date.'
            : 'Finding the group…'}
        </p>
      </div>
    );
  }

  const chosen = choice.options.find((o) => o.id === value) ?? null;
  const line = chosen ? GROUP_JOIN_LINES[groupJoinKind(chosen)] : (noGroupText ?? NO_GROUP_FOR_DATE_LINE);

  // An instructor, or nothing to choose from: the group is shown as text.
  if (!onChange || choice.options.length === 0) {
    return (
      <div className="flex flex-col gap-1.5">
        <p className={LABEL_CLASS}>{label}</p>
        {chosen && <p className="text-[14px] font-medium text-text">{chosen.name}</p>}
        <p className={LINE_CLASS}>{line}</p>
      </div>
    );
  }

  const options = choice.options.map((o) => ({
    value: String(o.id),
    label: `${o.name} · ${formatPeriodRange(o.start_date, o.end_date)}`,
  }));
  // With no suggested group the student may stay unplaced; with one, a group must be chosen.
  if (choice.suggested_id === null) options.unshift({ value: '', label: 'No group for this date' });

  return (
    <Select
      label={label}
      required={choice.suggested_id !== null}
      value={value === null ? '' : String(value)}
      onChange={(v) => onChange(v === '' ? null : Number(v))}
      options={options}
      help={line}
    />
  );
}
