import { ROUTES } from '@lathe/shared-contracts';
import { describe, expect, it } from 'vitest';

/**
 * The Workspace can only call routes declared in C4 (`engineGet` and `postJson` are limited to
 * them). This test fails if the contract ever grows a merge, deploy or gate-override route, so the
 * UI could not offer one without a reviewed contract change. It does not replace the browser test
 * that no merge or deploy control is on the verification and delivery screens.
 */
describe('Engine routes the Workspace can call', () => {
  const entries = Object.entries(ROUTES);

  it('include no merge, deploy, override or publish action', () => {
    const forbidden = /merge|deploy|override|publish|release|force/i;
    const offenders = entries
      .filter(([name, route]) => forbidden.test(name) || forbidden.test(route.path))
      .map(([name]) => name);
    expect(offenders).toEqual([]);
  });

  it('accept no verdict from the client: no request body has a pass or fail field', () => {
    const verdictFields = ['verdict', 'passed', 'gateStatus', 'overall', 'status', 'result'];
    let examined = 0;
    for (const [name, route] of entries) {
      const schema = route.request;
      if (schema === null || !('shape' in schema)) continue;
      examined += 1;
      const fields = Object.keys(schema.shape as Record<string, unknown>);
      expect(
        fields.filter((f) => verdictFields.includes(f)),
        name,
      ).toEqual([]);
    }
    // Guards the loop: if no schema is examined, the check above proves nothing.
    expect(examined).toBeGreaterThanOrEqual(6);
  });

  it('only decide a delivery by approving or rejecting it', () => {
    expect(ROUTES.decideDelivery.method).toBe('POST');
    expect(ROUTES.decideDelivery.path).toBe('/v1/runs/:runId/delivery/decision');
  });
});
