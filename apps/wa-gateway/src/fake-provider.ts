import { ProviderError, type ProviderErrorCode, type SenderState, type WaProvider } from './provider';

export interface FakeSentMessage {
  senderId: number;
  target: { type: 'phone' | 'group'; value: string };
  body: string;
  messageId: string;
}

export interface FakeSentDocument {
  senderId: number;
  target: { type: 'phone'; value: string };
  bytes: Uint8Array;
  fileName: string;
  mimetype: string;
  caption: string;
  messageId: string;
}

export interface FakeGroupAddRecord {
  senderId: number;
  group: { jid: string } | { inviteLink: string };
  phone: string;
}

export interface FakeProviderOptions {
  autoConnectDelayMs?: number | null;
  initialConnectedSenders?: Array<{ senderId: number; phone: string }>;
}

/**
 * In-memory fake WhatsApp provider for local development and tests (Stage B05, P4-T09).
 */
export class FakeWaProvider implements WaProvider {
  private readonly states = new Map<number, SenderState>();
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly missingPhones = new Set<string>();
  private readonly refusedPhones = new Set<string>();
  private readonly sendFailures = new Map<string, ProviderErrorCode>();
  private readonly groupReadErrors = new Map<string, ProviderErrorCode>();
  private readonly groupMembersMap = new Map<string, Set<string>>();
  private readonly autoConnectDelayMs: number | null;
  private msgSeq = 0;

  readonly sentMessages: FakeSentMessage[] = [];
  readonly sentDocuments: FakeSentDocument[] = [];
  readonly numberChecks: Array<{ senderId: number; phone: string }> = [];
  readonly addGroupCalls: FakeGroupAddRecord[] = [];
  readonly checkGroupCalls: Array<{
    senderId: number;
    group: { jid: string } | { inviteLink: string };
  }> = [];
  nextSendError: ProviderErrorCode | null = null;

  constructor(options: FakeProviderOptions = {}) {
    this.autoConnectDelayMs =
      options.autoConnectDelayMs === undefined ? 1200 : options.autoConnectDelayMs;
    for (const entry of options.initialConnectedSenders ?? []) {
      this.states.set(entry.senderId, { state: 'connected', phone: entry.phone });
    }
  }

