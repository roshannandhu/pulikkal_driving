import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// T-PDF-08 (D-138): after each save that made a payment, the app's own receipt PDF is uploaded with EP-PAY-16.
const apiMock = vi.hoisted(() => ({
  epPay02: vi.fn(),
  epPay04: vi.fn(),
  epPay14: vi.fn(),
  epPay16: vi.fn(),
  epStu02: vi.fn(),
}));
vi.mock('../../lib/api', () => ({ api: apiMock }));
const makeReceiptPdf = vi.hoisted(() => vi.fn());
vi.mock('./receipt-pdf', () => ({ makeReceiptPdf }));

import { useCreateStudent } from '../students/api';
import { useApproveCollection, useRecordPayment } from './api';
import { sendReceiptForWhatsApp } from './receipt-upload';

const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.epPay04.mockResolvedValue({ payment: { receipt_no: 'PLK-R-000123' } });
  apiMock.epPay16.mockResolvedValue(undefined);
  makeReceiptPdf.mockResolvedValue({ blob, file: new File([blob], 'Receipt-PLK-R-000123.pdf') });
});

describe('sendReceiptForWhatsApp (D-138)', () => {
  it('reads the receipt, makes the PDF with the licence class names and uploads it', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['b', 'pulikkal', 'settings'], { licence_classes: [{ code: 'LMV', label: 'Car' }] });
    await sendReceiptForWhatsApp(qc, 'pulikkal', 41, 'queued');
    expect(apiMock.epPay04).toHaveBeenCalledWith(41);
    expect(makeReceiptPdf).toHaveBeenCalledWith({ payment: { receipt_no: 'PLK-R-000123' } }, [{ code: 'LMV', label: 'Car' }]);
    expect(apiMock.epPay16).toHaveBeenCalledWith(41, blob, 'Receipt-PLK-R-000123.pdf');
  });

  it('uploads nothing when no message goes, and keeps quiet when something fails', async () => {
    const qc = new QueryClient();
    for (const m of ['no_sender', 'blocked', 'invalid_number'] as const) await sendReceiptForWhatsApp(qc, 'pulikkal', 41, m);
    await sendReceiptForWhatsApp(qc, 'pulikkal', null, 'queued');
    expect(apiMock.epPay04).not.toHaveBeenCalled();

    makeReceiptPdf.mockRejectedValueOnce(new Error('no canvas'));
    await expect(sendReceiptForWhatsApp(qc, 'pulikkal', 41, 'off')).resolves.toBeUndefined();
    expect(apiMock.epPay16).not.toHaveBeenCalled();
  });
});

describe('the three saves upload the receipt of their new payment (T-PDF-08)', () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  );
  const uploadedFor = async (id: number) => {
    await vi.waitFor(() => expect(apiMock.epPay16).toHaveBeenCalledWith(id, blob, 'Receipt-PLK-R-000123.pdf'));
  };

  it('Save payment (EP-PAY-02)', async () => {
    apiMock.epPay02.mockResolvedValue({ payment: { id: 7 }, money: {}, message: 'queued' });
    const { result } = renderHook(() => useRecordPayment('pulikkal'), { wrapper });
    await act(() =>
      result.current.mutateAsync({ studentId: 2, body: { amount_paise: 100, method: 'cash' } as never, idempotencyKey: 'k1' }),
    );
    await uploadedFor(7);
  });

  it('Approve an instructor collection (EP-PAY-14)', async () => {
    apiMock.epPay14.mockResolvedValue({ payment: { id: 8 }, message: 'queued' });
    const { result } = renderHook(() => useApproveCollection('pulikkal'), { wrapper });
    await act(() => result.current.mutateAsync({ id: 3, idempotencyKey: 'k2' }));
    await uploadedFor(8);
  });

  it('Add student with a first payment (EP-STU-02), and none without one', async () => {
    apiMock.epStu02.mockResolvedValueOnce({ student: {}, payment: { id: 9 }, message: 'queued' });
    const { result } = renderHook(() => useCreateStudent('pulikkal'), { wrapper });
    await act(() => result.current.mutateAsync({ body: {} as never, idempotencyKey: 'k3' }));
    await uploadedFor(9);

    apiMock.epPay16.mockClear();
    apiMock.epStu02.mockResolvedValueOnce({ student: {}, payment: null, message: 'queued' });
    await act(() => result.current.mutateAsync({ body: {} as never, idempotencyKey: 'k4' }));
    await new Promise((r) => setTimeout(r, 20));
    expect(apiMock.epPay16).not.toHaveBeenCalled();
  });
});
