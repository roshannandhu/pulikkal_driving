import type { ErrorCode } from '@pulikkal/shared';

export type MockDataSet = 'demo' | 'seed' | 'empty';
export type MockSpeed = 'normal' | 'slow' | 'instant';

export interface FailNextRule {
  on: 'save' | 'load';
  code: ErrorCode;
  soft?: string[];
}

export interface MockControlsState {
  data: MockDataSet;
  speed: MockSpeed;
  offline: boolean;
  failNext: FailNextRule | null;
}

export interface MockControls {
  get(): MockControlsState;
  set(values: Partial<MockControlsState>): MockControlsState;
  reset(): MockControlsState;
  consumeFailNext(kind: 'save' | 'load', confirmedCodes?: readonly string[]): FailNextRule | null;
}

type ReloadListener = (dataset: MockDataSet) => void;

const DEFAULT_STATE: MockControlsState = {
  data: 'demo',
  speed: 'normal',
  offline: false,
  failNext: null,
};

let state: MockControlsState = { ...DEFAULT_STATE };
let reloadListener: ReloadListener | null = null;

export function registerStoreReloader(listener: ReloadListener): void {
  reloadListener = listener;
}

export const controls: MockControls = {
  get(): MockControlsState {
    return {
      ...state,
      failNext: state.failNext ? { ...state.failNext, soft: state.failNext.soft ? [...state.failNext.soft] : undefined } : null,
    };
  },

  set(values: Partial<MockControlsState>): MockControlsState {
    const prevData = state.data;
    const nextFailNext =
      values.failNext !== undefined
        ? values.failNext
          ? {
              ...values.failNext,
              soft: values.failNext.soft ? [...values.failNext.soft] : undefined,
            }
          : null
        : state.failNext;
    state = {
      data: values.data ?? state.data,
      speed: values.speed ?? state.speed,
      offline: values.offline ?? state.offline,
      failNext: nextFailNext,
    };
    if (values.data !== undefined && values.data !== prevData) {
      reloadListener?.(state.data);
    }
    return this.get();
  },

  reset(): MockControlsState {
    state = {
      ...state,
      failNext: null,
    };
    reloadListener?.(state.data);
    return this.get();
  },

  consumeFailNext(kind: 'save' | 'load', confirmedCodes?: readonly string[]): FailNextRule | null {
    const rule = state.failNext;
    if (!rule || rule.on !== kind) {
      return null;
    }

    if (
      rule.code === 'CONFIRM_REQUIRED' &&
      rule.soft &&
      rule.soft.length > 0 &&
      confirmedCodes &&
      rule.soft.every((c) => confirmedCodes.includes(c))
    ) {
      state = { ...state, failNext: null };
      return null;
    }

    // Consume once for non-soft failures; keep rule armed until repeat carries all soft codes.
    if (!(rule.code === 'CONFIRM_REQUIRED' && rule.soft && rule.soft.length > 0)) {
      state = { ...state, failNext: null };
    }
    return { ...rule, soft: rule.soft ? [...rule.soft] : undefined };
  },
};