  private clearLinkTimer(senderId: number): void {
    const timer = this.timers.get(senderId);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(senderId);
    }
  }

  setState(senderId: number, state: SenderState): void {
    this.clearLinkTimer(senderId);
    this.states.set(senderId, state);
  }

  setPhoneMissing(phone: string, missing = true): void {
    const digits = phone.replace(/\D/g, '');
    if (missing) {
      this.missingPhones.add(digits);
    } else {
      this.missingPhones.delete(digits);
    }
  }

  setTargetFailure(target: string, code: ProviderErrorCode | null): void {
    if (code === null) {
      this.sendFailures.delete(target);
    } else {
      this.sendFailures.set(target, code);
    }
  }

  setPhoneRefusesGroupAdd(phone: string, refuses = true): void {
    const digits = phone.replace(/\D/g, '');
    if (refuses) this.refusedPhones.add(digits);
    else this.refusedPhones.delete(digits);
  }

  setGroupMembers(groupKey: string, phones: string[]): void {
    const normalized = new Set(
      phones
        .map((p) => p.replace(/\D/g, ''))
        .filter((d) => d.length > 0),
    );
    this.groupMembersMap.set(groupKey, normalized);
  }

  setGroupReadError(groupKey: string, code: ProviderErrorCode | null): void {
    if (code === null) {
      this.groupReadErrors.delete(groupKey);
    } else {
      this.groupReadErrors.set(groupKey, code);
    }
  }

  completePairing(senderId: number, phone = '919847000099'): void {
    this.clearLinkTimer(senderId);
    this.states.set(senderId, { state: 'connected', phone });
  }

  link(senderId: number, how: { method: 'qr' } | { method: 'code'; phone: string }): void {
    this.clearLinkTimer(senderId);
    if (how.method === 'qr') {
      this.states.set(senderId, {
        state: 'pairing',
        qr: `fake-qr:${senderId}:${Date.now()}`,
      });
    } else {
      this.states.set(senderId, {
        state: 'pairing',
        pairing_code: 'FAKE1234',
      });
    }

    if (this.autoConnectDelayMs !== null) {
      const assignedPhone = how.method === 'code' ? how.phone : '919847000099';
      const t = setTimeout(() => {
        const current = this.states.get(senderId);
        if (current?.state === 'pairing') {
          this.states.set(senderId, { state: 'connected', phone: assignedPhone });
        }
      }, this.autoConnectDelayMs);
      this.timers.set(senderId, t);
    }
  }

  state(senderId: number): SenderState {
    return this.states.get(senderId) ?? { state: 'idle' };
  }

  async numberExists(senderId: number, phone: string): Promise<boolean> {
    this.numberChecks.push({ senderId, phone });
    const digits = phone.replace(/\D/g, '');
    return !this.missingPhones.has(digits);
  }

  async sendDocument(
    senderId: number,
    target: { type: 'phone'; value: string },
    doc: { bytes: Uint8Array; fileName: string; mimetype: 'application/pdf'; caption: string },
  ): Promise<{ messageId: string }> {
    this.failIfCannotSend(senderId, target.value);
    this.msgSeq += 1;
    const messageId = `fake-msg-${this.msgSeq}`;
    this.sentDocuments.push({ senderId, target, ...doc, messageId });
    return { messageId };
  }

  /** The simulated refusals shared by every send (a sender that is not connected, a set failure). */
  private failIfCannotSend(senderId: number, targetValue: string): void {
    const current = this.state(senderId);
    if (current.state !== 'connected') {
      throw new ProviderError('DISCONNECTED', `Sender ${senderId} is ${current.state}`);
    }
    if (this.nextSendError) {
      const errCode = this.nextSendError;
      this.nextSendError = null;
      throw new ProviderError(errCode, `Simulated ${errCode}`);
    }
    const targetFail = this.sendFailures.get(targetValue);
    if (targetFail) {
      throw new ProviderError(targetFail, `Simulated ${targetFail} for ${targetValue}`);
    }
  }

  async sendText(
    senderId: number,
    target: { type: 'phone' | 'group'; value: string },
    body: string,
  ): Promise<{ messageId: string }> {
    this.failIfCannotSend(senderId, target.value);
    this.msgSeq += 1;
    const messageId = `fake-msg-${this.msgSeq}`;
    this.sentMessages.push({
      senderId,
      target,
      body,
      messageId,
    });
    return { messageId };
  }

  async groupMembers(
    senderId: number,
    group: { jid: string } | { inviteLink: string },
  ): Promise<string[]> {
    this.checkGroupCalls.push({ senderId, group });
    const current = this.state(senderId);
    if (current.state !== 'connected') {
      throw new ProviderError('DISCONNECTED', `Sender ${senderId} is not connected`);
    }
    const key = 'jid' in group ? group.jid : group.inviteLink;
    const readErr = this.groupReadErrors.get(key);
    if (readErr) {
      throw new ProviderError(readErr, `Simulated ${readErr} for ${key}`);
    }
    const members = this.groupMembersMap.get(key);
    if (!members) {
      return [];
    }
    const out = new Set<string>();
    for (const digits of members) {
      if (digits.length >= 10) {
        out.add(digits.slice(-10));
      }
    }
    return Array.from(out);
  }

  async addToGroup(
    senderId: number,
    group: { jid: string } | { inviteLink: string },
    phone: string,
  ): Promise<'added' | 'already_member'> {
    this.addGroupCalls.push({ senderId, group, phone });
    const current = this.state(senderId);
    if (current.state !== 'connected') {
      throw new ProviderError('DISCONNECTED', `Sender ${senderId} is not connected`);
    }
    const digits = phone.replace(/\D/g, '');
    if (this.missingPhones.has(digits)) {
      throw new ProviderError('NOT_ON_WHATSAPP');
    }
    if (this.refusedPhones.has(digits)) {
      throw new ProviderError('ADD_REFUSED');
    }
    const key = 'jid' in group ? group.jid : group.inviteLink;
    let members = this.groupMembersMap.get(key);
    if (!members) {
      members = new Set();
      this.groupMembersMap.set(key, members);
    }
    if (members.has(digits)) {
      return 'already_member';
    }
    members.add(digits);
    return 'added';
  }

  async logout(senderId: number): Promise<void> {
    this.clearLinkTimer(senderId);
    this.states.set(senderId, { state: 'idle' });
  }
}
