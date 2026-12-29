import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../test-utils';

// D-131 (SCR-LOGIN, "Email me a code"): the mock's code is always 123456.
const LONG = { timeout: 10_000 };

async function openEmailStep() {
  const view = renderAt('/b/pulikkal/login', null);
  fireEvent.click(await screen.findByTestId('code-open', {}, LONG));
  return view;
}

function typeInto(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { selector: 'input' }), { target: { value } });
}

describe('SCR-LOGIN "Email me a code" (EP-AUTH-12, EP-AUTH-13)', () => {
  setupMockApp();

  it('asks for the address, then the six digits, and signs in by itself on the sixth digit', async () => {
    const { router } = await openEmailStep();

    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('Enter your Gmail address.')).toBeInTheDocument();

    typeInto('Gmail address', 'staff.a@test');
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));

    expect(
      await screen.findByText(
        'If this address is listed, a code was sent. Check your Gmail.',
        {},
        LONG,
      ),
    ).toBeInTheDocument();
    const field = screen.getByLabelText('6-digit code', { selector: 'input' });
    expect(field).toHaveAttribute('autocomplete', 'one-time-code');
    expect(field).toHaveAttribute('inputmode', 'numeric');
    expect(screen.getByRole('button', { name: /Resend code in \d+ s/ })).toBeDisabled();

    fireEvent.change(field, { target: { value: '12a3 456' } });
    await waitFor(() => expect(router.state.location.pathname).toBe('/b/pulikkal'), LONG);
  }, 30_000);

  it('says the code is wrong, empties the field, and lets the person go back to change the address', async () => {
    await openEmailStep();
    typeInto('Gmail address', 'staff.a@test');
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    const field = await screen.findByLabelText('6-digit code', { selector: 'input' }, LONG);

    fireEvent.change(field, { target: { value: '000000' } });
    expect(
      await screen.findByText('That code is wrong or has expired. Ask for a new one.', {}, LONG),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('6-digit code', { selector: 'input' })).toHaveValue('');

    fireEvent.click(
      within(screen.getByTestId('code-verify-form')).getByRole('button', { name: 'Sign in' }),
    );
    expect(await screen.findByText('Enter the 6 digits from the email.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Use a different address' }));
    expect(
      await screen.findByLabelText('Gmail address', { selector: 'input' }),
    ).toBeInTheDocument();
  }, 30_000);

  it('is not offered on the desktop hand-off page', async () => {
    renderAt(`/desktop-login?port=5000&state=${'s'.repeat(43)}&slug=admin`, null);
    await screen.findByTestId('password-sign-in-form', {}, LONG);
    expect(screen.queryByTestId('code-open')).not.toBeInTheDocument();
  }, 30_000);
});
