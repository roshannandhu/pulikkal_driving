// The toast of "Send balance reminder" by result of EP-PAY-07 (docs/10 MOB-STUDENT-PROFILE, texts of docs/09
// SCR-DUES). The "Remind" button of MOB-HOME shows the same toasts (D-107). No React and no Expo imports.
import type { EpPay07Response } from '@pulikkal/shared';

export function reminderText(message: EpPay07Response['message'], name: string): string {
  switch (message) {
    case 'queued':
      return `Reminder queued for ${name}.`;
    case 'already_today':
      return `${name} was already reminded today.`;
    case 'blocked':
      return `${name} is marked Do not message.`;
    case 'invalid_number':
      return `${name}'s number is not on WhatsApp.`;
    case 'off':
      return 'Balance reminders are switched off.';
    case 'no_sender':
      return 'No WhatsApp number is linked to this branch.';
  }
}
