import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// The PDF code is loaded when a button is pressed; here it is replaced (it needs a real canvas).
const { makeReceiptPdf } = vi.hoisted(() => ({ makeReceiptPdf: vi.fn() }));
vi.mock('../receipt-pdf', () => ({ makeReceiptPdf }));

const RECEIPT_NO = 'PLK-R-000001';
const FILE_NAME = `Receipt-${RECEIPT_NO}.pdf`;

function fakePdf() {
  const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
  return { file: new File([blob], FILE_NAME, { type: 'application/pdf' }), blob };
}

const restores: (() => void)[] = [];

/** Sets a property of `navigator` for the length of one test. */
function setNavigator(name: 'share' | 'canShare', value: unknown): void {
  const original = Object.getOwnPropertyDescriptor(navigator, name);
  Object.defineProperty(navigator, name, { value, configurable: true });
  restores.push(() => {
    if (original) Object.defineProperty(navigator, name, original);
    else delete (navigator as unknown as Record<string, unknown>)[name];
  });
}

/** Makes `useIsPhone` answer yes for the length of one test. */
function setPhoneWidth(): void {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  restores.push(() => {
    window.matchMedia = original;
  });
}

afterEach(() => {
  restores.splice(0).forEach((restore) => restore());
  makeReceiptPdf.mockReset();
  vi.restoreAllMocks();
});

async function openReceipt() {
  renderAt('/b/pulikkal/payments/1/receipt', 'staff.a@test');
  expect(await screen.findByText(RECEIPT_NO)).toBeInTheDocument();
}

