import { ProviderError, type ProviderErrorCode, type SenderState, type WaProvider } from './provider';

export interface FakeSentMessage {
  senderId: number;
  target: { type: 'phone' | 'group'; value: string };
  body: string;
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
  private readonly groupMembers = new Map<string, Set<string>>();
  private readonly autoConnectDelayMs: number | null;
  private msgSeq = 0;

  readonly sentMessages: FakeSentMessage[] = [];
  readonly numberChecks: Array<{ senderId: number; phone: string }> = [];
  readonly addGroupCalls: FakeGroupAddRecord[] = [];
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

  async sendText(
    senderId: number,
    target: { type: 'phone' | 'group'; value: string },
    body: string,
  ): Promise<{ messageId: string }> {
    const current = this.state(senderId);
    if (current.state !== 'connected') {
      throw new ProviderError('DISCONNECTED', `Sender ${senderId} is ${current.state}`);
    }
    if (this.nextSendError) {
      const errCode = this.nextSendError;
      this.nextSendError = null;
      throw new ProviderError(errCode, `Simulated ${errCode}`);
    }
    const targetFail = this.sendFailures.get(target.value);
    if (targetFail) {
      throw new ProviderError(targetFail, `Simulated ${targetFail} for ${target.value}`);
    }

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

  async createGroup(
    senderId: number,
    subject: string,
    _firstMemberPhone: string | null,
  ): Promise<{ jid: string; inviteLink: string }> {
    const current = this.state(senderId);
    if (current.state !== 'connected') {
      throw new ProviderError('DISCONNECTED', `Sender ${senderId} is not connected`);
    }
    this.msgSeq += 1;
    const slug = subject.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20) || 'group';
    const jid = `fake-${this.msgSeq}-${slug}@g.us`;
    this.groupMembers.set(jid, new Set());
    return {
      jid,
      inviteLink: `https://chat.whatsapp.com/fake-${this.msgSeq}`,
    };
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
    let members = this.groupMembers.get(key);
    if (!members) {
      members = new Set();
      this.groupMembers.set(key, members);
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
