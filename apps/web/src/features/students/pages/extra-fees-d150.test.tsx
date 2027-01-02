import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

// D-150 on SCR-STUDENT-PROFILE (T-FEE-42, T-FEE-43). Seed: A03 Ananya Krishnan (LMV, test scheduled,
// learner's test passed on 2026-12-03, fee ₹9,500 all paid), A13 Sandra Joseph (Learning). The seed's
// LMV retest fee is ₹700 and its reissue fee ₹600 (docs/17 rule 23).

setupMockApp('seed');

afterEach(() => {
  vi.useRealTimers();
});

type FetchSpy = { mock: { calls: Parameters<typeof fetch>[] } };

function bodies(spy: FetchSpy, method: string, pathEnd: string): unknown[] {
  return spy.mock.calls
    .filter(([u, init]) => String(u).endsWith(pathEnd) && init?.method === method)
    .map(([, init]) => JSON.parse(String(init?.body)));
}

async function openProfile(id: number, name: string) {
  renderAt(`/b/pulikkal/students/${id}`, 'staff.a@test');
  expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument();
  return within(document.getElementById('main-content')!);
}

async function moreItemNames() {
  const main = within(document.getElementById('main-content')!);
  fireEvent.keyDown(main.getByRole('button', { name: 'More' }), { key: 'Enter' });
  await screen.findAllByRole('menuitem');
  return screen.getAllByRole('menuitem').map((i) => i.textContent);
}

describe('retest fee and learner reissue fee (D-150)', () => {
  it('T-FEE-42 offers the retest fee after "Test failed" and adds it as a fee change', async () => {
    const main = await openProfile(3, 'Ananya Krishnan');
    const licence = within(main.getByTestId('card-licence'));
    fireEvent.click(licence.getByRole('button', { name: 'Test failed' }));
    const retest = await licence.findByRole('button', { name: 'Add retest fee ₹700' });

    const spy = vi.spyOn(globalThis, 'fetch');
    try {
      fireEvent.click(retest);
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Retest fee for Ananya Krishnan' }),
      );
      expect(dialog.getByLabelText(/Amount/)).toHaveValue('700');
      expect(dialog.getByTestId('fee-after')).toHaveTextContent('₹10,200');
      fireEvent.click(dialog.getByRole('button', { name: 'Add fee' }));
      expect(
        await screen.findByText('Retest fee of ₹700 added. Fee to pay ₹10,200.'),
      ).toBeInTheDocument();
      expect(bodies(spy, 'PATCH', '/api/students/3')).toContainEqual({
        total_fee_paise: 1020000,
        fee_change_reason: 'Retest fee',
      });
    } finally {
      spy.mockRestore();
    }
  });

  it('T-FEE-42 gives a Learning student neither fee', async () => {
    await openProfile(13, 'Sandra Joseph');
    const items = await moreItemNames();
    expect(items).not.toContain('Add retest fee');
    expect(items).not.toContain('Add reissue fee');
  });

  it('T-FEE-43 shows an expired learner licence with the reissue fee, and asks for an amount when no price is set', async () => {
    // Seven months after the pass of 2026-12-03.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-07-05T04:30:00Z') });
    // Sign in by rendering once, take the LMV reissue price away, then open the profile afresh.
    await openProfile(3, 'Ananya Krishnan');
    const settings = await api.epSet01({ branch: 'pulikkal' });
    await api.epSet02(
      'licence_classes',
      (settings.licence_classes ?? []).map((c) =>
        c.code === 'LMV' ? { ...c, reissue_fee_paise: 0 } : c,
      ),
      { branch: 'pulikkal' },
    );
    cleanup();

    const main = await openProfile(3, 'Ananya Krishnan');
    const licence = within(main.getByTestId('card-licence'));
    expect(licence.getByText("Learner's licence expired on 03 Jun 2027.")).toBeInTheDocument();
    fireEvent.click(licence.getByRole('button', { name: 'Add reissue fee' }));

    const dialog = within(
      await screen.findByRole('dialog', { name: "Learner's reissue fee for Ananya Krishnan" }),
    );
    expect(dialog.getByLabelText(/Amount/)).toHaveValue('');
    expect(
      dialog.getByText('Set the price for LMV (Car) in Settings to fill this in.'),
    ).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Add fee' }));
    expect(await dialog.findByText('Enter the fee.')).toBeInTheDocument();
  });

  it('T-FEE-43 shows no expiry line for a pass within 6 months', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-05T04:30:00Z') });
    const main = await openProfile(3, 'Ananya Krishnan');
    await waitFor(() => expect(main.getByTestId('card-licence')).toBeInTheDocument());
    expect(main.queryByText(/Learner's licence expired on/)).not.toBeInTheDocument();
  });
});
