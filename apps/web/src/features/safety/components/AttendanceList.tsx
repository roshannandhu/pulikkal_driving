import { ApiError, todayIST, type Attendance, type AttendanceStatus, type SafetyClass } from '@pulikkal/shared';
import { CheckCheck, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { usePageLeaveBlocker } from '../../../lib/back-navigation';
import { useSaveSafetyAttendance } from '../api';

export interface AttendanceListProps {
  slug: string;
  safetyClass: SafetyClass;
  attendance: Attendance[];
  onRemoveInvitee: (row: Attendance) => void;
  onAddStudents: () => void;
}

/**
 * Attendance marking list (docs/09 SCR-SAFETY-DETAIL, F11-S11):
 * Present / Absent controls (>= 44 px on phone), sends only changed rows to EP-SAF-08.
 */
export function AttendanceList({
  slug,
  safetyClass,
  attendance,
  onRemoveInvitee,
  onAddStudents,
}: AttendanceListProps) {
  const isOffline = useIsOffline();
  const saveMutation = useSaveSafetyAttendance(slug);

  const [draft, setDraft] = useState<Record<number, AttendanceStatus>>({});
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    setDraft({});
  }, [safetyClass.id, attendance]);

  const isCancelled = safetyClass.status === 'cancelled';
  const beforeClassDay = safetyClass.class_date > todayIST();
  const controlsDisabled = isOffline || isCancelled || beforeClassDay || saveMutation.isPending;

  const changedMarks = useMemo(() => {
    const out: Array<{ student_id: number; status: AttendanceStatus }> = [];
    for (const row of attendance) {
      const next = draft[row.student.id];
      if (next !== undefined && next !== row.status) {
        out.push({ student_id: row.student.id, status: next });
      }
    }
    return out;
  }, [attendance, draft]);

  const isDirty = changedMarks.length > 0;
  const blocker = usePageLeaveBlocker(isDirty);

  function setStatus(studentId: number, status: AttendanceStatus) {
    setDraft((prev) => ({ ...prev, [studentId]: status }));
    if (errorText) setErrorText(null);
  }

  function markAllPresent() {
    const next: Record<number, AttendanceStatus> = {};
    for (const row of attendance) {
      next[row.student.id] = 'present';
    }
    setDraft(next);
    if (errorText) setErrorText(null);
  }

  async function handleSave() {
    if (changedMarks.length === 0) return;
    setErrorText(null);
    try {
      await saveMutation.mutateAsync({
        id: safetyClass.id,
        body: { marks: changedMarks },
      });
      setDraft({});
      toast.success('Attendance saved.');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ATTENDANCE_TOO_EARLY') {
        setErrorText('Attendance can be marked from the class day.');
      } else {
        toast.error('Could not save attendance. Try again.');
      }
    }
  }

  return (
    <>
      <Card>
        <CardHeader
          action={
            attendance.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                icon={<CheckCheck className="h-4 w-4" />}
                disabled={controlsDisabled}
                onClick={markAllPresent}
              >
                Mark all present
              </Button>
            ) : undefined
          }
        >
          <CardTitle as="h2">Attendance</CardTitle>
        </CardHeader>
        <CardBody className="space-y-4">
          {beforeClassDay && !isCancelled && (
            <p className="rounded-sm border border-border bg-subtle px-3 py-2 text-[13px] font-medium text-text-secondary">
              Attendance opens on the class day.
            </p>
          )}
          {errorText && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {errorText}
            </div>
          )}

          {attendance.length === 0 ? (
            <EmptyState
              icon={<CheckCheck className="h-6 w-6" />}
              message="Nobody is invited yet."
              primaryAction={
                isCancelled ? undefined : { label: 'Add students', onClick: onAddStudents }
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {attendance.map((row) => {
                const current = draft[row.student.id] ?? row.status;
                return (
                  <li
                    key={row.student.id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-text">{row.student.name}</p>
                      <p className="tabular text-[12px] text-text-muted">
                        {row.student.code} · {row.student.whatsapp}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div
                        role="group"
                        aria-label={`Attendance for ${row.student.name}`}
                        className="inline-flex rounded-sm border border-border bg-subtle p-0.5"
                      >
                        <button
                          type="button"
                          disabled={controlsDisabled}
                          aria-pressed={current === 'present'}
                          onClick={() => setStatus(row.student.id, 'present')}
                          className={`min-h-[44px] min-w-[76px] cursor-pointer rounded-[6px] px-3 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[36px] ${
                            current === 'present'
                              ? 'border border-success-border bg-success-soft text-success-text'
                              : 'text-text-secondary hover:bg-surface hover:text-text'
                          }`}
                        >
                          Present
                        </button>
                        <button
                          type="button"
                          disabled={controlsDisabled}
                          aria-pressed={current === 'absent'}
                          onClick={() => setStatus(row.student.id, 'absent')}
                          className={`min-h-[44px] min-w-[76px] cursor-pointer rounded-[6px] px-3 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[36px] ${
                            current === 'absent'
                              ? 'border border-red-border bg-red-soft text-danger-text'
                              : 'text-text-secondary hover:bg-surface hover:text-text'
                          }`}
                        >
                          Absent
                        </button>
                      </div>

                      {row.status === 'invited' && !isCancelled && (
                        <Button
                          variant="danger-outline"
                          size="sm"
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                          disabled={isOffline}
                          onClick={() => onRemoveInvitee(row)}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {attendance.length > 0 && (
            <div className="hidden justify-end border-t border-border pt-3 md:flex">
              <Button
                variant="primary"
                loading={saveMutation.isPending}
                disabled={controlsDisabled || !isDirty}
                onClick={() => void handleSave()}
              >
                Save attendance
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {isDirty && (
        <div className="fixed inset-x-0 bottom-[calc(var(--bottomnav-h)+env(safe-area-inset-bottom)+8px)] z-(--z-topbar) mx-auto flex max-w-[calc(100%-24px)] items-center justify-between gap-3 rounded-md bg-black px-4 py-3 text-white shadow-lg md:hidden">
          <span className="tabular text-[13px] font-semibold">
            {changedMarks.length} unsaved {changedMarks.length === 1 ? 'mark' : 'marks'}
          </span>
          <Button
            variant="primary"
            size="sm"
            loading={saveMutation.isPending}
            disabled={controlsDisabled}
            onClick={() => void handleSave()}
          >
            Save attendance
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => {
          if (!open && blocker.state === 'blocked') blocker.reset();
        }}
        title="Discard unsaved attendance marks?"
        consequence="Your changes have not been saved yet."
        confirmLabel="Discard"
        confirmVariant="danger-outline"
        onConfirm={() => {
          if (blocker.state === 'blocked') blocker.proceed();
        }}
      />
    </>
  );
}
