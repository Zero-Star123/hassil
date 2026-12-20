import type { ConnectorAdapter, ConnectorId } from "./interface";
import { WafeqAdapter } from "./wafeq";
import { ZohoBooksSaAdapter } from "./zoho-sa";

const ADAPTERS: Partial<Record<ConnectorId, ConnectorAdapter>> = {
  zoho_sa: new ZohoBooksSaAdapter(),
  wafeq: new WafeqAdapter(),
};

export function getConnectorAdapter(id: ConnectorId): ConnectorAdapter | null {
  return ADAPTERS[id] ?? null;
}

export function listImplementedConnectors(): ConnectorId[] {
  return Object.keys(ADAPTERS) as ConnectorId[];
}
