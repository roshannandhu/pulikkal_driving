import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

setupMockApp('seed');

describe('SCR-SETTINGS (F08-S18)', () => {
  it('saves only class_defaults key and locks saved licence class codes', async () => {
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();

    // Saved class code input (LMV) is disabled
    const codeInput = screen.getByLabelText('Code row 1');
    expect(codeInput).toBeDisabled();
    expect(codeInput).toHaveValue('LMV');

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const roadClassesInput = screen.getByLabelText('Road classes');
    fireEvent.change(roadClassesInput, { target: { value: '30' } });

    const saveButtons = screen.getAllByRole('button', { name: 'Save' });
    // Second card is class_defaults
    fireEvent.click(saveButtons[1]);

    await waitFor(() => {
      const putCalls = fetchSpy.mock.calls.filter(
        ([url, init]) =>
          String(url).includes('/api/settings/') && init?.method?.toUpperCase() === 'PUT',
      );
      expect(putCalls).toHaveLength(1);
      expect(String(putCalls[0][0])).toContain('/api/settings/class_defaults');
    });
  });

  it('prompts Discard changes? when navigating away with unsaved changes', async () => {
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();

    const shortName = screen.getByLabelText('Short name');
    fireEvent.change(shortName, { target: { value: 'Pulikkal Main' } });
    expect(shortName).toHaveValue('Pulikkal Main');

    // Click the Students navigation link so React Router's useBlocker intercepts it
    const studentsLinks = screen.getAllByRole('link', { name: 'Students' });
    fireEvent.click(studentsLinks[0]);
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
  });

  it('shows empty UPI QR text in seed and rejects non-image PDF upload (F14B-S04, D-073)', async () => {
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'UPI QR code' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'No QR code yet. Upload your UPI QR picture to show it when a fee is paid by UPI.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Extra class fee row 1')).toBeInTheDocument();

    const fileInput = screen.getByLabelText('Choose UPI QR image');
    const pdf = new File(['%PDF-1.4'], 'qr.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdf] } });
    expect(await screen.findByText('Use a picture (JPG, PNG, WebP).')).toBeInTheDocument();
  });

  it('shows the UPI QR picture in demo and removes it after confirmation (F14B-S04, D-073)', async () => {
    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'UPI QR code' })).toBeInTheDocument();
    expect(await screen.findByText('Scan to pay')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('Remove the UPI QR?')).toBeInTheDocument();
    expect(
      screen.getByText('It will no longer be shown when UPI is chosen.'),
    ).toBeInTheDocument();

    const dialog = screen.getByRole('alertdialog');
    const confirmBtn = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Remove',
    );
    expect(confirmBtn).toBeTruthy();
    fireEvent.click(confirmBtn!);

    expect(await screen.findByText('UPI QR removed.')).toBeInTheDocument();
    expect(
      await screen.findByText(
        'No QR code yet. Upload your UPI QR picture to show it when a fee is paid by UPI.',
      ),
    ).toBeInTheDocument();
  });
});

