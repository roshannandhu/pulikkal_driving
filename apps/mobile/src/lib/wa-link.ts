// Pure logic of "Connect with a code" (docs/10 MOB-WA-STATUS, BR-WA-07, D-097): who may start it, the check
// of the number, and what the sheet shows for a link state. No React and no Expo imports, so Vitest runs it.
import { epWa13RequestSchema, type LinkState, type SenderStatus } from '@pulikkal/shared';

export const LINK_PHONE_TEXT = 'Enter the number with country code, digits only, for example 919847012345.';
export const ALREADY_CONNECTED_TEXT =
  'A number is already connected. To change it, ask the owner to log it out.';
export const CODE_EXPIRED_TEXT = 'The code expired. Try again.';

// Staff connect the branch's number only while there is none, or it is not linked or logged out. A
// connected or disconnected number is changed after the owner logs it out.
export function canConnectWithCode(senderStatus: SenderStatus | null): boolean {
  return senderStatus === null || senderStatus === 'unlinked' || senderStatus === 'logged_out';
}

// The body of EP-WA-13 for a code, or the text under the field. Spaces and a leading + are dropped.
export function buildCodeLinkBody(
  phoneText: string,
): { body: { method: 'code'; phone: string } } | { error: string } {
  const phone = phoneText.replace(/[\s+]/g, '');
  const parsed = epWa13RequestSchema.safeParse({ method: 'code', phone });
  if (!parsed.success || !/^\d{10,15}$/.test(phone)) return { error: LINK_PHONE_TEXT };
  return { body: { method: 'code', phone } };
}

export type CodeStep = 'waiting' | 'code' | 'connected' | 'expired';

// What the sheet shows once linking has started: the code, "Connected", or that the code ran out (the
// sender is back to Not linked).
export function codeStepOf(state: LinkState | undefined): CodeStep {
  if (!state) return 'waiting';
  if (state.status === 'connected') return 'connected';
  if (state.status === 'pairing' && state.pairing_code) return 'code';
  if (state.status === 'unlinked' || state.status === 'logged_out' || state.status === 'none') return 'expired';
  return 'waiting';
}
