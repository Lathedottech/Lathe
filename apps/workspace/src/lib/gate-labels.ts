import type { GateId } from '@lathe/shared-contracts';

/** Human names of the C3 gates, shared by the live run and the verification screens. */
export const GATE_LABEL: Readonly<Record<GateId, string>> = {
  'protected-paths': 'Protected paths',
  static: 'Static checks',
  tests: 'Tests',
  'tenant-isolation': 'Tenant isolation',
  rbac: 'Role permissions',
  properties: 'Property tests',
  security: 'Security',
};
