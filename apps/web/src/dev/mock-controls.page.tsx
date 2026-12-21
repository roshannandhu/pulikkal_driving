import { controls, type MockDataSet, type MockSpeed } from '@pulikkal/mock-api';
import { ERRORS, type ErrorCode } from '@pulikkal/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { OfflineBanner } from '../components/shell/OfflineBanner';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { Select } from '../components/ui/Select';
import { Switch } from '../components/ui/Switch';
import { toast } from '../components/ui/Toast';
import { useMe } from '../features/auth/api';
import { ROLE_LABELS } from '../features/auth/labels';
import { api } from '../lib/api';
import { appStatus, useIsOffline } from '../lib/app-status';

const ERROR_CODE_OPTIONS = Object.keys(ERRORS).map((code) => ({
  value: code,
  label: code,
}));

/**
 * Developer mock controls page (/dev/mock, docs/17 §§2.4 & 3).
 * Registered only in dev and mock mode. This is the only page importing @pulikkal/mock-api.
 */
export function MockControlsPage() {
  const queryClient = useQueryClient();
  const isOffline = useIsOffline();
  const meQuery = useMe();
  const [ctrl, setCtrl] = useState(() => controls.get());
  const [failOn, setFailOn] = useState<'save' | 'load'>(ctrl.failNext?.on ?? 'save');
  const [failCode, setFailCode] = useState<ErrorCode>(ctrl.failNext?.code ?? 'INTERNAL');
  const [softCodes, setSoftCodes] = useState<string>(ctrl.failNext?.soft?.join(', ') ?? '');
  const [lastCheckResult, setLastCheckResult] = useState<string | null>(null);

  function sync(next: ReturnType<typeof controls.set>) {
    setCtrl(next);
  }

  function handleDataChange(data: string) {
    const next = controls.set({ data: data as MockDataSet });
    sync(next);
    queryClient.clear();
    toast.success(`Data set switched to "${data}".`);
  }

  function handleSpeedChange(speed: string) {
    const next = controls.set({ speed: speed as MockSpeed });
    sync(next);
    toast.info(`Speed set to "${speed}".`);
  }

  function handleOfflineToggle(offline: boolean) {
    const next = controls.set({ offline });
    sync(next);
    if (offline) {
      appStatus.markOffline();
      setLastCheckResult('Offline enabled — requests will fail like no internet.');
    } else {
      // Trigger a real health check through observedFetch so Online recovery runs cleanly.
      void api
        .epAuth06()
        .then((res) => {
          setLastCheckResult(`Back online · ${res.time}`);
        })
        .catch(() => {
          setLastCheckResult('Health check failed.');
        });
    }
  }

  function handleArmFailNext() {
    const parsedSoft =
      failCode === 'CONFIRM_REQUIRED'
        ? softCodes
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
    const next = controls.set({
      failNext: {
        on: failOn,
        code: failCode,
        soft: parsedSoft && parsedSoft.length > 0 ? parsedSoft : undefined,
      },
    });
    sync(next);
    toast.info(`Armed next ${failOn} request to fail with ${failCode}.`);
  }

  function handleClearFailNext() {
    sync(controls.set({ failNext: null }));
    toast.info('Cleared fail next.');
  }

  function handleReset() {
    sync(controls.reset());
    appStatus.resetServiceLimit();
    queryClient.clear();
    setLastCheckResult('Data reset to initial sample set.');
    toast.success('Sample data reset.');
  }

  async function handleTestLoad() {
    setLastCheckResult(null);
    try {
      const res = await api.epAuth06();
      setLastCheckResult(`Load succeeded · ${res.time}`);
    } catch (err) {
      setLastCheckResult(
        `Load failed: ${err instanceof Error ? err.message : 'Request failed'}`,
      );
    }
  }

  const user = meQuery.data?.user;

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <OfflineBanner />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-[26px] font-bold uppercase tracking-[0.02em] text-text">
                Mock controls
              </h1>
              <Badge tone="warning">Dev only</Badge>
            </div>
            <p className="mt-1 text-[14px] text-text-secondary">
              Changes how the in-browser mock API answers the next request. Not included in
              production builds.
            </p>
          </div>
          <Button asChild variant="secondary">
            <Link to="/">Back to app</Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle as="h2">Data &amp; speed</CardTitle>
            </CardHeader>
            <CardBody>
            <div className="space-y-5">
              <div className="space-y-1.5">
                <p className="text-[13px] font-semibold text-text">Data set</p>
                <SegmentedControl
                  value={ctrl.data}
                  onChange={handleDataChange}
                  options={[
                    { value: 'demo', label: 'Demo' },
                    { value: 'seed', label: 'Seed' },
                    { value: 'empty', label: 'Empty' },
                  ]}
                  aria-label="Mock data set"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-[13px] font-semibold text-text">Speed</p>
                <SegmentedControl
                  value={ctrl.speed}
                  onChange={handleSpeedChange}
                  options={[
                    { value: 'normal', label: 'Normal' },
                    { value: 'slow', label: 'Slow (2 s)' },
                    { value: 'instant', label: 'Instant' },
                  ]}
                  aria-label="Mock response speed"
                />
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
                <Switch
                  checked={ctrl.offline}
                  onCheckedChange={handleOfflineToggle}
                  label="Offline"
                  description="Every request fails like no internet"
                />
              </div>

              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                <Button variant="secondary" onClick={handleReset}>
                  Reset data
                </Button>
                <Button variant="primary" disabled={isOffline} onClick={() => void handleTestLoad()}>
                  Test load request
                </Button>
              </div>
              {lastCheckResult && (
                <p className="text-[12px] text-text-muted" role="status">
                  {lastCheckResult}
                </p>
              )}
            </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle as="h2">Fail next</CardTitle>
            </CardHeader>
            <CardBody>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-[13px] font-semibold text-text">Fail on</p>
                <SegmentedControl
                  value={failOn}
                  onChange={(v) => setFailOn(v as 'save' | 'load')}
                  options={[
                    { value: 'save', label: 'Next save' },
                    { value: 'load', label: 'Next load' },
                  ]}
                  aria-label="Fail next request type"
                />
              </div>

              <Select
                label="Error code"
                value={failCode}
                onChange={(value) => setFailCode(value as ErrorCode)}
                options={ERROR_CODE_OPTIONS}
              />

              {failCode === 'CONFIRM_REQUIRED' && (
                <Input
                  label="Soft-rule codes (comma-separated)"
                  placeholder="DUPLICATE_PHONE"
                  value={softCodes}
                  onChange={(e) => setSoftCodes(e.target.value)}
                  help="Note: an armed CONFIRM_REQUIRED soft rule stays armed until the confirmed repeat succeeds or you click Clear/Reset."
                />
              )}

              <div className="flex flex-wrap gap-2">
                <Button variant="dark" disabled={isOffline} onClick={handleArmFailNext}>
                  Arm fail next
                </Button>
                <Button variant="secondary" onClick={handleClearFailNext}>
                  Clear
                </Button>
              </div>

              <div className="rounded-sm border border-border bg-subtle px-3 py-2 text-[12px] text-text-secondary">
                <strong>Armed:</strong>{' '}
                {ctrl.failNext
                  ? `${ctrl.failNext.on} → ${ctrl.failNext.code}${
                      ctrl.failNext.soft?.length ? ` [${ctrl.failNext.soft.join(', ')}]` : ''
                    }`
                  : 'none'}
              </div>
            </div>
            </CardBody>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle as="h2">Signed-in user</CardTitle>
            </CardHeader>
            <CardBody>
            {user ? (
              <div className="space-y-1 text-[14px]">
                <p className="font-semibold text-text">{user.name}</p>
                <p className="text-text-secondary">{user.email}</p>
                <p className="text-[13px] text-text-muted">
                  {ROLE_LABELS[user.role]}
                  {user.branch_slug ? ` · ${user.branch_slug}` : ' · All branches'}
                </p>
              </div>
            ) : (
              <p className="text-[14px] text-text-muted">Not signed in.</p>
            )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle as="h2">Quick links</CardTitle>
            </CardHeader>
            <CardBody>
            <ul className="space-y-2 text-[14px]">
              <li>
                <Link to="/dev/components" className="font-semibold text-red underline">
                  Component gallery (/dev/components)
                </Link>
              </li>
              <li>
                <Link to="/dev/motion" className="font-semibold text-red underline">
                  Motion gallery (/dev/motion)
                </Link>
              </li>
              <li>
                <Link to="/b/pulikkal/login" className="font-semibold text-red underline">
                  Branch login (/b/pulikkal/login)
                </Link>
              </li>
              <li>
                <Link to="/admin/login" className="font-semibold text-red underline">
                  Owner login (/admin/login)
                </Link>
              </li>
              <li>
                <Link
                  to="/desktop-login?port=12345&state=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG&slug=pulikkal"
                  className="font-semibold text-red underline"
                >
                  Desktop hand-off login (/desktop-login)
                </Link>
              </li>
            </ul>
            </CardBody>
          </Card>
        </div>
      </main>
    </div>
  );
}
