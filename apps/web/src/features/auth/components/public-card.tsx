import type { ReactNode } from 'react';
import { OfflineBanner } from '../../../components/shell/OfflineBanner';
import { Card, CardBody } from '../../../components/ui/Card';

export const PUBLIC_LINK_CLASS =
  'inline-block text-[13px] font-semibold text-text-secondary underline underline-offset-2 hover:text-text';

/** The frame of the public password pages (D-115): one card in the middle of the page. */
export function PublicCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <OfflineBanner />
      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <Card className="w-full max-w-[380px]">
          <CardBody>
            <div className="space-y-5">
              <div className="space-y-1.5">
                <h1 className="text-[22px] font-bold leading-[1.2] tracking-[-0.02em] text-text">
                  {title}
                </h1>
                <p className="text-[14px] text-text-secondary">Pulikkal Motor Driving School</p>
              </div>
              {children}
            </div>
          </CardBody>
        </Card>
      </main>
    </div>
  );
}
