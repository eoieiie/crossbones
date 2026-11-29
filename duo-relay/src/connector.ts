// DUO-22. Wraps the adapters' Simulated Email Connector. It sends nothing and returns a receipt.
import type { ActionIntent, Clock, Connector, Evidence, IdGenerator } from '@crossbones/core';
import { SimulatedEmailConnector } from '@crossbones/adapters/browser';

export const SIMULATED_NOTICE = 'Simulated, nothing left this browser';

export class DuoEmailConnector implements Connector {
  readonly label = 'Simulated Email Connector';
  private readonly inner: SimulatedEmailConnector;

  constructor(clock: Clock, ids: IdGenerator) {
    this.inner = new SimulatedEmailConnector(clock, ids);
  }

  execute(action: ActionIntent): Promise<Evidence> {
    return this.inner.execute(action);
  }
}
