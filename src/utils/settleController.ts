import { generateId } from './bengali';

export type SettleStep = 'closed' | 'options' | 'input' | 'receipt';
export type SettleSourceScreen = 'debts' | 'expenses' | 'home_credit' | 'smart_settle';
export type SmartSettleMode = 'all' | 'amount' | 'select';

export interface SettleControllerState {
  step: SettleStep;
  source: SettleSourceScreen | null;
  partyId: string | null;
  recordIds: string[];
  mode: SmartSettleMode;
  batchId: string | null;
  isSaving: boolean;
  error: string;
}

export const INITIAL_SETTLE_STATE: SettleControllerState = {
  step: 'closed',
  source: null,
  partyId: null,
  recordIds: [],
  mode: 'all',
  batchId: null,
  isSaving: false,
  error: '',
};

export type SettleAction =
  | {
      type: 'OPEN_SINGLE';
      txId: string;
      partyId: string;
      source: SettleSourceScreen;
    }
  | {
      type: 'OPEN_PARTY';
      partyId: string;
      recordIds: string[];
      source: SettleSourceScreen;
      initialMode?: SmartSettleMode;
    }
  | {
      type: 'SELECT_MODE';
      mode: SmartSettleMode;
    }
  | { type: 'BACK_TO_OPTIONS' }
  | { type: 'START_SAVE' }
  | { type: 'SAVE_SUCCESS' }
  | { type: 'SAVE_ERROR'; error: string }
  | { type: 'CLOSE' };

export function settleControllerReducer(
  state: SettleControllerState,
  action: SettleAction
): SettleControllerState {
  switch (action.type) {
    case 'OPEN_SINGLE': {
      if (state.isSaving) return state;
      return {
        step: 'input',
        source: action.source,
        partyId: action.partyId,
        recordIds: [action.txId],
        mode: 'all',
        batchId: generateId(),
        isSaving: false,
        error: '',
      };
    }
    case 'OPEN_PARTY': {
      if (state.isSaving) return state;
      const ids = Array.from(new Set(action.recordIds.filter(Boolean)));
      if (ids.length === 0) return INITIAL_SETTLE_STATE;
      if (ids.length === 1) {
        return {
          step: 'input',
          source: action.source,
          partyId: action.partyId,
          recordIds: ids,
          mode: 'all',
          batchId: generateId(),
          isSaving: false,
          error: '',
        };
      }
      return {
        step: 'options',
        source: action.source,
        partyId: action.partyId,
        recordIds: ids,
        mode: action.initialMode || 'all',
        batchId: generateId(),
        isSaving: false,
        error: '',
      };
    }
    case 'SELECT_MODE': {
      if (state.step === 'closed' || state.isSaving) return state;
      return {
        ...state,
        step: 'input',
        mode: action.mode,
        error: '',
      };
    }
    case 'BACK_TO_OPTIONS': {
      if (state.step !== 'input' || state.isSaving || state.recordIds.length < 2) {
        return state;
      }
      return {
        ...state,
        step: 'options',
        error: '',
      };
    }
    case 'START_SAVE': {
      if (state.step !== 'input' || state.isSaving) return state;
      return {
        ...state,
        isSaving: true,
        error: '',
      };
    }
    case 'SAVE_SUCCESS': {
      // Unconditionally reset everything to closed — never bounce back to options or input
      return { ...INITIAL_SETTLE_STATE };
    }
    case 'SAVE_ERROR': {
      return {
        ...state,
        isSaving: false,
        error: action.error,
      };
    }
    case 'CLOSE': {
      if (state.isSaving) return state;
      return { ...INITIAL_SETTLE_STATE };
    }
  }
}

export interface SettleSelfTestCaseResult {
  entryPoint: SettleSourceScreen;
  labelBn: string;
  labelEn: string;
  ok: boolean;
  stepsTrace: SettleStep[];
  finalStep: SettleStep;
}

/**
 * Programmatic verification for Settings -> Developer -> Test.
 * Exercises all 4 settle entry points through the single state machine
 * and verifies each transitions cleanly to step === 'closed' without reopening.
 */
