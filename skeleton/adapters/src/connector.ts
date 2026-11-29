import type { ActionIntent, Clock, Connector, Evidence, IdGenerator } from '@crossbones/core';
import { createConnectorReceipt } from '@crossbones/core';

/** Simulated Email Connector. Sends nothing; returns a receipt so the gate flow can be exercised. */
export class SimulatedEmailConnector implements Connector {
  readonly label = 'Simulated Email Connector';

  constructor(
    private readonly clock: Clock,
    private readonly ids: IdGenerator
  ) {}

  async execute(_action: ActionIntent): Promise<Evidence> {
    return createConnectorReceipt(`simulated-${this.ids.next()}`, this.clock.now());
  }
}
