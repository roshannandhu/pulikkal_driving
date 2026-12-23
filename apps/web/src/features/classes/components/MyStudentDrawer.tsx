import {
  categoryHasLicence,
  formatDate,
  formatINR,
  formatPhoneDisplay,
  studentMarkVariant,
  type ClassEntry,
  type LicenceClassItem,
  type StudentLite,
} from '@pulikkal/shared';
import { CalendarCheck, MessageCircle, Phone } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { STAGE_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Drawer } from '../../../components/ui/Drawer';
import { EmptyState } from '../../../components/ui/EmptyState';
import { LPlate } from '../../../components/ui/LPlate';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Timeline, type TimelineItem } from '../../../components/ui/Timeline';
import type { IdempotencyKeys } from '../../../lib/idempotency';
import { licenceClassLabel } from '../../students/labels';
import { useClassLog } from '../api';
import { ProgressDialog } from './progress.dialog';

export interface MyStudentDrawerProps {
  slug: string;
  student: StudentLite | null;
  onOpenChange: (open: boolean) => void;
  licenceClasses?: LicenceClassItem[];
  isOffline?: boolean;
  /** Passed only while the instructor's `collect_fees` switch is on (D-093). */
  onCollect?: (student: StudentLite) => void;
  /** Passed only while `add_extra_classes` is on. */
  onAddExtraClass?: (student: StudentLite) => void;
  /** The key map of the host page, for the Progress dialog (D-084). */
  keys: IdempotencyKeys;
}

export function formatClassEntryTitle(entry: ClassEntry): string {
  if (entry.kind === 'class') return `Class ${entry.count_after} completed`;
  if (entry.kind === 'reduce') return `Reduced by ${Math.abs(entry.delta)}`;
  if (entry.kind === 'opening') return `Opening classes (${entry.delta})`;
  const sign = entry.delta > 0 ? `+${entry.delta}` : String(entry.delta);
  return `Correction ${sign}`;
}

export function toClassTimelineItems(entries: ClassEntry[]): TimelineItem[] {
  return entries.map((entry) => {
    const tone: TimelineItem['tone'] =
      entry.kind === 'class'
        ? 'success'
        : entry.kind === 'reduce' || entry.kind === 'correction'
          ? 'warning'
          : 'neutral';
    const parts = [
      formatDate(entry.class_date),
      entry.instructor ? `Instructor: ${entry.instructor.name}` : null,
      `Count after: ${entry.count_after}`,
      `Recorded by ${entry.created_by_name} on ${formatDate(entry.created_at.slice(0, 10))}`,
    ].filter(Boolean);

    return {
      id: String(entry.id),
      title: formatClassEntryTitle(entry),
      meta: parts.join(' · '),
      note: entry.note ?? undefined,
      tone,
    };
  });
}

/**
 * Student details and class history drawer for instructors (docs/09 SCR-MY-STUDENTS).
 */
export function MyStudentDrawer({
  slug,
  student,
  onOpenChange,
  licenceClasses,
  isOffline = false,
  onCollect,
  onAddExtraClass,
  keys,
}: MyStudentDrawerProps) {
  const classLogQuery = useClassLog(slug, student?.id ?? null, Boolean(student));
  const [progressOpen, setProgressOpen] = useState(false);

  return (
    <Drawer
      open={Boolean(student)}
      onOpenChange={onOpenChange}
      title={
        student ? (
          <span className="inline-flex min-w-0 items-center gap-2">
            <LPlate size={16} variant={studentMarkVariant(student.category)} />
            <span className="truncate">{student.name}</span>
          </span>
        ) : (
          'Student'
        )
      }
      description={student?.code}
    >
      {student && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:+91${student.whatsapp}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 text-[13px] font-semibold text-text hover:bg-muted md:min-h-[36px]"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              Call
            </a>
            <a
              href={`https://wa.me/91${student.whatsapp}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-whatsapp px-3 text-[13px] font-semibold text-white hover:bg-whatsapp-hover md:min-h-[36px]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              WhatsApp
            </a>
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-md border border-border bg-subtle p-4 text-[13px]">
            <div>
              <dt className="font-semibold text-text-muted">WhatsApp</dt>
              <dd className="tabular mt-0.5 text-text">{formatPhoneDisplay(student.whatsapp)}</dd>
            </div>
            <div>
              <dt className="font-semibold text-text-muted">Alt phone</dt>
              <dd className="tabular mt-0.5 text-text">
                {student.alt_phone ? formatPhoneDisplay(student.alt_phone) : '—'}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-text-muted">Gender</dt>
              <dd className="mt-0.5 capitalize text-text">{student.gender ?? '—'}</dd>
            </div>
            <div>
              <dt className="font-semibold text-text-muted">Licence class</dt>
              <dd className="mt-0.5 text-text">
                {licenceClassLabel(student.licence_class, licenceClasses)}
              </dd>
            </div>
            {categoryHasLicence(student.category) && (
              <div>
                <dt className="font-semibold text-text-muted">Stage</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-2">
                  <Badge tone={STAGE_BADGE[student.stage].tone}>
                    {STAGE_BADGE[student.stage].label}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isOffline}
                    onClick={() => setProgressOpen(true)}
                  >
                    Update
                  </Button>
                </dd>
              </div>
            )}
            {categoryHasLicence(student.category) && !student.learners_passed_on && (
              <div>
                <dt className="font-semibold text-text-muted">Learner&apos;s test date</dt>
                <dd className="tabular mt-0.5 text-text">
                  {student.learners_test_date ? formatDate(student.learners_test_date) : '—'}
                </dd>
              </div>
            )}
            {categoryHasLicence(student.category) && (
              <div>
                <dt className="font-semibold text-text-muted">Test date</dt>
                <dd className="tabular mt-0.5 text-text">
                  {student.test_date ? formatDate(student.test_date) : '—'}
                </dd>
              </div>
            )}
          </dl>

          <div className="space-y-3 rounded-md border border-border bg-surface p-4">
            <p className="tabular text-[14px] font-semibold text-text">
              Balance {formatINR(student.balance_paise)}
            </p>
            {(onCollect || onAddExtraClass) && (
              <div className="flex flex-wrap gap-2">
                {onCollect && student.balance_paise > 0 && (
                  <Button
                    variant="primary"
                    size="md"
                    disabled={isOffline}
                    onClick={() => onCollect(student)}
                  >
                    Collect
                  </Button>
                )}
                {onAddExtraClass && (
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={isOffline}
                    onClick={() => onAddExtraClass(student)}
                  >
                    Add extra class
                  </Button>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-[14px] font-bold text-text">Class history</h3>
            {classLogQuery.isLoading ? (
              <Skeleton shape="text" />
            ) : classLogQuery.isError ? (
              <EmptyState
                icon={<CalendarCheck className="h-6 w-6" />}
                message="Could not load class history."
                primaryAction={{
                  label: 'Try again',
                  onClick: () => void classLogQuery.refetch(),
                }}
              />
            ) : classLogQuery.data && classLogQuery.data.items.length > 0 ? (
              <Timeline items={toClassTimelineItems(classLogQuery.data.items)} />
            ) : (
              <p className="text-[13px] text-text-muted">No classes marked yet.</p>
            )}
          </div>
          <ProgressDialog
            slug={slug}
            student={student}
            open={progressOpen}
            onOpenChange={setProgressOpen}
            keys={keys}
            onSaved={(past) => {
              if (past) onOpenChange(false);
            }}
          />
        </div>
      )}
    </Drawer>
  );
}
