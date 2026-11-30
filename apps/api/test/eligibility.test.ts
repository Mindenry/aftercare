import { describe, expect, it } from 'vitest';
import {
  computeWarrantyWindow,
  evaluateEligibility,
  type EligibilityInput,
  type EligibilityPolicy,
} from '../dist/warranty/eligibility.js';

const policy: EligibilityPolicy = {
  id: 'policy-1',
  code: 'STD-24',
  durationMonths: 24,
  startFrom: 'PURCHASE_DATE',
  maxClaims: 3,
  isActive: true,
  exclusions: null,
};

function input(overrides: Partial<EligibilityInput> = {}): EligibilityInput {
  return {
    policy,
    warranty: {
      id: 'w-1',
      policyId: policy.id,
      startDate: '2025-09-15',
      endDate: '2027-09-14',
      status: 'ACTIVE',
      source: 'AUTO',
    },
    purchaseDate: '2025-09-15',
    registeredAt: '2025-09-20T00:00:00.000Z',
    manufacturedAt: '2025-08-01T00:00:00.000Z',
    claimDate: '2026-12-07',
    category: 'REPAIR',
    approvedClaimCount: 0,
    ...overrides,
  };
}

describe('warranty eligibility arithmetic', () => {
  it('ends a 24-month policy the day before the anniversary', () => {
    expect(computeWarrantyWindow('2025-09-15', 24)).toEqual({
      startDate: '2025-09-15',
      endDate: '2027-09-14',
    });
  });

  it('clamps a month-end start instead of overflowing', () => {
    expect(computeWarrantyWindow('2026-01-31', 1)).toEqual({
      startDate: '2026-01-31',
      endDate: '2026-02-27',
    });
  });

  it('is eligible inside the window', () => {
    const result = evaluateEligibility(input());
    expect(result.eligible).toBe(true);
    expect(result.startDate).toBe('2025-09-15');
    expect(result.endDate).toBe('2027-09-14');
    expect(result.reasons).toEqual([]);
    expect(result.ruleTrace.length).toBeGreaterThan(0);
  });

  it('rejects a claim after expiry with WARRANTY_EXPIRED', () => {
    const result = evaluateEligibility(input({ claimDate: '2027-09-15' }));
    expect(result.eligible).toBe(false);
    expect(result.reasons.map((reason) => reason.code)).toContain('WARRANTY_EXPIRED');
  });

  it('rejects a claim before the start date', () => {
    const result = evaluateEligibility(input({ claimDate: '2025-09-14' }));
    expect(result.reasons.map((reason) => reason.code)).toContain('WARRANTY_NOT_STARTED');
  });

  it('rejects a void warranty', () => {
    const result = evaluateEligibility(input({
      warranty: { id: 'w-1', policyId: policy.id, startDate: '2025-09-15', endDate: '2027-09-14', status: 'VOID' },
    }));
    expect(result.reasons.map((reason) => reason.code)).toContain('WARRANTY_VOID');
  });

  it('rejects an inactive policy', () => {
    const result = evaluateEligibility(input({ policy: { ...policy, isActive: false } }));
    expect(result.reasons.map((reason) => reason.code)).toContain('POLICY_INACTIVE');
  });

  it('honours a category exclusion', () => {
    const result = evaluateEligibility(input({
      policy: { ...policy, exclusions: { categories: ['COMPLAINT'] } },
      category: 'COMPLAINT',
    }));
    expect(result.eligible).toBe(false);
    expect(result.reasons.map((reason) => reason.code)).toContain('CATEGORY_EXCLUDED');
  });

  it('honours part and labour exclusions together', () => {
    const result = evaluateEligibility(input({
      policy: { ...policy, exclusions: { partIds: ['part-9'], labor: true } },
      partIds: ['part-1', 'part-9'],
      laborRequested: true,
    }));
    const codes = result.reasons.map((reason) => reason.code);
    expect(codes).toContain('PART_EXCLUDED');
    expect(codes).toContain('LABOR_EXCLUDED');
  });

  it('rejects a claim when maxClaims is reached', () => {
    const result = evaluateEligibility(input({ approvedClaimCount: 3 }));
    expect(result.reasons.map((reason) => reason.code)).toContain('MAX_CLAIMS_REACHED');
  });

  it('uses manufacture date when the policy starts from it', () => {
    const result = evaluateEligibility(input({
      policy: { ...policy, startFrom: 'MANUFACTURE_DATE' },
      warranty: { id: 'w-1', policyId: policy.id, startDate: '2025-08-01', endDate: '2027-07-31', status: 'ACTIVE' },
    }));
    expect(result.eligible).toBe(true);
    expect(result.startDate).toBe('2025-08-01');
  });
});