describe('SCR-SETTINGS: vehicles and paperwork kinds (F23-S06, D-110, D-108)', () => {
  function card(title: string) {
    const heading = screen.getByRole('heading', { name: title });
    return within(heading.closest('div.shadow-xs') as HTMLElement);
  }

  function lastPut(fetchSpy: { mock: { calls: unknown[][] } }, key: string) {
    const calls = fetchSpy.mock.calls.filter(
      ([url, init]) =>
        String(url).includes(`/api/settings/${key}`) &&
        (init as RequestInit | undefined)?.method?.toUpperCase() === 'PUT',
    );
    return calls.length === 0
      ? null
      : (JSON.parse(String((calls.at(-1)![1] as RequestInit).body)) as Record<string, unknown>[]);
  }

  it('edits the vehicles: a saved number is fixed, a typed one is cleaned, a repeat is refused', async () => {
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    const table = within(await screen.findByRole('table', { name: 'Vehicles' }));
    expect(
      screen.getByText('These are the vehicles the Vehicle In-charge can choose in the vehicle log.'),
    ).toBeInTheDocument();

    // The seed's three vehicles; a saved number cannot be changed.
    expect(table.getAllByRole('row')).toHaveLength(1 + 3);
    expect(table.getByLabelText('Number of vehicle 1')).toHaveValue('KL10AB1234');
    expect(table.getByLabelText('Number of vehicle 1')).toBeDisabled();
    expect(table.getByLabelText('Fuel of vehicle 2')).toHaveValue('diesel');
    expect(table.getByRole('switch', { name: 'Active of vehicle 3' })).toHaveAttribute('aria-checked', 'false');

    const vehicles = card('Vehicles');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // A repeated number is refused before anything is sent.
    fireEvent.click(vehicles.getByRole('button', { name: 'Add vehicle' }));
    fireEvent.change(table.getByLabelText('Number of vehicle 4'), { target: { value: 'kl 10 ab 1234' } });
    expect(table.getByLabelText('Number of vehicle 4')).toHaveValue('KL10AB1234');
    fireEvent.change(table.getByLabelText('Name of vehicle 4'), { target: { value: 'Second Swift' } });
    fireEvent.click(vehicles.getByRole('button', { name: 'Save' }));
    expect(
      await vehicles.findByText('Use 4 to 12 letters and digits. Each number once.'),
    ).toBeInTheDocument();
    expect(lastPut(fetchSpy, 'vehicles')).toBeNull();

    // A name that is too short.
    fireEvent.change(table.getByLabelText('Number of vehicle 4'), { target: { value: 'kl 10 gh 3456' } });
    fireEvent.change(table.getByLabelText('Name of vehicle 4'), { target: { value: 'X' } });
    fireEvent.click(vehicles.getByRole('button', { name: 'Save' }));
    expect(await vehicles.findByText('Enter a name (2 to 40 characters).')).toBeInTheDocument();

    fireEvent.change(table.getByLabelText('Name of vehicle 4'), { target: { value: 'Jeep' } });
    fireEvent.change(table.getByLabelText('Fuel of vehicle 4'), { target: { value: 'diesel' } });
    fireEvent.click(vehicles.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    const sent = lastPut(fetchSpy, 'vehicles');
    expect(sent).toHaveLength(4);
    expect(sent![3]).toEqual({ vehicle_no: 'KL10GH3456', label: 'Jeep', fuel: 'diesel', active: true });
    // Once saved, the new number is fixed too.
    await waitFor(() => expect(table.getByLabelText('Number of vehicle 4')).toBeDisabled());
  });

  it('shows the server’s text when a vehicle number in use cannot be saved', async () => {
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    const table = within(await screen.findByRole('table', { name: 'Vehicles' }));
    const vehicles = card('Vehicles');
    fireEvent.change(table.getByLabelText('Name of vehicle 1'), { target: { value: 'Swift Dzire' } });

    controls.set({ failNext: { on: 'save', code: 'VALIDATION' } });
    fireEvent.click(vehicles.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Some details are invalid. Check the highlighted fields and try again.'),
    ).toBeInTheDocument();
    // The row stays as typed, with nothing marked as saved.
    expect(table.getByLabelText('Name of vehicle 1')).toHaveValue('Swift Dzire');
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument();
  });

  it('edits the paperwork kinds: code fixed once saved, code and fee checked, a new kind saved', async () => {
    renderAt('/b/pulikkal/settings', 'staff.a@test');
    const table = within(await screen.findByRole('table', { name: 'Paperwork kinds and fees' }));
    const kinds = card('Paperwork kinds and fees');

    // The six seeded kinds.
    expect(table.getAllByRole('row')).toHaveLength(1 + 6);
    expect(table.getByLabelText('Code of kind 1')).toBeDisabled();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(kinds.getByRole('button', { name: 'Add kind' }));
    fireEvent.change(table.getByLabelText('Code of kind 7'), { target: { value: 'n' } });
    fireEvent.change(table.getByLabelText('Label of kind 7'), { target: { value: 'NOC' } });
    fireEvent.click(kinds.getByRole('button', { name: 'Save' }));
    expect(
      await kinds.findByText('Use 2 to 12 capital letters, digits or underscores. Each code once.'),
    ).toBeInTheDocument();
    expect(lastPut(fetchSpy, 'paperwork_kinds')).toBeNull();

    fireEvent.change(table.getByLabelText('Code of kind 7'), { target: { value: 'noc' } });
    expect(table.getByLabelText('Code of kind 7')).toHaveValue('NOC');
    fireEvent.change(table.getByLabelText('Standard fee of kind 7'), { target: { value: '700' } });
    fireEvent.click(kinds.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    const sent = lastPut(fetchSpy, 'paperwork_kinds');
    expect(sent).toHaveLength(7);
    expect(sent![6]).toEqual({ code: 'NOC', label: 'NOC', fee_paise: 70000, active: true });
  });
});

describe('retest and reissue fees in Settings (T-FEE-41, D-150)', () => {
  setupMockApp('seed');

  it('shows the two columns and saves them with the licence classes', async () => {
    renderAt('/b/pulikkal/settings', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Retest fee' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Reissue fee' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Retest fee row 1'), { target: { value: '800' } });
    fireEvent.change(screen.getByLabelText('Reissue fee row 1'), { target: { value: '650' } });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      // The third card is the licence classes (the first test above saves the second).
      fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[2]!);
      await waitFor(() => {
        const put = fetchSpy.mock.calls.find(
          ([url, init]) => String(url).includes('/api/settings/licence_classes') && init?.method === 'PUT',
        );
        expect(put).toBeDefined();
        const lmv = (JSON.parse(String(put![1]!.body)) as { code: string }[]).find((c) => c.code === 'LMV');
        expect(lmv).toMatchObject({ retest_fee_paise: 80000, reissue_fee_paise: 65000 });
      });
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
