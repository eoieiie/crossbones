// An example simulated connector. It sends nothing; it only returns a receipt.
import {
  createConnectorReceipt,
  type ActionIntent,
  type Clock,
  type Connector,
  type Evidence,
  type IdGenerator,
} from '@crossbones/core';

export const SIMULATED_NOTICE = 'Simulated, nothing left this browser';

export class SimulatedBrowserConnector implements Connector {
  readonly label = 'Simulated Email Connector';

  constructor(
    private readonly clock: Clock,
    private readonly ids: IdGenerator
  ) {}

  async execute(_action: ActionIntent): Promise<Evidence> {
    return createConnectorReceipt(`${SIMULATED_NOTICE} (${this.ids.next()})`, this.clock.now());
  }
}
