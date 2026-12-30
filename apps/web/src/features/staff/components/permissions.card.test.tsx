import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// docs/09 SCR-STAFF-DETAIL, BR-STU-18, D-093: five switches for an instructor, changed by the owner only.

describe('What an instructor may do (F20, D-093)', () => {
  setupMockApp('seed');

  it('the owner changes a switch and the answer is saved with EP-STF-04', async () => {
    renderAt('/b/pulikkal/staff/1', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'What Arun may do' })).toBeInTheDocument();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    fireEvent.click(await screen.findByRole('switch', { name: 'Take fees' }));
    await waitFor(() => {
      const call = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/staff/1') && init?.method === 'PATCH',
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call![1]?.body))).toEqual({ permissions: { collect_fees: false } });
    });
    expect(await screen.findByText('Taking fees is now off for Arun.')).toBeInTheDocument();
  });

  it('a type switch sends the whole list of types that stay on', async () => {
    renderAt('/b/pulikkal/staff/1', 'owner@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(await screen.findByRole('switch', { name: 'Licence Only' }));
    await waitFor(() => {
      const call = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/staff/1') && init?.method === 'PATCH',
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call![1]?.body))).toEqual({
        permissions: { add_students: ['learning_licence', 'learning'] },
      });
    });
    expect(
      await screen.findByText('Adding Licence Only students is now off for Arun.'),
    ).toBeInTheDocument();
  });

  it('Branch Staff read the switches as On and Off and are told who changes them', async () => {
    renderAt('/b/pulikkal/staff/1', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'What Arun may do' })).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.getByText('Only the owner changes these.')).toBeInTheDocument();
    expect(screen.getAllByText('On').length).toBeGreaterThanOrEqual(5);
  });

  it('Suresh, whose switches the owner turned off, shows every switch off (D-136: a new instructor starts with them on)', async () => {
    renderAt('/b/pulikkal/staff/2', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'What Suresh may do' })).toBeInTheDocument();
    for (const name of [
      'Take fees',
      'Add extra classes',
      'Learning + Licence',
      'Learning',
      'Licence Only',
    ]) {
      expect(screen.getByRole('switch', { name })).not.toBeChecked();
    }
  });
});
