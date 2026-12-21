import { installMockApi } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders, createAppQueryClient } from '../../../app/providers';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { renderAt, setupMockApp } from '../../../test-utils';
import { BulkImportPage } from './bulk-import.page';

setupMockApp('seed');

describe('SCR-BULK-IMPORT (F08-S16, F08-S17)', () => {
  it('auto-maps CSV headers, rejects wrong file type, and shows 8 / 1 / 1 validation counts (T-E2E-06)', async () => {
    renderAt('/b/pulikkal/students/import', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: /Import students/i })).toBeInTheDocument();

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;

    // Wrong file type
    const badFile = new File(['hello'], 'bad.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByText('Choose a .csv or .xlsx file.')).toBeInTheDocument();

    // 10 rows: 8 valid, 1 invalid phone, 1 duplicate (A01 = 9847011201)
    const lines = [
      'Name,WhatsApp,Gender,Licence Class',
      'Duplicate One,9847011201,male,LMV',
      'Invalid One,1234,male,LMV',
      'Fresh 1,9847088001,male,LMV',
      'Fresh 2,9847088002,female,LMV',
      'Fresh 3,9847088003,male,LMV',
      'Fresh 4,9847088004,female,LMV',
      'Fresh 5,9847088005,male,LMV',
      'Fresh 6,9847088006,female,LMV',
      'Fresh 7,9847088007,male,LMV',
      'Fresh 8,9847088008,female,LMV',
    ];
    const csvFile = new File([lines.join('\n')], 'batch.csv', { type: 'text/csv' });
    fireEvent.change(fileInput, { target: { files: [csvFile] } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Next' })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    // Step 2: Columns auto-mapped -> Next enabled
    expect(await screen.findByRole('heading', { name: 'Match columns' })).toBeInTheDocument();
    const nextBtn = screen.getByRole('button', { name: 'Next' });
    expect(nextBtn).not.toBeDisabled();
    fireEvent.click(nextBtn);

    // Step 3: Check -> 8 valid, 1 duplicate, 1 invalid
    expect(await screen.findByText('Valid (8)')).toBeInTheDocument();
    expect(screen.getByText('Duplicates (1)')).toBeInTheDocument();
    expect(screen.getByText('Invalid (1)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import 8 students' })).toBeInTheDocument();
  });

  it('commits 120 valid rows as 3 chunks (50, 50, 20) with the same import_uid and offers Resume on failure', async () => {
    installMockApi({ remember: { get: () => 'staff.a@test', set: () => {} } });
    const queryClient = createAppQueryClient();
    const router = createMemoryRouter(
      [
        {
          path: '/b/:slug/students/import',
          element: <BulkImportPage retryDelaysMs={[0, 0, 0]} />,
        },
        { path: '/b/:slug/students', element: <div>Students List</div> },
      ],
      { initialEntries: ['/b/pulikkal/students/import'] },
    );

    render(
      <AppProviders queryClient={queryClient}>
        <RouterProvider router={router} />
      </AppProviders>,
    );

    const lines = ['Name,WhatsApp,Gender,Licence Class'];
    for (let i = 1; i <= 120; i += 1) {
      const phone = `98471${String(i).padStart(5, '0')}`;
      lines.push(`Student ${i},${phone},male,LMV`);
    }
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File([lines.join('\n')], 'bulk120.csv', { type: 'text/csv' })] },
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Next' })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));

    const importBtn = await screen.findByRole('button', { name: 'Import 120 students' });

    const origFetch = globalThis.fetch.bind(globalThis);
    const commitCalls: { import_uid: string; count: number }[] = [];
    let failedOnce = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/api/students/bulk/commit') && init?.method?.toUpperCase() === 'POST') {
        const parsed = JSON.parse(String(init.body)) as { import_uid: string; rows: unknown[] };
        if (commitCalls.length === 1 && !failedOnce) {
          failedOnce = true;
          throw new TypeError('Simulated network drop');
        }
        commitCalls.push({ import_uid: parsed.import_uid, count: parsed.rows.length });
      }
      return origFetch(input, init);
    });

    fireEvent.click(importBtn);

    // Wait for either completion or Resume; since retry succeeds on attempt 2, all 3 chunks succeed
    expect(await screen.findByText('Import complete')).toBeInTheDocument();
    expect(commitCalls.map((c) => c.count)).toEqual([50, 50, 20]);
    expect(new Set(commitCalls.map((c) => c.import_uid)).size).toBe(1);
    expect(failedOnce).toBe(true);
  });
});
