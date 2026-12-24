import { FileBarChart2 } from 'lucide-react';
import { useParams } from 'react-router';
import { Stagger } from '../../../components/motion/Stagger';
import { Card } from '../../../components/ui/Card';
import { REPORT_META } from '../labels';

/**
 * SCR-REPORTS grid (/b/:slug/reports, docs/09 §5).
 * Fifteen cards: 3 per row on desktop, 1 column on phone, M-list-stagger entrance.
 */
export function ReportsPage() {
  const { slug = '' } = useParams<{ slug: string }>();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          Reports
        </h1>
        <p className="mt-0.5 text-[14px] text-text-secondary">
          Choose a report to view totals, export CSV, or print.
        </p>
      </div>

      <Stagger className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {REPORT_META.map((item) => (
          <Card
            key={item.kind}
            variant="interactive"
            to={`/b/${slug}/reports/${item.kind}`}
            className="flex h-full flex-col gap-2 p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-[16px] font-bold leading-[1.3] text-text">{item.title}</h2>
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-muted text-text">
                <FileBarChart2 className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="text-[13px] leading-[1.45] text-text-secondary">{item.line}</p>
          </Card>
        ))}
      </Stagger>
    </div>
  );
}
