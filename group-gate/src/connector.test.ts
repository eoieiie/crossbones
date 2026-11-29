import { describe, expect, test } from 'vitest';
import { proposeAction, validateEvidence } from '@crossbones/core';
import { SIMULATED_NOTICE, SimulatedLmsConnector } from './connector';

const action = proposeAction('a-1', 'submit_to_lms', 'x', 'h', 'theo', 1);
const make = (): SimulatedLmsConnector => {
  let n = 0;
  return new SimulatedLmsConnector({ now: () => 42 }, { next: () => `id-${++n}` });
};

describe('GG-26: connector receipt', () => {
  test('GG-26: execute returns a receipt with an id', async () => {
    const e = await make().execute(action);
    expect(e.type).toBe('connector_receipt');
    expect(e.receiptId).toBe('lms-sim-id-1');
    expect(e.timestamp).toBe(42);
  });
});

describe('GG-44: simulated label', () => {
  test('GG-44: connector is labeled Simulated LMS Connector and the notice text is exported', () => {
    expect(make().label).toBe('Simulated LMS Connector');
    expect(SIMULATED_NOTICE).toBe('Simulated, nothing left this browser');
  });
});

describe('EVID-06: receipt as evidence', () => {
  test('EVID-06: receipt is a valid evidence item', async () => {
    expect(validateEvidence(await make().execute(action)).ok).toBe(true);
  });
});
