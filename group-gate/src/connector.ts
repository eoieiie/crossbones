// GG-26, GG-44. Simulated LMS Connector: it submits nothing and returns a receipt.
import {
  createConnectorReceipt,
  type ActionIntent,
  type Clock,
  type Connector,
  type Evidence,
  type IdGenerator,
} from '@crossbones/core';

export const SIMULATED_NOTICE = 'Simulated, nothing left this browser';

export class SimulatedLmsConnector implements Connector {
  readonly label = 'Simulated LMS Connector';

  constructor(
    private readonly clock: Clock,
    private readonly ids: IdGenerator
  ) {}

  async execute(_action: ActionIntent): Promise<Evidence> {
    return createConnectorReceipt(`lms-sim-${this.ids.next()}`, this.clock.now());
  }
}
