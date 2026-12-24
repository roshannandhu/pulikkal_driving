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
  createGroup(
    senderId: number,
    subject: string,
    firstMemberPhone: string | null,
  ): Promise<{ jid: string; inviteLink: string }>;
  addToGroup(
    senderId: number,
    group: { jid: string } | { inviteLink: string },
    phone: string,
  ): Promise<'added' | 'already_member'>;
  logout(senderId: number): Promise<void>;
}
