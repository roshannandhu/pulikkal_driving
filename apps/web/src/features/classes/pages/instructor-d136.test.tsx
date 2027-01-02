import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

// D-136 on SCR-MY-STUDENTS: an instructor reaches every current student of the branch, Licence Only included, and
// never a past one (BR-STU-13). Seed: A05 Karthik Pillai is Licence Only, A07 Vishnu Raj had Suresh recorded.
describe('Students for an instructor (D-136)', () => {
  setupMockApp('seed');

  it('lists A07 with its class buttons and A05 (Licence Only) with no ring and no class buttons; no past student', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    expect(await screen.findByRole('heading', { name: 'Students', level: 1 })).toBeInTheDocument();

    const a07 = within(await screen.findByTestId('my-student-7'));
    expect(a07.getByText('Vishnu Raj')).toBeInTheDocument();
    expect(a07.getByRole('button', { name: '+1 road for Vishnu Raj' })).toBeInTheDocument();
    expect(a07.getByRole('progressbar')).toBeInTheDocument();

    const a05 = within(screen.getByTestId('my-student-5'));
    expect(a05.getByText('Karthik Pillai')).toBeInTheDocument();
    expect(a05.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(
      a05.queryByRole('button', { name: /^(\+1 road|\+1 ground|−1 class)/ }),
    ).not.toBeInTheDocument();
    expect(a05.queryByText(/h done/)).not.toBeInTheDocument();

    // A14 has finished (past): never in the list.
    expect(screen.queryByTestId('my-student-14')).not.toBeInTheDocument();
  }, 30_000);

  it('reads every page of the list, 200 at a time, not only the first (D-139)', async () => {
    // The list answered in two pages: A07 comes only on the second.
    const original = api.epStu01.bind(api);
    const spy = vi.spyOn(api, 'epStu01').mockImplementation(async (query) => {
      const res = await original({ limit: '200' });
      const page = (keep: (id: number) => boolean, next: string | null) =>
        ({ ...res, items: (res.items as Array<{ id: number }>).filter((s) => keep(s.id)), next_cursor: next }) as typeof res;
      return query?.cursor === 'p2' ? page((id) => id === 7, null) : page((id) => id !== 7, 'p2');
    });
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    expect(within(await screen.findByTestId('my-student-7')).getByText('Vishnu Raj')).toBeInTheDocument();
    expect(screen.getByTestId('my-student-5')).toBeInTheDocument();
    expect(spy.mock.calls.every(([q]) => q?.limit === '200')).toBe(true);
    expect(spy.mock.calls.some(([q]) => q?.cursor === 'p2')).toBe(true);
  }, 30_000);

  it('opens the drawer of a Licence Only student without asking for its class history', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    const a05 = await screen.findByTestId('my-student-5');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(
      within(a05).getByRole('button', { name: /Karthik Pillai — open class history/ }),
    );
    const drawer = within(await screen.findByRole('dialog', { name: /Karthik Pillai/ }));
    expect(drawer.queryByText('Class history')).not.toBeInTheDocument();
    await waitFor(() => expect(drawer.getAllByText(/Karthik Pillai/).length).toBeGreaterThan(0));
    expect(fetchSpy.mock.calls.some(([u]) => String(u).includes('/api/students/5/classes'))).toBe(
      false,
    );
  }, 30_000);
});
