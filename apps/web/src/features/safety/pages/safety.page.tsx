import { formatDate, todayIST, type SafetyClass } from '@pulikkal/shared';
import { CalendarDays, MapPin, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { SAFETY_STATUS_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody } from '../../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../../components/ui/DataTable';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useIsOffline } from '../../../lib/app-status';
import { useSettings } from '../../settings/api';
import { useSafetyClasses } from '../api';
import { SafetyClassDialog } from '../components/safety-class.dialog';
import { formatTime12h, formatWeekdayDate } from '../labels';

/**
 * SCR-SAFETY (docs/09 §5, P5-T12): Upcoming and past Road Safety Classes.
 */
export function SafetyPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const isOffline = useIsOffline();
  const settingsQuery = useSettings(slug);
  const classesQuery = useSafetyClasses(slug);

  const [createOpen, setCreateOpen] = useState(false);

  const heading = settingsQuery.data?.safety_class?.default_name ?? 'Road Safety Class';
  const today = todayIST();

  const { upcoming, past } = useMemo(() => {
    const items = classesQuery.data?.items ?? [];
    const up: SafetyClass[] = [];
    const pa: SafetyClass[] = [];
    for (const c of items) {
      if (c.status === 'scheduled' && c.class_date >= today) up.push(c);
      else pa.push(c);
    }
    return { upcoming: up, past: pa };
  }, [classesQuery.data?.items, today]);

  const pastColumns: DataTableColumn<SafetyClass>[] = [
    {
      id: 'date',
      header: 'Date',
      cardRole: 'subtitle',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[13px] text-text-secondary">
          {formatDate(row.class_date)}
        </span>
      ),
    },
    {
      id: 'name',
      header: 'Name',
      cardRole: 'title',
      cell: (row) => <span className="font-semibold text-text">{row.name}</span>,
    },
    {
      id: 'place',
      header: 'Place',
      cardRole: 'meta',
      cell: (row) => <span className="text-[13px] text-text-secondary">{row.place ?? '—'}</span>,
    },
    {
      id: 'invited',
      header: 'Invited',
      align: 'right',
      cardRole: 'meta',
      cell: (row) => <span className="tabular text-[13px]">{row.counts.invited}</span>,
    },
    {
      id: 'present',
      header: 'Present',
      align: 'right',
      cardRole: 'meta',
      cell: (row) => <span className="tabular text-[13px] text-success-text">{row.counts.present}</span>,
    },
    {
      id: 'absent',
      header: 'Absent',
      align: 'right',
      cardRole: 'meta',
      cell: (row) => <span className="tabular text-[13px] text-danger-text">{row.counts.absent}</span>,
    },
    {
      id: 'status',
      header: 'Status',
      cardRole: 'badge',
      cell: (row) => {
        const desc = SAFETY_STATUS_BADGE[row.status];
        return <Badge tone={desc.tone}>{desc.label}</Badge>;
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          {heading}
        </h1>
        <Button
          variant="primary"
          icon={<Plus className="h-4 w-4" />}
          disabled={isOffline}
          onClick={() => setCreateOpen(true)}
        >
          New class
        </Button>
      </div>

      {classesQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton shape="stat" />
          <Skeleton shape="table" />
        </div>
      ) : classesQuery.isError ? (
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          message="Could not load Road Safety Classes."
          primaryAction={{ label: 'Try again', onClick: () => void classesQuery.refetch() }}
        />
      ) : upcoming.length === 0 && past.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              icon={<CalendarDays className="h-6 w-6" />}
              message="No Road Safety Class yet. Create one and the invited students are reminded on WhatsApp."
              primaryAction={{ label: 'New class', onClick: () => setCreateOpen(true) }}
            />
          </CardBody>
        </Card>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="font-display text-[20px] font-bold uppercase tracking-[0.02em] text-text">
              Upcoming
            </h2>
            {upcoming.length === 0 ? (
              <p className="text-[14px] text-text-muted">No upcoming Road Safety Class scheduled.</p>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {upcoming.map((cls) => (
                  <Card
                    key={cls.id}
                    variant="interactive"
                    onClick={() => navigate(`/b/${slug}/safety-classes/${cls.id}`)}
                  >
                    <CardBody className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-[16px] font-bold text-text">{cls.name}</h3>
                          <p className="text-[13px] text-text-secondary">
                            {formatWeekdayDate(cls.class_date)} · {formatTime12h(cls.start_time)}
                          </p>
                        </div>
                        <Badge tone={SAFETY_STATUS_BADGE[cls.status].tone}>
                          {SAFETY_STATUS_BADGE[cls.status].label}
                        </Badge>
                      </div>
                      {cls.place && (
                        <p className="inline-flex items-center gap-1.5 text-[13px] text-text-secondary">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{cls.place}</span>
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone="neutral">Invited {cls.counts.invited}</Badge>
                        <Badge tone="success">Present {cls.counts.present}</Badge>
                        <Badge tone="danger">Absent {cls.counts.absent}</Badge>
                      </div>
                    </CardBody>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {past.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-[20px] font-bold uppercase tracking-[0.02em] text-text">
                Past
              </h2>
              <DataTable
                columns={pastColumns}
                rows={past}
                getRowId={(r) => String(r.id)}
                onRowClick={(r) => navigate(`/b/${slug}/safety-classes/${r.id}`)}
                aria-label="Past Road Safety Classes"
              />
            </section>
          )}
        </>
      )}

      <SafetyClassDialog
        slug={slug}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(cls) => navigate(`/b/${slug}/safety-classes/${cls.id}`)}
      />
    </div>
  );
}