describe('SCR-RECEIPT (F09-S13)', () => {
  setupMockApp('seed');

  it('renders receipt number, amount, and WhatsApp share link when navigator.share is unavailable', async () => {
    const origShare = navigator.share;
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    try {
      renderAt('/b/pulikkal/payments/1/receipt', 'staff.a@test');
      expect(await screen.findByText('PLK-R-000001')).toBeInTheDocument();
      expect(screen.getByText('RECEIPT')).toBeInTheDocument();
      const shareLink = screen.getByRole('link', { name: /Share/i });
      expect(shareLink.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/91/);
    } finally {
      Object.defineProperty(navigator, 'share', { value: origShare, configurable: true });
    }
  });

  it('shows CANCELLED stamp and reason for a cancelled payment', async () => {
    const res = await globalThis.fetch('/api/payments/1/void', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock.staff.a@test',
        'X-Branch': 'pulikkal',
      },
      body: JSON.stringify({ reason: 'Wrong student selected' }),
    });
    expect(res.status).toBe(200);

    renderAt('/b/pulikkal/payments/1/receipt', 'staff.a@test');
    expect(await screen.findByText('CANCELLED')).toBeInTheDocument();
    expect(screen.getByText(/Wrong student selected/i)).toBeInTheDocument();
  });

  it('shows Page not found for an unknown receipt ID', async () => {
    controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/payments/99999/receipt', 'staff.a@test');
    expect(await screen.findByText(/Page not found/i)).toBeInTheDocument();
  });

  describe('PDF', () => {
    it('has Back, Download PDF, Share and Print on the desktop layout', async () => {
      setNavigator('share', vi.fn());
      await openReceipt();
      for (const name of ['Back', 'Download PDF', 'Share', 'Print']) {
        expect(screen.getByRole('button', { name })).toBeInTheDocument();
      }
    });

    it('has the same actions as icon buttons on the phone layout', async () => {
      setPhoneWidth();
      setNavigator('share', vi.fn());
      await openReceipt();
      for (const name of ['Back', 'Download PDF', 'Share', 'Print']) {
        const button = screen.getByRole('button', { name });
        expect(button).toHaveAttribute('title', name);
        expect(button).toHaveClass('h-12', 'w-12'); // 48 px: above the 44 px minimum
      }
    });

    it('Download PDF makes the file, saves it through a link and says so', async () => {
      makeReceiptPdf.mockResolvedValue(fakePdf());
      const saved: { download: string; href: string }[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        saved.push({ download: this.download, href: this.href });
      });

      await openReceipt();
      fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));

      expect(await screen.findByText(`Saved ${FILE_NAME}.`)).toBeInTheDocument();
      expect(makeReceiptPdf).toHaveBeenCalledTimes(1);
      expect(makeReceiptPdf.mock.calls[0]![0].payment.receipt_no).toBe(RECEIPT_NO);
      expect(saved).toHaveLength(1);
      expect(saved[0]!.download).toBe(FILE_NAME);
      expect(saved[0]!.href).toMatch(/^blob:/);
    });

    it('passes the licence class names to the PDF', async () => {
      makeReceiptPdf.mockResolvedValue(fakePdf());
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      await openReceipt();
      await screen.findByText('LMV (Car)'); // the settings have arrived
      fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));

      await screen.findByText(`Saved ${FILE_NAME}.`);
      expect(makeReceiptPdf.mock.calls[0]![1]).toEqual(
        expect.arrayContaining([expect.objectContaining({ code: 'LMV', label: 'LMV (Car)' })]),
      );
    });

    it.each([
      ['desktop', false],
      ['phone', true],
    ])(
      'on the %s layout the pressed button keeps focus and says it is busy, the other is disabled',
      async (_layout, phone) => {
        if (phone) setPhoneWidth();
        setNavigator('share', vi.fn());
        let finish: (value: ReturnType<typeof fakePdf>) => void = () => {};
        makeReceiptPdf.mockReturnValue(new Promise((resolve) => (finish = resolve)));
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

        await openReceipt();
        const download = screen.getByRole('button', { name: 'Download PDF' });
        download.focus();
        fireEvent.click(download);

        await waitFor(() => expect(download).toHaveAttribute('aria-busy', 'true'));
        expect(download).toBeEnabled(); // not disabled: the focus stays on it
        expect(download).toHaveFocus();
        expect(screen.getByRole('button', { name: 'Share' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Print' })).toBeEnabled();
        expect(screen.getByText('Making the PDF…')).toBeInTheDocument();
        fireEvent.click(download); // a second tap while busy does nothing
        expect(makeReceiptPdf).toHaveBeenCalledTimes(1);

        finish(fakePdf());
        expect(await screen.findByText(`Saved ${FILE_NAME}.`)).toBeInTheDocument();
        expect(download).not.toHaveAttribute('aria-busy');
        expect(screen.getByRole('button', { name: 'Share' })).toBeEnabled();
        expect(screen.queryByText('Making the PDF…')).toBeNull();
      },
    );

    it('Share passes the PDF as a file when the browser can share files', async () => {
      const share = vi.fn().mockResolvedValue(undefined);
      setNavigator('share', share);
      setNavigator('canShare', vi.fn().mockReturnValue(true));
      const pdf = fakePdf();
      makeReceiptPdf.mockResolvedValue(pdf);

      await openReceipt();
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));

      await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
      expect(share).toHaveBeenCalledWith({
        files: [pdf.file],
        title: `Receipt ${RECEIPT_NO}`,
        text: expect.stringContaining(`Receipt ${RECEIPT_NO} · `),
      });
    });

    it('Share sends the text alone when the browser cannot share files', async () => {
      const share = vi.fn().mockResolvedValue(undefined);
      setNavigator('share', share);
      setNavigator('canShare', vi.fn().mockReturnValue(false));

      await openReceipt();
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));

      await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
      expect(share).toHaveBeenCalledWith({ text: expect.stringContaining(RECEIPT_NO) });
      expect(makeReceiptPdf).not.toHaveBeenCalled();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('shows no error when the person closes the share sheet', async () => {
      const share = vi.fn().mockRejectedValue(new DOMException('Share canceled', 'AbortError'));
      setNavigator('share', share);
      setNavigator('canShare', vi.fn().mockReturnValue(true));
      makeReceiptPdf.mockResolvedValue(fakePdf());

      await openReceipt();
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));

      await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Share' })).toBeEnabled());
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('shows an error toast when the PDF cannot be made', async () => {
      const share = vi.fn();
      setNavigator('share', share);
      setNavigator('canShare', vi.fn().mockReturnValue(true));
      makeReceiptPdf.mockRejectedValue(new Error('no canvas'));
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      await openReceipt();
      fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
      expect(await screen.findByText('Could not make the PDF. Try again.')).toBeInTheDocument();
      expect(click).not.toHaveBeenCalled();
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Download PDF' })).toBeEnabled(),
      );

      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
      await waitFor(() => expect(makeReceiptPdf).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
      expect(share).not.toHaveBeenCalled();
    });

    it('shows "Could not share the receipt" when the share fails for another reason', async () => {
      const share = vi.fn().mockRejectedValue(new Error('boom'));
      setNavigator('share', share);
      setNavigator('canShare', vi.fn().mockReturnValue(true));
      makeReceiptPdf.mockResolvedValue(fakePdf());

      await openReceipt();
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));

      expect(
        await screen.findByText('Could not share the receipt. Try again.'),
      ).toBeInTheDocument();
      expect(share).toHaveBeenCalledTimes(1);
    });

    it('keeps the PDF, so the next tap on Share hands it over at once, inside the tap', async () => {
      const share = vi.fn().mockResolvedValue(undefined);
      setNavigator('share', share);
      setNavigator('canShare', vi.fn().mockReturnValue(true));
      const pdf = fakePdf();
      makeReceiptPdf.mockResolvedValue(pdf);

      await openReceipt();
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
      await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Share' })).toBeEnabled());

      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
      // No waiting: `share` was called during the click itself.
      expect(share).toHaveBeenCalledTimes(2);
      expect(share.mock.calls[1]![0].files).toEqual([pdf.file]);
      expect(makeReceiptPdf).toHaveBeenCalledTimes(1);
    });

    it('does not keep the PDF of a receipt that has since been cancelled', async () => {
      makeReceiptPdf.mockResolvedValue(fakePdf());
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const view = renderAt('/b/pulikkal/payments/1/receipt', 'staff.a@test');
      expect(await screen.findByText(RECEIPT_NO)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
      await screen.findByText(`Saved ${FILE_NAME}.`);

      await globalThis.fetch('/api/payments/1/void', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer mock.staff.a@test',
          'X-Branch': 'pulikkal',
        },
        body: JSON.stringify({ reason: 'Wrong student selected' }),
      });
      await view.queryClient.invalidateQueries();
      expect(await screen.findByText('CANCELLED')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
      await waitFor(() => expect(makeReceiptPdf).toHaveBeenCalledTimes(2));
      expect(makeReceiptPdf.mock.calls[1]![0].payment.voided_at).not.toBeNull();
    });

    it('tries the text share when the browser refuses the file (NotAllowedError)', async () => {
      const share = vi
        .fn()
        .mockRejectedValueOnce(new DOMException('Not allowed', 'NotAllowedError'))
        .mockResolvedValue(undefined);
      setNavigator('share', share);
      setNavigator('canShare', vi.fn().mockReturnValue(true));
      makeReceiptPdf.mockResolvedValue(fakePdf());

      await openReceipt();
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));

      await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
      expect(share.mock.calls[0]![0].files).toHaveLength(1);
      expect(share.mock.calls[1]![0]).toEqual({ text: expect.stringContaining(RECEIPT_NO) });
      await waitFor(() => expect(screen.getByRole('button', { name: 'Share' })).toBeEnabled());
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('opens the share sheet once when Share is tapped twice (text only)', async () => {
      let close: () => void = () => {};
      const share = vi.fn().mockReturnValue(new Promise<void>((resolve) => (close = resolve)));
      setNavigator('share', share);
      setNavigator('canShare', vi.fn().mockReturnValue(false));

      await openReceipt();
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
      expect(share).toHaveBeenCalledTimes(1);

      close(); // the sheet is closed: Share works again
      await new Promise((resolve) => setTimeout(resolve, 20));
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
      expect(share).toHaveBeenCalledTimes(2);
    });
  });

  it('shows the IST date of a cancellation made late in the UTC day (28 Dec 20:00Z is 29 Dec)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-28T20:00:00Z'));
      const res = await globalThis.fetch('/api/payments/1/void', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer mock.staff.a@test',
          'X-Branch': 'pulikkal',
        },
        body: JSON.stringify({ reason: 'Wrong student selected' }),
      });
      expect(res.status).toBe(200);

      renderAt('/b/pulikkal/payments/1/receipt', 'staff.a@test');
      expect(await screen.findByText(/Cancelled on 29 Dec 2026 by/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
