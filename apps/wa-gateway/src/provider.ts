export type SenderState =
  | { state: 'idle'; error?: string }
  | { state: 'pairing'; qr?: string; pairing_code?: string }
  | { state: 'connected'; phone: string }
  | { state: 'disconnected'; error: string }
  | { state: 'logged_out' };

export type ProviderErrorCode =
  | 'NOT_ON_WHATSAPP'
  | 'DISCONNECTED'
  | 'TIMEOUT'
  | 'REJECTED'
  | 'ADD_REFUSED'
  | 'NOT_GROUP_ADMIN'
  | 'UNKNOWN';

export class ProviderError extends Error {
  readonly code: ProviderErrorCode;

  constructor(code: ProviderErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'ProviderError';
    this.code = code;
  }
}

export interface WaProvider {
  link(senderId: number, how: { method: 'qr' } | { method: 'code'; phone: string }): void;
  state(senderId: number): SenderState;
  numberExists(senderId: number, phone: string): Promise<boolean>;
  sendText(
    senderId: number,
    target: { type: 'phone' | 'group'; value: string },
    body: string,
  ): Promise<{ messageId: string }>;
  /** D-134, BR-WA-65: a document with a caption, to a phone only (the receipt PDF of a payment). */
  sendDocument(
    senderId: number,
    target: { type: 'phone'; value: string },
    doc: { bytes: Uint8Array; fileName: string; mimetype: 'application/pdf'; caption: string },
  ): Promise<{ messageId: string }>;
  groupMembers(
    senderId: number,
    group: { jid: string } | { inviteLink: string },
  ): Promise<string[]>;
  addToGroup(
    senderId: number,
    group: { jid: string } | { inviteLink: string },
    phone: string,
  ): Promise<'added' | 'already_member'>;
  logout(senderId: number): Promise<void>;
}
