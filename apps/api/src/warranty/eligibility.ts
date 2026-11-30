/**
 * Deterministic warranty eligibility (ADR-0005). No I/O, no clock reads: every
 * input is explicit so the same rule set can be unit tested and replayed.
 */

export interface EligibilityPolicy {
  id: string;
  code: string;
  durationMonths: number;
  startFrom: 'PURCHASE_DATE' | 'MANUFACTURE_DATE' | 'REGISTRATION_DATE';
  maxClaims?: number | null;
  isActive: boolean;
  exclusions?: unknown;
}

export interface EligibilityWarranty {
  id: string;
  policyId: string;
  startDate: string;
  endDate: string;
  status: string;
  source?: string;
}

export interface EligibilityInput {
  policy: EligibilityPolicy;
  warranty: EligibilityWarranty | null;
  purchaseDate: string;
  registeredAt: string;
  manufacturedAt?: string | null;
  claimDate: string;
  category: string;
  partIds?: string[];
  laborRequested?: boolean;
  approvedClaimCount: number;
}

export interface EligibilityReason {
  code: string;
  message: string;
}

export interface RuleTrace {
  rule: string;
  input: unknown;
  outcome: 'pass' | 'fail' | 'info';
  message: string;
}

export interface EligibilityResult {
  eligible: boolean;
  policyId: string | null;
  policyCode: string | null;
  startDate: string | null;
  endDate: string | null;
  reasons: EligibilityReason[];
  ruleTrace: RuleTrace[];
}

export function toDate(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}

export function toYmd(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addMonthsClamped(value: string, months: number): string {
  const base = toDate(value);
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth() + months;
  const day = base.getUTCDate();
  const firstOfTarget = new Date(Date.UTC(year, month, 1));
  const daysInTarget = new Date(
    Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return toYmd(
    new Date(
      Date.UTC(
        firstOfTarget.getUTCFullYear(),
        firstOfTarget.getUTCMonth(),
        Math.min(day, daysInTarget),
      ),
    ),
  );
}

/** A policy that starts 2025-09-15 for 24 months ends 2027-09-14. */
export function computeWarrantyWindow(
  startDate: string,
  durationMonths: number,
): { startDate: string; endDate: string } {
  const end = toDate(addMonthsClamped(startDate, durationMonths));
  end.setUTCDate(end.getUTCDate() - 1);
  return { startDate: startDate.slice(0, 10), endDate: toYmd(end) };
}

export function resolveStartDate(input: {
  startFrom: EligibilityPolicy['startFrom'];
  purchaseDate: string;
  registeredAt: string;
  manufacturedAt?: string | null;
}): string {
  if (input.startFrom === 'MANUFACTURE_DATE' && input.manufacturedAt) {
    return input.manufacturedAt.slice(0, 10);
  }
  if (input.startFrom === 'REGISTRATION_DATE') return input.registeredAt.slice(0, 10);
  return input.purchaseDate.slice(0, 10);
}

interface ExclusionShape {
  categories?: string[];
  partIds?: string[];
  labor?: boolean;
  transferable?: boolean;
  maxClaims?: number;
}

function exclusionsOf(policy: EligibilityPolicy): ExclusionShape {
  const raw = policy.exclusions;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  return {
    categories: Array.isArray(source.categories)
      ? source.categories.filter((entry): entry is string => typeof entry === 'string')
      : undefined,
    partIds: Array.isArray(source.partIds)
      ? source.partIds.filter((entry): entry is string => typeof entry === 'string')
      : undefined,
    labor: source.labor === true,
    transferable: source.transferable === false ? false : undefined,
    maxClaims: typeof source.maxClaims === 'number' ? source.maxClaims : undefined,
  };
}

export function evaluateEligibility(input: EligibilityInput): EligibilityResult {
  const trace: RuleTrace[] = [];
  const reasons: EligibilityReason[] = [];
  const fail = (code: string, message: string, rule: string, value: unknown) => {
    reasons.push({ code, message });
    trace.push({ rule, input: value, outcome: 'fail', message });
  };
  const pass = (rule: string, message: string, value: unknown) => {
    trace.push({ rule, input: value, outcome: 'pass', message });
  };

  if (!input.policy.isActive) {
    fail('POLICY_INACTIVE', 'Warranty policy is not active', 'policy_active', false);
  } else {
    pass('policy_active', 'Policy is active', true);
  }

  if (!input.warranty) {
    fail('NO_WARRANTY', 'No warranty is attached to this registration', 'warranty_exists', null);
    return {
      eligible: false,
      policyId: input.policy.id,
      policyCode: input.policy.code,
      startDate: null,
      endDate: null,
      reasons,
      ruleTrace: trace,
    };
  }

  if (input.warranty.status === 'VOID') {
    fail('WARRANTY_VOID', 'Warranty has been voided', 'warranty_status', input.warranty.status);
  } else {
    pass('warranty_status', `Warranty status ${input.warranty.status}`, input.warranty.status);
  }

  const startDate = input.warranty.startDate.slice(0, 10);
  const endDate = input.warranty.endDate.slice(0, 10);
  const claimDate = input.claimDate.slice(0, 10);

  if (claimDate < startDate) {
    fail('WARRANTY_NOT_STARTED', 'Claim date is before the warranty start', 'date_window', {
      claimDate,
      startDate,
    });
  } else if (claimDate > endDate) {
    fail('WARRANTY_EXPIRED', `Warranty expired on ${endDate}`, 'date_window', {
      claimDate,
      endDate,
    });
  } else {
    pass('date_window', 'Claim date falls inside the warranty window', { claimDate, startDate, endDate });
  }

  const exclusions = exclusionsOf(input.policy);
  if (exclusions.categories?.includes(input.category)) {
    fail('CATEGORY_EXCLUDED', `Category ${input.category} is excluded`, 'excluded_category', input.category);
  } else {
    pass('excluded_category', 'Category is not excluded', input.category);
  }

  if (input.partIds?.length && exclusions.partIds?.length) {
    const excluded = input.partIds.filter((part) => exclusions.partIds!.includes(part));
    if (excluded.length > 0) {
      fail('PART_EXCLUDED', 'One or more parts are excluded', 'excluded_parts', excluded);
    } else {
      pass('excluded_parts', 'No requested part is excluded', input.partIds);
    }
  }

  if (input.laborRequested && exclusions.labor) {
    fail('LABOR_EXCLUDED', 'Policy does not cover labor', 'covers_labor', true);
  } else {
    pass('covers_labor', 'Labor coverage matches the request', input.laborRequested ?? false);
  }

  const maxClaims = input.policy.maxClaims ?? exclusions.maxClaims ?? null;
  if (maxClaims !== null && maxClaims !== undefined && input.approvedClaimCount >= maxClaims) {
    fail('MAX_CLAIMS_REACHED', `Policy allows ${maxClaims} claims`, 'max_claims', {
      maxClaims,
      approvedClaimCount: input.approvedClaimCount,
    });
  } else {
    pass('max_claims', 'Claim count is within the policy limit', {
      maxClaims,
      approvedClaimCount: input.approvedClaimCount,
    });
  }

  return {
    eligible: reasons.length === 0,
    policyId: input.policy.id,
    policyCode: input.policy.code,
    startDate,
    endDate,
    reasons,
    ruleTrace: trace,
  };
}
