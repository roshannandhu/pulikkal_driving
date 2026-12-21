import { formatPhoneDisplay, type Sender } from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { QrCode, type QrCodeState } from '../../../components/ui/QrCode';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabs, type TabItem } from '../../../components/ui/Tabs';
import { useAdminSender, useLinkSender } from '../api';

export interface LinkSenderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sender: Sender | null;
  gatewayOnline: boolean;
}

/**
 * Link dialog for SCR-ADMIN-WA (docs/09 §5).
 * Two tabs: "Scan QR" and "Use a code". Never imports `qrcode` directly (CMP-QrCode loads it lazily).
 */
export function LinkSenderDialog({
  open,
  onOpenChange,
  sender,
  gatewayOnline,
}: LinkSenderDialogProps) {
  const linkMutation = useLinkSender();
  const [tab, setTab] = useState<'qr' | 'code'>('qr');
  const [phone, setPhone] = useState('91');
  const [phoneError, setPhoneError] = useState<string | undefined>(undefined);
  const [startError, setStartError] = useState<string | null>(null);
  const [pollFailures, setPollFailures] = useState(0);
  const [startedQr, setStartedQr] = useState(false);
  const [startedCode, setStartedCode] = useState(false);
  const [latestSender, setLatestSender] = useState<Sender | null>(sender);
  const closeTimerRef = useRef<number | null>(null);
  const lastPayloadRef = useRef<string | null>(null);

  const shouldPoll =
    open &&
    gatewayOnline &&
    sender !== null &&
    pollFailures < 5 &&
    (startedQr || startedCode) &&
    latestSender?.status !== 'connected';

  const senderPoll = useAdminSender(sender?.id ?? null, shouldPoll, shouldPoll ? 2000 : false);

  useEffect(() => {
    if (!open) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setTab('qr');
      setPhone('91');
      setPhoneError(undefined);
      setStartError(null);
      setPollFailures(0);
      setStartedQr(false);
      setStartedCode(false);
      setLatestSender(null);
      lastPayloadRef.current = null;
      return;
    }
    setLatestSender(sender);
    setPollFailures(0);
    setStartError(null);
    // Start QR linking immediately when opened and gateway is online (docs/09 SCR-ADMIN-WA)
    if (sender && gatewayOnline && !startedQr) {
      setStartedQr(true);
      void linkMutation
        .mutateAsync({ id: sender.id, body: { method: 'qr' } })
        .then((res) => {
          setLatestSender(res);
          lastPayloadRef.current = res.qr_payload;
        })
        .catch(() => {
          setStartError('Could not start linking. Try again.');
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sender?.id, gatewayOnline]);

  useEffect(() => {
    if (senderPoll.data) {
      setPollFailures(0);
      setLatestSender(senderPoll.data);
      if (senderPoll.data.status === 'connected' && closeTimerRef.current === null) {
        closeTimerRef.current = window.setTimeout(() => {
          onOpenChange(false);
        }, 1500);
      }
    }
  }, [senderPoll.data, onOpenChange]);

  useEffect(() => {
    if (senderPoll.isError) {
      setPollFailures((c) => c + 1);
    }
  }, [senderPoll.errorUpdatedAt, senderPoll.isError]);

  async function retryQr() {
    if (!sender || !gatewayOnline) return;
    setStartError(null);
    setPollFailures(0);
    try {
      const res = await linkMutation.mutateAsync({ id: sender.id, body: { method: 'qr' } });
      setLatestSender(res);
      setStartedQr(true);
    } catch {
      setStartError('Could not start linking. Try again.');
    }
  }

  async function requestCode() {
    if (!sender || !gatewayOnline) return;
    const digits = phone.replace(/\s+/g, '');
    if (!/^\d{10,15}$/.test(digits)) {
      setPhoneError('Enter the number with country code, digits only, for example 919847012345.');
      return;
    }
    setPhoneError(undefined);
    setStartError(null);
    setPollFailures(0);
    try {
      const res = await linkMutation.mutateAsync({
        id: sender.id,
        body: { method: 'code', phone: digits },
      });
      setLatestSender(res);
      setStartedCode(true);
    } catch {
      setStartError('Could not start linking. Try again.');
    }
  }

  const current = latestSender ?? sender;
  const qrState: QrCodeState = (() => {
    if (!current) return 'waiting';
    if (current.status === 'connected') return 'connected';
    if (current.status === 'unlinked' && (startedQr || startedCode)) return 'timed_out';
    if (current.status === 'pairing' && current.qr_payload) {
      const isRefresh =
        lastPayloadRef.current !== null && lastPayloadRef.current !== current.qr_payload;
      lastPayloadRef.current = current.qr_payload;
      return isRefresh ? 'refreshed' : 'showing';
    }
    return 'waiting';
  })();

  const codeState: QrCodeState = (() => {
    if (!current) return 'waiting';
    if (current.status === 'connected') return 'connected';
    if (current.status === 'unlinked' && startedCode) return 'timed_out';
    if (current.status === 'pairing' && current.pairing_code) return 'showing';
    return 'waiting';
  })();

  const offlineNotice = (
    <div
      role="status"
      className="rounded-sm border border-warning-border bg-warning-soft px-4 py-3 text-[14px] font-medium text-warning-text"
    >
      The WhatsApp server is offline. Linking is not possible right now.
    </div>
  );

  const tabs: TabItem[] = [
    {
      value: 'qr',
      label: 'Scan QR',
      content: !gatewayOnline ? (
        offlineNotice
      ) : (
        <div className="flex flex-col items-center gap-4 py-2">
          {pollFailures >= 5 && (
            <p role="alert" className="text-[13px] font-medium text-danger-text">
              Lost contact with the server.
            </p>
          )}
          {startError && (
            <div className="space-y-2 text-center">
              <p role="alert" className="text-[13px] font-medium text-danger-text">
                {startError}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void retryQr()}>
                Try again
              </Button>
            </div>
          )}
          {qrState === 'waiting' && !startError && (
            <div className="flex flex-col items-center gap-2">
              <Skeleton shape="custom" delayMs={0} className="h-[240px] w-[240px] rounded-md" />
              <p className="text-[13px] text-text-muted">Waiting for the WhatsApp server…</p>
            </div>
          )}
          {qrState !== 'waiting' && (
            <QrCode
              variant="qr"
              state={qrState}
              payload={current?.qr_payload}
              expiresAt={current?.link_expires_at}
              linkedPhone={current?.phone ? formatPhoneDisplay(current.phone) : null}
              onRetry={() => void retryQr()}
            />
          )}
          {qrState !== 'connected' && (
            <ol className="w-full max-w-sm space-y-1.5 rounded-sm bg-subtle p-3 text-[13px] text-text-secondary">
              <li>1. Open WhatsApp on the school phone.</li>
              <li>2. Tap the menu, then Linked devices, then Link a device.</li>
              <li>3. Scan this code.</li>
            </ol>
          )}
        </div>
      ),
    },
    {
      value: 'code',
      label: 'Use a code',
      content: !gatewayOnline ? (
        offlineNotice
      ) : (
        <div className="space-y-4 py-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Input
              label="Number with country code"
              value={phone}
              error={phoneError}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="919847012345"
              wrapperClassName="flex-1"
            />
            <Button
              variant="primary"
              loading={linkMutation.isPending}
              onClick={() => void requestCode()}
            >
              Get code
            </Button>
          </div>
          {startError && (
            <p role="alert" className="text-[13px] font-medium text-danger-text">
              {startError}
            </p>
          )}
          {startedCode && (
            <div className="flex flex-col items-center gap-3 py-2">
              <QrCode
                variant="code"
                state={codeState}
                pairingCode={current?.pairing_code}
                expiresAt={current?.link_expires_at}
                linkedPhone={current?.phone ? formatPhoneDisplay(current.phone) : null}
                onRetry={() => void requestCode()}
              />
              {codeState !== 'connected' && (
                <p className="max-w-sm text-center text-[13px] text-text-secondary">
                  On the phone: Linked devices, Link a device, Link with phone number instead, then
                  enter this code.
                </p>
              )}
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={sender ? `Link ${sender.label}` : 'Link WhatsApp number'}
      footer={
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          {current?.status === 'connected' ? 'Done' : 'Close'}
        </Button>
      }
    >
      <Tabs items={tabs} value={tab} onValueChange={(v) => setTab(v as 'qr' | 'code')} aria-label="Linking method" />
    </Dialog>
  );
}