export function runSettleControllerSelfTest(): {
  allPassed: boolean;
  results: SettleSelfTestCaseResult[];
} {
  const cases: {
    entryPoint: SettleSourceScreen;
    labelBn: string;
    labelEn: string;
    run: () => { stepsTrace: SettleStep[]; finalStep: SettleStep; ok: boolean };
  }[] = [
    {
      entryPoint: 'debts',
      labelBn: 'দেনা-পাওনা',
      labelEn: 'Debts',
      run: () => {
        const trace: SettleStep[] = [];
        let s = settleControllerReducer(INITIAL_SETTLE_STATE, {
          type: 'OPEN_SINGLE',
          txId: 'test-tx-1',
          partyId: 'test-party-1',
          source: 'debts',
        });
        trace.push(s.step);
        s = settleControllerReducer(s, { type: 'START_SAVE' });
        trace.push(s.step);
        s = settleControllerReducer(s, { type: 'SAVE_SUCCESS' });
        trace.push(s.step);
        const ok =
          trace[0] === 'input' &&
          s.step === 'closed' &&
          s.partyId === null &&
          s.recordIds.length === 0 &&
          !s.isSaving;
        return { stepsTrace: trace, finalStep: s.step, ok };
      },
    },
    {
      entryPoint: 'expenses',
      labelBn: 'ঋণে করা খরচ',
      labelEn: 'Loan Expenses',
      run: () => {
        const trace: SettleStep[] = [];
        let s = settleControllerReducer(INITIAL_SETTLE_STATE, {
          type: 'OPEN_SINGLE',
          txId: 'test-tx-2',
          partyId: 'test-party-1',
          source: 'expenses',
        });
        trace.push(s.step);
        s = settleControllerReducer(s, { type: 'START_SAVE' });
        trace.push(s.step);
        s = settleControllerReducer(s, { type: 'SAVE_SUCCESS' });
        trace.push(s.step);
        const ok =
          trace[0] === 'input' &&
          s.step === 'closed' &&
          s.recordIds.length === 0 &&
          !s.isSaving;
        return { stepsTrace: trace, finalStep: s.step, ok };
      },
    },
    {
      entryPoint: 'home_credit',
      labelBn: 'হোম বাকিতে ক্রয়',
      labelEn: 'Home Credit',
      run: () => {
        const trace: SettleStep[] = [];
        let s = settleControllerReducer(INITIAL_SETTLE_STATE, {
          type: 'OPEN_PARTY',
          partyId: 'test-store-1',
          recordIds: ['test-tx-3', 'test-tx-4'],
          source: 'home_credit',
        });
        trace.push(s.step);
        s = settleControllerReducer(s, { type: 'SELECT_MODE', mode: 'all' });
        trace.push(s.step);
        s = settleControllerReducer(s, { type: 'START_SAVE' });
        trace.push(s.step);
        s = settleControllerReducer(s, { type: 'SAVE_SUCCESS' });
        trace.push(s.step);
        const ok =
          trace[0] === 'options' &&
          trace[1] === 'input' &&
          s.step === 'closed' &&
          s.partyId === null &&
          !s.isSaving;
        return { stepsTrace: trace, finalStep: s.step, ok };
      },
    },
    {
      entryPoint: 'smart_settle',
      labelBn: 'স্মার্ট সেটেল',
      labelEn: 'Smart Settle',
      run: () => {
        const trace: SettleStep[] = [];
        let s = settleControllerReducer(INITIAL_SETTLE_STATE, {
          type: 'OPEN_PARTY',
          partyId: 'test-store-2',
          recordIds: ['test-tx-5', 'test-tx-6', 'test-tx-7'],
          source: 'smart_settle',
        });
        trace.push(s.step);
        s = settleControllerReducer(s, { type: 'SELECT_MODE', mode: 'amount' });
        trace.push(s.step);
        s = settleControllerReducer(s, { type: 'START_SAVE' });
        trace.push(s.step);
        // Simulate double-tap during save — must stay locked and not duplicate
        const sDouble = settleControllerReducer(s, { type: 'START_SAVE' });
        s = settleControllerReducer(sDouble, { type: 'SAVE_SUCCESS' });
        trace.push(s.step);
        const ok =
          trace[0] === 'options' &&
          trace[1] === 'input' &&
          s.step === 'closed' &&
          s.recordIds.length === 0 &&
          !s.isSaving;
        return { stepsTrace: trace, finalStep: s.step, ok };
      },
    },
  ];

  const results = cases.map((c) => {
    const out = c.run();
    return {
      entryPoint: c.entryPoint,
      labelBn: c.labelBn,
      labelEn: c.labelEn,
      ok: out.ok,
      stepsTrace: out.stepsTrace,
      finalStep: out.finalStep,
    };
  });

  return {
    allPassed: results.every((r) => r.ok),
    results,
  };
}
