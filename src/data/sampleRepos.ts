import type { RepoFile, Repository } from "@/types/assessment";
import { countLines } from "@/lib/utils";

function makeFile(path: string, language: string, rawContent: string): RepoFile {
  const content = rawContent.trim() + "\n";
  return {
    path,
    language,
    content,
    lineCount: countLines(content.trimEnd()),
  };
}

const PULSEPAY_FILES: RepoFile[] = [
  makeFile(
    "package.json",
    "json",
    `{
  "name": "pulsepay-checkout-engine",
  "version": "1.4.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {},
  "devDependencies": {
    "typescript": "^5.8.0",
    "vitest": "^3.1.0"
  }
}`
  ),
  makeFile(
    "src/types.ts",
    "typescript",
    `export type CurrencyCode = "USD" | "EUR" | "GBP";

export interface CartItem {
  id: string;
  sku: string;
  name: string;
  category: "software" | "hardware" | "service" | "gift_card";
  unitPriceCents: number;
  quantity: number;
  taxable: boolean;
}

export type DiscountType = "percentage" | "fixed" | "tiered_percentage";

export interface TierRule {
  minSubtotalCents: number;
  percentage: number;
}

export interface PromoCode {
  code: string;
  type: DiscountType;
  value: number;
  maxDiscountCents?: number;
  minSubtotalCents?: number;
  stackable: boolean;
  priority: number;
  excludedCategories?: CartItem["category"][];
  tiers?: TierRule[];
  expiresAt?: string;
}

export interface AppliedDiscount {
  code: string;
  amountCents: number;
  reason: string;
}

export interface ShippingAddress {
  country: string;
  region: string;
  postalCode: string;
}

export interface TaxCalculation {
  rateBps: number;
  taxableBaseCents: number;
  taxCents: number;
}

export interface CartTotals {
  currency: CurrencyCode;
  subtotalCents: number;
  discountTotalCents: number;
  appliedDiscounts: AppliedDiscount[];
  rejectedCodes: Array<{ code: string; reason: string }>;
  shippingCents: number;
  tax: TaxCalculation;
  grandTotalCents: number;
  itemAllocations: Array<{ itemId: string; netCents: number }>;
}

export interface CheckoutRequest {
  idempotencyKey: string;
  customerId: string;
  currency: CurrencyCode;
  items: CartItem[];
  promoCodes: PromoCode[];
  address: ShippingAddress;
  expressShipping?: boolean;
}

export interface PaymentAuthorization {
  authorizationId: string;
  authorizedAt: string;
  amountCents: number;
  currency: CurrencyCode;
}

export interface CheckoutResult {
  orderId: string;
  status: "authorized" | "replayed";
  idempotencyKey: string;
  totals: CartTotals;
  authorization: PaymentAuthorization;
  createdAt: string;
}`
  ),
  makeFile(
    "src/utils/currency.ts",
    "typescript",
    `import type { CurrencyCode } from "../types";

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
};

/**
 * Ensures monetary values remain safe integers representing minor units (cents).
 */
export function assertCents(value: number, label = "amount"): number {
  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    throw new RangeError(\`Expected integer cents for \${label}, received \${value}\`);
  }
  return value;
}

/**
 * Banker's rounding (round half to even) to reduce cumulative rounding bias.
 */
export function roundHalfToEven(value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(\`Cannot round non-finite value: \${value}\`);
  }
  const floor = Math.floor(value);
  const diff = value - floor;
  const epsilon = 1e-10;

  if (Math.abs(diff - 0.5) < epsilon) {
    return floor % 2 === 0 ? floor : floor + 1;
  }
  return diff > 0.5 ? floor + 1 : floor;
}

/**
 * Applies basis points (1 bps = 0.01%) using banker's rounding.
 */
export function applyBasisPoints(amountCents: number, bps: number): number {
  assertCents(amountCents, "amountCents");
  if (!Number.isFinite(bps) || bps < 0) {
    throw new RangeError(\`Invalid basis points value: \${bps}\`);
  }
  return roundHalfToEven((amountCents * bps) / 10_000);
}

/**
 * Applies a percentage (0-100) to integer cents without floating drift.
 */
export function applyPercentage(amountCents: number, percent: number): number {
  assertCents(amountCents, "amountCents");
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new RangeError(\`Percentage must be between 0 and 100, received \${percent}\`);
  }
  return applyBasisPoints(amountCents, percent * 100);
}

/**
 * Proportionally allocates an integer amount across weights using the largest-remainder
 * method so that the returned allocations always sum exactly to totalCents.
 */
export function allocateCents(totalCents: number, weights: number[]): number[] {
  assertCents(totalCents, "totalCents");
  if (weights.length === 0) return [];

  const totalWeight = weights.reduce((acc, w) => acc + Math.max(0, w), 0);
  if (totalWeight === 0) {
    return weights.map(() => 0);
  }

  const exactShares = weights.map((weight, index) => {
    const safeWeight = Math.max(0, weight);
    const exact = (totalCents * safeWeight) / totalWeight;
    const base = Math.trunc(exact);
    return {
      index,
      base,
      remainder: Math.abs(exact - base),
    };
  });

  const allocatedSum = exactShares.reduce((acc, s) => acc + s.base, 0);
  const delta = totalCents - allocatedSum;
  const step = delta >= 0 ? 1 : -1;
  const unitsToDistribute = Math.abs(delta);

  const ranked = [...exactShares].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder - a.remainder;
    }
    return a.index - b.index;
  });

  const result = exactShares.map((s) => s.base);
  for (let i = 0; i < unitsToDistribute; i++) {
    const target = ranked[i % ranked.length];
    result[target.index] += step;
  }

  return result;
}

export function formatMoney(amountCents: number, currency: CurrencyCode): string {
  assertCents(amountCents, "amountCents");
  const sign = amountCents < 0 ? "-" : "";
  const abs = Math.abs(amountCents);
  const major = Math.floor(abs / 100);
  const minor = String(abs % 100).padStart(2, "0");
  return \`\${sign}\${CURRENCY_SYMBOLS[currency]}\${major}.\${minor}\`;
}`
  ),
  makeFile(
    "src/services/discountEngine.ts",
    "typescript",
    `import type { AppliedDiscount, CartItem, PromoCode } from "../types";
import { applyPercentage, assertCents } from "../utils/currency";

export interface DiscountEvaluation {
  applied: AppliedDiscount[];
  rejected: Array<{ code: string; reason: string }>;
  totalDiscountCents: number;
}

function getEligibleSubtotal(items: CartItem[], promo: PromoCode): number {
  const excluded = new Set(promo.excludedCategories ?? []);
  return items.reduce((sum, item) => {
    if (excluded.has(item.category)) return sum;
    return sum + assertCents(item.unitPriceCents, "unitPriceCents") * item.quantity;
  }, 0);
}

function computeSingleDiscount(promo: PromoCode, eligibleBaseCents: number): number {
  if (eligibleBaseCents <= 0) return 0;

  let rawDiscount = 0;
  if (promo.type === "percentage") {
    rawDiscount = applyPercentage(eligibleBaseCents, promo.value);
  } else if (promo.type === "fixed") {
    rawDiscount = assertCents(promo.value, "promo.value");
  } else if (promo.type === "tiered_percentage") {
    const sortedTiers = [...(promo.tiers ?? [])].sort(
      (a, b) => b.minSubtotalCents - a.minSubtotalCents
    );
    const matched = sortedTiers.find((tier) => eligibleBaseCents >= tier.minSubtotalCents);
    rawDiscount = matched ? applyPercentage(eligibleBaseCents, matched.percentage) : 0;
  }

  const cappedByPromo =
    promo.maxDiscountCents !== undefined
      ? Math.min(rawDiscount, assertCents(promo.maxDiscountCents, "maxDiscountCents"))
      : rawDiscount;

  return Math.max(0, Math.min(cappedByPromo, eligibleBaseCents));
}

function isExpired(promo: PromoCode, nowMs: number): boolean {
  if (!promo.expiresAt) return false;
  const expiryMs = Date.parse(promo.expiresAt);
  return Number.isFinite(expiryMs) && expiryMs < nowMs;
}

/**
 * Evaluates promo codes deterministically:
 * - Deduplicates repeated codes case-insensitively
 * - Applies highest-priority valid codes first
 * - Prevents combining non-stackable codes with other discounts
 * - Caps cumulative discount at the cart subtotal
 */
export function evaluateDiscounts(
  items: CartItem[],
  promoCodes: PromoCode[],
  now: Date = new Date()
): DiscountEvaluation {
  const subtotalCents = items.reduce(
    (sum, item) => sum + assertCents(item.unitPriceCents, "unitPriceCents") * item.quantity,
    0
  );

  const seen = new Set<string>();
  const uniquePromos: PromoCode[] = [];
  const rejected: Array<{ code: string; reason: string }> = [];

  for (const promo of promoCodes) {
    const key = promo.code.trim().toUpperCase();
    if (seen.has(key)) {
      rejected.push({ code: promo.code, reason: "Duplicate promo code ignored" });
      continue;
    }
    seen.add(key);
    uniquePromos.push(promo);
  }

  const ordered = uniquePromos.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.code.localeCompare(b.code);
  });

  const applied: AppliedDiscount[] = [];
  let runningRemainingCents = subtotalCents;
  let hasExclusiveCode = false;
  const nowMs = now.getTime();

  for (const promo of ordered) {
    if (isExpired(promo, nowMs)) {
      rejected.push({ code: promo.code, reason: "Promo code has expired" });
      continue;
    }

    if (hasExclusiveCode) {
      rejected.push({
        code: promo.code,
        reason: "Cannot stack with an exclusive promo code",
      });
      continue;
    }

    if (!promo.stackable && applied.length > 0) {
      rejected.push({
        code: promo.code,
        reason: "Non-stackable code cannot be combined with active discounts",
      });
      continue;
    }

    const eligibleSubtotal = getEligibleSubtotal(items, promo);
    if (promo.minSubtotalCents !== undefined && eligibleSubtotal < promo.minSubtotalCents) {
      rejected.push({
        code: promo.code,
        reason: \`Requires minimum eligible subtotal of \${promo.minSubtotalCents} cents\`,
      });
      continue;
    }

    const effectiveBase = Math.min(eligibleSubtotal, runningRemainingCents);
    const amountCents = computeSingleDiscount(promo, effectiveBase);

    if (amountCents <= 0) {
      rejected.push({ code: promo.code, reason: "Promo code yields no eligible discount" });
      continue;
    }

    const reason = promo.stackable ? "Stackable discount applied" : "Exclusive discount applied";
    applied.push({ code: promo.code, amountCents, reason });
    runningRemainingCents -= amountCents;

    if (!promo.stackable) {
      hasExclusiveCode = true;
    }
  }

  const totalDiscountCents = applied.reduce((sum, item) => sum + item.amountCents, 0);
  return {
    applied,
    rejected,
    totalDiscountCents: Math.min(totalDiscountCents, subtotalCents),
  };
}`
  ),
  makeFile(
    "src/services/cartCalculator.ts",
    "typescript",
    `import type {
  CartItem,
  CartTotals,
  CurrencyCode,
  PromoCode,
  ShippingAddress,
} from "../types";
import { allocateCents, applyBasisPoints, assertCents } from "../utils/currency";
import { evaluateDiscounts } from "./discountEngine";

const FREE_SHIPPING_THRESHOLD_CENTS = 10_000;
const STANDARD_SHIPPING_CENTS = 795;
const EXPRESS_SHIPPING_CENTS = 1_895;

// Tax rates in basis points (e.g., 825 = 8.25%)
const TAX_RATE_BY_REGION_BPS: Record<string, number> = {
  "US-CA": 825,
  "US-NY": 888,
  "US-TX": 625,
  "US-OR": 0,
  "GB-LDN": 2000,
  "DE-BE": 1900,
};

const DEFAULT_COUNTRY_TAX_BPS: Record<string, number> = {
  US: 700,
  GB: 2000,
  DE: 1900,
  FR: 2000,
};

export function resolveTaxRateBps(address: ShippingAddress): number {
  const regionKey = \`\${address.country.toUpperCase()}-\${address.region.toUpperCase()}\`;
  if (regionKey in TAX_RATE_BY_REGION_BPS) {
    return TAX_RATE_BY_REGION_BPS[regionKey];
  }
  return DEFAULT_COUNTRY_TAX_BPS[address.country.toUpperCase()] ?? 0;
}

export function calculateShippingCents(
  netSubtotalCents: number,
  expressShipping = false
): number {
  if (netSubtotalCents <= 0) return 0;
  if (expressShipping) return EXPRESS_SHIPPING_CENTS;
  return netSubtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : STANDARD_SHIPPING_CENTS;
}

export interface CalculateCartInput {
  currency: CurrencyCode;
  items: CartItem[];
  promoCodes: PromoCode[];
  address: ShippingAddress;
  expressShipping?: boolean;
  now?: Date;
}

/**
 * Computes full cart totals with exact penny-level discount allocation across items
 * so tax is assessed strictly on discounted taxable line items.
 */
export function calculateCartTotals(input: CalculateCartInput): CartTotals {
  const { currency, items, promoCodes, address, expressShipping = false, now } = input;

  if (items.length === 0) {
    throw new Error("Cannot calculate totals for an empty cart");
  }

  for (const item of items) {
    assertCents(item.unitPriceCents, \`item[\${item.sku}].unitPriceCents\`);
    if (item.unitPriceCents < 0) {
      throw new RangeError(\`Unit price cannot be negative for SKU \${item.sku}\`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError(\`Quantity must be a positive integer for SKU \${item.sku}\`);
    }
  }

  const lineSubtotals = items.map((item) => item.unitPriceCents * item.quantity);
  const subtotalCents = lineSubtotals.reduce((sum, value) => sum + value, 0);

  const discountEvaluation = evaluateDiscounts(items, promoCodes, now);
  const discountAllocations = allocateCents(discountEvaluation.totalDiscountCents, lineSubtotals);

  const itemAllocations = items.map((item, idx) => ({
    itemId: item.id,
    netCents: Math.max(0, lineSubtotals[idx] - discountAllocations[idx]),
  }));

  const taxableBaseCents = items.reduce((sum, item, idx) => {
    return item.taxable ? sum + itemAllocations[idx].netCents : sum;
  }, 0);

  const rateBps = resolveTaxRateBps(address);
  const taxCents = applyBasisPoints(taxableBaseCents, rateBps);
  const netSubtotalCents = Math.max(0, subtotalCents - discountEvaluation.totalDiscountCents);
  const shippingCents = calculateShippingCents(netSubtotalCents, expressShipping);
  const grandTotalCents = netSubtotalCents + shippingCents + taxCents;

  return {
    currency,
    subtotalCents,
    discountTotalCents: discountEvaluation.totalDiscountCents,
    appliedDiscounts: discountEvaluation.applied,
    rejectedCodes: discountEvaluation.rejected,
    shippingCents,
    tax: {
      rateBps,
      taxableBaseCents,
      taxCents,
    },
    grandTotalCents,
    itemAllocations,
  };
}`
  ),
  makeFile(
    "src/services/checkoutController.ts",
    "typescript",
    `import type {
  CartTotals,
  CheckoutRequest,
  CheckoutResult,
  CurrencyCode,
  PaymentAuthorization,
} from "../types";
import { assertCents } from "../utils/currency";
import { calculateCartTotals } from "./cartCalculator";

export interface PaymentGateway {
  authorize(params: {
    amountCents: number;
    currency: CurrencyCode;
    customerId: string;
    idempotencyKey: string;
  }): Promise<PaymentAuthorization>;
}

interface IdempotencyRecord {
  fingerprint: string;
  expiresAtMs: number;
  result?: CheckoutResult;
  inFlight?: Promise<CheckoutResult>;
}

export class IdempotencyConflictError extends Error {
  constructor(key: string) {
    super(\`Idempotency key "\${key}" was reused with a different checkout payload\`);
    this.name = "IdempotencyConflictError";
  }
}

function buildPayloadFingerprint(request: CheckoutRequest, totals: CartTotals): string {
  const normalizedItems = [...request.items]
    .sort((a, b) => a.sku.localeCompare(b.sku))
    .map((i) => \`\${i.sku}:\${i.quantity}:\${i.unitPriceCents}\`)
    .join("|");
  const normalizedPromos = [...request.promoCodes]
    .map((p) => p.code.trim().toUpperCase())
    .sort()
    .join(",");

  return JSON.stringify({
    customerId: request.customerId,
    currency: request.currency,
    grandTotalCents: totals.grandTotalCents,
    items: normalizedItems,
    promos: normalizedPromos,
    country: request.address.country,
    region: request.address.region,
  });
}

export class CheckoutController {
  private readonly store = new Map<string, IdempotencyRecord>();
  private readonly ttlMs: number;
  private orderSequence = 1000;

  constructor(
    private readonly paymentGateway: PaymentGateway,
    options?: { idempotencyTtlMs?: number }
  ) {
    this.ttlMs = options?.idempotencyTtlMs ?? 24 * 60 * 60 * 1000;
  }

  private pruneExpired(nowMs: number): void {
    for (const [key, record] of this.store.entries()) {
      if (!record.inFlight && record.expiresAtMs <= nowMs) {
        this.store.delete(key);
      }
    }
  }

  async processCheckout(
    request: CheckoutRequest,
    now: Date = new Date()
  ): Promise<CheckoutResult> {
    const key = request.idempotencyKey.trim();
    if (!key) {
      throw new Error("A non-empty idempotencyKey is required");
    }

    const nowMs = now.getTime();
    this.pruneExpired(nowMs);

    const totals = calculateCartTotals({
      currency: request.currency,
      items: request.items,
      promoCodes: request.promoCodes,
      address: request.address,
      expressShipping: request.expressShipping,
      now,
    });
    assertCents(totals.grandTotalCents, "grandTotalCents");

    const fingerprint = buildPayloadFingerprint(request, totals);
    const existing = this.store.get(key);

    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw new IdempotencyConflictError(key);
      }
      if (existing.result) {
        return { ...existing.result, status: "replayed" };
      }
      if (existing.inFlight) {
        const settled = await existing.inFlight;
        return { ...settled, status: "replayed" };
      }
    }

    const execution = this.executeAuthorization(request, key, totals, now);
    this.store.set(key, {
      fingerprint,
      expiresAtMs: nowMs + this.ttlMs,
      inFlight: execution,
    });

    try {
      const result = await execution;
      this.store.set(key, {
        fingerprint,
        expiresAtMs: nowMs + this.ttlMs,
        result,
      });
      return result;
    } catch (error) {
      this.store.delete(key);
      throw error;
    }
  }

  private async executeAuthorization(
    request: CheckoutRequest,
    idempotencyKey: string,
    totals: CartTotals,
    now: Date
  ): Promise<CheckoutResult> {
    const authorization = await this.paymentGateway.authorize({
      amountCents: totals.grandTotalCents,
      currency: request.currency,
      customerId: request.customerId,
      idempotencyKey,
    });

    this.orderSequence += 1;
    return {
      orderId: \`ord_\${this.orderSequence}\`,
      status: "authorized",
      idempotencyKey,
      totals,
      authorization,
      createdAt: now.toISOString(),
    };
  }
}`
  ),
  makeFile(
    "src/__tests__/checkout.test.ts",
    "typescript",
    `import { describe, expect, it, vi } from "vitest";
import { allocateCents, roundHalfToEven } from "../utils/currency";
import { evaluateDiscounts } from "../services/discountEngine";
import { calculateCartTotals } from "../services/cartCalculator";
import {
  CheckoutController,
  IdempotencyConflictError,
  type PaymentGateway,
} from "../services/checkoutController";
import type { CartItem, PromoCode } from "../types";

const sampleItems: CartItem[] = [
  {
    id: "item-1",
    sku: "PLAN-PRO",
    name: "Pro Subscription",
    category: "software",
    unitPriceCents: 4999,
    quantity: 2,
    taxable: true,
  },
  {
    id: "item-2",
    sku: "GIFT-50",
    name: "Digital Gift Card",
    category: "gift_card",
    unitPriceCents: 5000,
    quantity: 1,
    taxable: false,
  },
];

describe("PulsePay currency utilities", () => {
  it("applies banker's rounding on half cents", () => {
    expect(roundHalfToEven(10.5)).toBe(10);
    expect(roundHalfToEven(11.5)).toBe(12);
    expect(roundHalfToEven(12.6)).toBe(13);
  });

  it("allocates pennies so shares always sum exactly to total", () => {
    const shares = allocateCents(100, [1, 1, 1]);
    expect(shares).toEqual([34, 33, 33]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe("PulsePay discount stacking & tax calculation", () => {
  it("stacks compatible promos while respecting category exclusions", () => {
    const promos: PromoCode[] = [
      {
        code: "SAVE10",
        type: "percentage",
        value: 10,
        stackable: true,
        priority: 10,
        excludedCategories: ["gift_card"],
      },
      {
        code: "WELCOME5",
        type: "fixed",
        value: 500,
        stackable: true,
        priority: 5,
      },
    ];

    const result = evaluateDiscounts(sampleItems, promos, new Date("2026-01-01"));
    expect(result.applied).toHaveLength(2);
    expect(result.totalDiscountCents).toBe(1500);
  });

  it("calculates tax solely on discounted taxable line items", () => {
    const promos: PromoCode[] = [
      {
        code: "SOFT10",
        type: "percentage",
        value: 10,
        stackable: true,
        priority: 1,
        excludedCategories: ["gift_card"],
      },
    ];

    const totals = calculateCartTotals({
      currency: "USD",
      items: sampleItems,
      promoCodes: promos,
      address: { country: "US", region: "CA", postalCode: "94107" },
      now: new Date("2026-01-01"),
    });

    expect(totals.subtotalCents).toBe(14998);
    expect(totals.discountTotalCents).toBe(1000);
    expect(totals.shippingCents).toBe(0);
    expect(totals.tax.rateBps).toBe(825);
    expect(totals.grandTotalCents).toBe(
      totals.subtotalCents - totals.discountTotalCents + totals.shippingCents + totals.tax.taxCents
    );
  });
});

describe("PulsePay checkout idempotency", () => {
  it("replays identical keys and rejects mutated payloads", async () => {
    const authorize = vi.fn<PaymentGateway["authorize"]>(async ({ amountCents, currency }) => ({
      authorizationId: "auth_001",
      authorizedAt: "2026-01-01T00:00:00.000Z",
      amountCents,
      currency,
    }));

    const controller = new CheckoutController({ authorize });
    const baseRequest = {
      idempotencyKey: "idem-checkout-42",
      customerId: "cus_99",
      currency: "USD" as const,
      items: sampleItems,
      promoCodes: [],
      address: { country: "US", region: "NY", postalCode: "10001" },
    };

    const first = await controller.processCheckout(baseRequest);
    const replay = await controller.processCheckout(baseRequest);

    expect(first.status).toBe("authorized");
    expect(replay.status).toBe("replayed");
    expect(replay.orderId).toBe(first.orderId);
    expect(authorize).toHaveBeenCalledTimes(1);

    await expect(
      controller.processCheckout({
        ...baseRequest,
        items: [{ ...sampleItems[0], quantity: 3 }],
      })
    ).rejects.toThrow(IdempotencyConflictError);
  });
});`
  ),
];

const SYNCBOARD_FILES: RepoFile[] = [
  makeFile(
    "package.json",
    "json",
    `{
  "name": "syncboard-task-pipeline",
  "version": "2.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {},
  "devDependencies": {
    "typescript": "^5.8.0",
    "vitest": "^3.1.0"
  }
}`
  ),
  makeFile(
    "src/types.ts",
    "typescript",
    `export type TaskStatus = "backlog" | "ready" | "in_progress" | "review" | "done";

export type UserRole = "owner" | "admin" | "editor" | "viewer";

export interface BoardMember {
  id: string;
  name: string;
  role: UserRole;
}

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  assigneeId: string | null;
  dependsOn: string[];
  locked: boolean;
  version: number;
  updatedAt: string;
}

export interface TaskSnapshot {
  tasks: Record<string, Task>;
  version: number;
}

export type PermissionAction =
  | "task:create"
  | "task:edit"
  | "task:move"
  | "task:link_dependency"
  | "task:lock"
  | "task:delete";

export interface DependencyCycleResult {
  hasCycle: boolean;
  cyclePath: string[];
}

export interface MoveTaskInput {
  taskId: string;
  targetStatus: TaskStatus;
  expectedVersion: number;
}

export interface BoardEvent {
  type: "task_created" | "task_moved" | "dependency_added" | "rollback";
  taskId: string;
  actorId: string;
  timestamp: string;
  detail: string;
}`
  ),
  makeFile(
    "src/store/taskStore.ts",
    "typescript",
    `import type { Task, TaskSnapshot } from "../types";

export class VersionConflictError extends Error {
  constructor(taskId: string, expected: number, actual: number) {
    super(
      \`Optimistic concurrency conflict on "\${taskId}": expected v\${expected}, found v\${actual}\`
    );
    this.name = "VersionConflictError";
  }
}

export type StoreListener = (tasks: Task[]) => void;

export class TaskStore {
  private tasks = new Map<string, Task>();
  private globalVersion = 0;
  private listeners = new Set<StoreListener>();

  constructor(initialTasks: Task[] = []) {
    for (const task of initialTasks) {
      this.tasks.set(task.id, { ...task, dependsOn: [...task.dependsOn] });
    }
  }

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    const list = this.listTasks();
    for (const listener of this.listeners) {
      listener(list);
    }
  }

  listTasks(): Task[] {
    return [...this.tasks.values()].map((t) => ({
      ...t,
      dependsOn: [...t.dependsOn],
    }));
  }

  getTask(taskId: string): Task | undefined {
    const found = this.tasks.get(taskId);
    return found ? { ...found, dependsOn: [...found.dependsOn] } : undefined;
  }

  captureSnapshot(): TaskSnapshot {
    const record: Record<string, Task> = {};
    for (const [id, task] of this.tasks.entries()) {
      record[id] = { ...task, dependsOn: [...task.dependsOn] };
    }
    return { tasks: record, version: this.globalVersion };
  }

  restoreSnapshot(snapshot: TaskSnapshot): void {
    this.tasks.clear();
    for (const [id, task] of Object.entries(snapshot.tasks)) {
      this.tasks.set(id, { ...task, dependsOn: [...task.dependsOn] });
    }
    this.globalVersion = snapshot.version;
    this.emit();
  }

  upsertTask(task: Task): Task {
    const cloned: Task = { ...task, dependsOn: [...task.dependsOn] };
    this.tasks.set(cloned.id, cloned);
    this.globalVersion += 1;
    this.emit();
    return cloned;
  }

  /**
   * Executes a version-checked optimistic mutation with automatic snapshot rollback
   * if the remote commit callback throws.
   */
  async applyOptimisticUpdate(
    taskId: string,
    expectedVersion: number,
    mutator: (current: Task) => Task,
    commitRemote?: (nextTask: Task) => Promise<void>
  ): Promise<Task> {
    const current = this.tasks.get(taskId);
    if (!current) {
      throw new Error(\`Task "\${taskId}" not found\`);
    }
    if (current.version !== expectedVersion) {
      throw new VersionConflictError(taskId, expectedVersion, current.version);
    }

    const snapshot = this.captureSnapshot();
    const updated = mutator({ ...current, dependsOn: [...current.dependsOn] });
    const nextTask: Task = {
      ...updated,
      version: current.version + 1,
    };

    this.tasks.set(taskId, nextTask);
    this.globalVersion += 1;
    this.emit();

    if (commitRemote) {
      try {
        await commitRemote({ ...nextTask, dependsOn: [...nextTask.dependsOn] });
      } catch (error) {
        this.restoreSnapshot(snapshot);
        throw error;
      }
    }

    return { ...nextTask, dependsOn: [...nextTask.dependsOn] };
  }
}`
  ),
  makeFile(
    "src/services/dependencyResolver.ts",
    "typescript",
    `import type { DependencyCycleResult, Task } from "../types";

export class CyclicDependencyError extends Error {
  constructor(public readonly cyclePath: string[]) {
    super(\`Cyclic task dependency detected: \${cyclePath.join(" -> ")}\`);
    this.name = "CyclicDependencyError";
  }
}

function buildTaskMap(tasks: Task[]): Map<string, Task> {
  return new Map(tasks.map((task) => [task.id, task]));
}

/**
 * Detects cycles via depth-first search and returns the concrete cycle chain.
 */
export function detectCycle(tasks: Task[]): DependencyCycleResult {
  const byId = buildTaskMap(tasks);
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  const stack: string[] = [];

  function dfs(nodeId: string): string[] | null {
    color.set(nodeId, GRAY);
    stack.push(nodeId);

    const task = byId.get(nodeId);
    const deps = task?.dependsOn ?? [];
    for (const depId of deps) {
      if (!byId.has(depId)) continue;
      const state = color.get(depId) ?? WHITE;
      if (state === GRAY) {
        const startIndex = stack.indexOf(depId);
        return [...stack.slice(startIndex), depId];
      }
      if (state === WHITE) {
        const found = dfs(depId);
        if (found) return found;
      }
    }

    stack.pop();
    color.set(nodeId, BLACK);
    return null;
  }

  for (const task of tasks) {
    if ((color.get(task.id) ?? WHITE) === WHITE) {
      const cycle = dfs(task.id);
      if (cycle) {
        return { hasCycle: true, cyclePath: cycle };
      }
    }
  }

  return { hasCycle: false, cyclePath: [] };
}

/**
 * Computes execution order using Kahn's algorithm so every prerequisite precedes its dependents.
 */
export function resolveTopologicalOrder(tasks: Task[]): string[] {
  const cycle = detectCycle(tasks);
  if (cycle.hasCycle) {
    throw new CyclicDependencyError(cycle.cyclePath);
  }

  const byId = buildTaskMap(tasks);
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const task of tasks) {
    inDegree.set(task.id, 0);
    dependents.set(task.id, []);
  }

  for (const task of tasks) {
    for (const prereqId of task.dependsOn) {
      if (!byId.has(prereqId)) continue;
      inDegree.set(task.id, (inDegree.get(task.id) ?? 0) + 1);
      dependents.get(prereqId)?.push(task.id);
    }
  }

  const queue = tasks
    .filter((t) => (inDegree.get(t.id) ?? 0) === 0)
    .map((t) => t.id)
    .sort();

  const order: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    order.push(current);

    for (const nextId of dependents.get(current) ?? []) {
      const remaining = (inDegree.get(nextId) ?? 0) - 1;
      inDegree.set(nextId, remaining);
      if (remaining === 0) {
        queue.push(nextId);
        queue.sort();
      }
    }
  }

  return order;
}

export function getUnresolvedBlockers(tasks: Task[], taskId: string): Task[] {
  const byId = buildTaskMap(tasks);
  const target = byId.get(taskId);
  if (!target) return [];

  const blockers: Task[] = [];
  const visited = new Set<string>();

  function collect(id: string): void {
    const node = byId.get(id);
    if (!node) return;
    for (const depId of node.dependsOn) {
      if (visited.has(depId)) continue;
      visited.add(depId);
      const dep = byId.get(depId);
      if (!dep) continue;
      if (dep.status !== "done") {
        blockers.push(dep);
      }
      collect(depId);
    }
  }

  collect(taskId);
  return blockers;
}

export function canAddDependency(
  tasks: Task[],
  taskId: string,
  prerequisiteId: string
): DependencyCycleResult {
  if (taskId === prerequisiteId) {
    return { hasCycle: true, cyclePath: [taskId, prerequisiteId] };
  }
  const hypothetical = tasks.map((task) =>
    task.id === taskId && !task.dependsOn.includes(prerequisiteId)
      ? { ...task, dependsOn: [...task.dependsOn, prerequisiteId] }
      : task
  );
  return detectCycle(hypothetical);
}`
  ),
  makeFile(
    "src/services/permissionGuard.ts",
    "typescript",
    `import type { BoardMember, PermissionAction, Task, TaskStatus, UserRole } from "../types";

export class PermissionDeniedError extends Error {
  constructor(actorId: string, role: UserRole, action: PermissionAction, reason?: string) {
    super(
      reason
        ? \`Member "\${actorId}" (\${role}) denied "\${action}": \${reason}\`
        : \`Member "\${actorId}" (\${role}) is not permitted to perform "\${action}"\`
    );
    this.name = "PermissionDeniedError";
  }
}

const ROLE_ACTIONS: Record<UserRole, ReadonlySet<PermissionAction>> = {
  owner: new Set([
    "task:create",
    "task:edit",
    "task:move",
    "task:link_dependency",
    "task:lock",
    "task:delete",
  ]),
  admin: new Set([
    "task:create",
    "task:edit",
    "task:move",
    "task:link_dependency",
    "task:lock",
    "task:delete",
  ]),
  editor: new Set(["task:create", "task:edit", "task:move", "task:link_dependency"]),
  viewer: new Set([]),
};

const ALLOWED_TRANSITIONS: Record<TaskStatus, ReadonlySet<TaskStatus>> = {
  backlog: new Set(["ready"]),
  ready: new Set(["backlog", "in_progress"]),
  in_progress: new Set(["ready", "review"]),
  review: new Set(["in_progress", "done"]),
  done: new Set(["review"]),
};

export function hasRolePermission(role: UserRole, action: PermissionAction): boolean {
  return ROLE_ACTIONS[role].has(action);
}

export function isValidStatusTransition(from: TaskStatus, to: TaskStatus): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from].has(to);
}

export function assertCanPerform(
  actor: BoardMember,
  action: PermissionAction,
  task?: Task,
  targetStatus?: TaskStatus
): void {
  if (!hasRolePermission(actor.role, action)) {
    throw new PermissionDeniedError(actor.id, actor.role, action);
  }

  if (task?.locked && actor.role === "editor") {
    throw new PermissionDeniedError(
      actor.id,
      actor.role,
      action,
      "Task is locked by a workspace administrator"
    );
  }

  if (
    action === "task:move" &&
    targetStatus === "done" &&
    actor.role === "editor" &&
    task?.assigneeId &&
    task.assigneeId !== actor.id
  ) {
    throw new PermissionDeniedError(
      actor.id,
      actor.role,
      action,
      "Only the assignee or an admin can mark this task done"
    );
  }

  if (action === "task:move" && task && targetStatus) {
    if (!isValidStatusTransition(task.status, targetStatus)) {
      throw new PermissionDeniedError(
        actor.id,
        actor.role,
        action,
        \`Transition "\${task.status}" -> "\${targetStatus}" is not allowed\`
      );
    }
  }
}`
  ),
  makeFile(
    "src/controllers/boardController.ts",
    "typescript",
    `import type { BoardEvent, BoardMember, MoveTaskInput, Task } from "../types";
import { TaskStore } from "../store/taskStore";
import {
  CyclicDependencyError,
  canAddDependency,
  getUnresolvedBlockers,
  resolveTopologicalOrder,
} from "../services/dependencyResolver";
import { assertCanPerform } from "../services/permissionGuard";

export interface BoardSyncAdapter {
  persistTask(task: Task): Promise<void>;
}

export class BlockedTaskError extends Error {
  constructor(taskId: string, blockerIds: string[]) {
    super(\`Task "\${taskId}" is blocked by incomplete tasks: \${blockerIds.join(", ")}\`);
    this.name = "BlockedTaskError";
  }
}

export class BoardController {
  private readonly eventLog: BoardEvent[] = [];

  constructor(
    private readonly store: TaskStore,
    private readonly syncAdapter?: BoardSyncAdapter
  ) {}

  getEvents(): BoardEvent[] {
    return [...this.eventLog];
  }

  getExecutionOrder(): string[] {
    return resolveTopologicalOrder(this.store.listTasks());
  }

  createTask(
    actor: BoardMember,
    input: Pick<Task, "id" | "title"> & Partial<Pick<Task, "assigneeId" | "dependsOn">>,
    now: Date = new Date()
  ): Task {
    assertCanPerform(actor, "task:create");

    if (this.store.getTask(input.id)) {
      throw new Error(\`Task with id "\${input.id}" already exists\`);
    }

    const nextTask: Task = {
      id: input.id,
      title: input.title.trim(),
      status: "backlog",
      assigneeId: input.assigneeId ?? null,
      dependsOn: input.dependsOn ?? [],
      locked: false,
      version: 1,
      updatedAt: now.toISOString(),
    };

    const existing = this.store.listTasks();
    resolveTopologicalOrder([...existing, nextTask]);

    const saved = this.store.upsertTask(nextTask);
    this.eventLog.push({
      type: "task_created",
      taskId: saved.id,
      actorId: actor.id,
      timestamp: now.toISOString(),
      detail: \`Created "\${saved.title}"\`,
    });
    return saved;
  }

  async linkDependency(
    actor: BoardMember,
    taskId: string,
    prerequisiteId: string,
    now: Date = new Date()
  ): Promise<Task> {
    const task = this.store.getTask(taskId);
    if (!task) throw new Error(\`Task "\${taskId}" not found\`);
    if (!this.store.getTask(prerequisiteId)) {
      throw new Error(\`Prerequisite task "\${prerequisiteId}" not found\`);
    }

    assertCanPerform(actor, "task:link_dependency", task);

    const check = canAddDependency(this.store.listTasks(), taskId, prerequisiteId);
    if (check.hasCycle) {
      throw new CyclicDependencyError(check.cyclePath);
    }

    const updated = await this.store.applyOptimisticUpdate(
      taskId,
      task.version,
      (current) => ({
        ...current,
        dependsOn: current.dependsOn.includes(prerequisiteId)
          ? current.dependsOn
          : [...current.dependsOn, prerequisiteId],
        updatedAt: now.toISOString(),
      }),
      this.syncAdapter ? (t) => this.syncAdapter!.persistTask(t) : undefined
    );

    this.eventLog.push({
      type: "dependency_added",
      taskId,
      actorId: actor.id,
      timestamp: now.toISOString(),
      detail: \`Linked prerequisite "\${prerequisiteId}"\`,
    });

    return updated;
  }

  async moveTask(
    actor: BoardMember,
    input: MoveTaskInput,
    now: Date = new Date()
  ): Promise<Task> {
    const task = this.store.getTask(input.taskId);
    if (!task) throw new Error(\`Task "\${input.taskId}" not found\`);

    assertCanPerform(actor, "task:move", task, input.targetStatus);

    if (input.targetStatus === "in_progress" || input.targetStatus === "done") {
      const blockers = getUnresolvedBlockers(this.store.listTasks(), input.taskId);
      if (blockers.length > 0) {
        throw new BlockedTaskError(
          input.taskId,
          blockers.map((b) => b.id)
        );
      }
    }

    try {
      const moved = await this.store.applyOptimisticUpdate(
        input.taskId,
        input.expectedVersion,
        (current) => ({
          ...current,
          status: input.targetStatus,
          updatedAt: now.toISOString(),
        }),
        this.syncAdapter ? (t) => this.syncAdapter!.persistTask(t) : undefined
      );

      this.eventLog.push({
        type: "task_moved",
        taskId: moved.id,
        actorId: actor.id,
        timestamp: now.toISOString(),
        detail: \`\${task.status} -> \${input.targetStatus}\`,
      });
      return moved;
    } catch (error) {
      this.eventLog.push({
        type: "rollback",
        taskId: input.taskId,
        actorId: actor.id,
        timestamp: now.toISOString(),
        detail: error instanceof Error ? error.message : "Remote sync failed",
      });
      throw error;
    }
  }
}`
  ),
  makeFile(
    "src/__tests__/board.test.ts",
    "typescript",
    `import { describe, expect, it } from "vitest";
import { TaskStore } from "../store/taskStore";
import {
  CyclicDependencyError,
  resolveTopologicalOrder,
} from "../services/dependencyResolver";
import { PermissionDeniedError } from "../services/permissionGuard";
import { BoardController } from "../controllers/boardController";
import type { BoardMember, Task } from "../types";

const admin: BoardMember = { id: "u-admin", name: "Ada", role: "admin" };
const editor: BoardMember = { id: "u-editor", name: "Lin", role: "editor" };
const viewer: BoardMember = { id: "u-viewer", name: "Sam", role: "viewer" };

function seedTasks(): Task[] {
  return [
    {
      id: "schema",
      title: "Define DB schema",
      status: "ready",
      assigneeId: editor.id,
      dependsOn: [],
      locked: false,
      version: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "api",
      title: "Implement REST handlers",
      status: "backlog",
      assigneeId: editor.id,
      dependsOn: ["schema"],
      locked: false,
      version: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "ui",
      title: "Connect board UI",
      status: "backlog",
      assigneeId: admin.id,
      dependsOn: ["api"],
      locked: false,
      version: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ];
}

describe("SyncBoard dependency resolver", () => {
  it("computes deterministic topological order", () => {
    expect(resolveTopologicalOrder(seedTasks())).toEqual(["schema", "api", "ui"]);
  });

  it("rejects cyclic dependency links", async () => {
    const store = new TaskStore(seedTasks());
    const controller = new BoardController(store);

    await expect(controller.linkDependency(admin, "schema", "ui")).rejects.toThrow(
      CyclicDependencyError
    );
  });
});

describe("SyncBoard optimistic updates & permissions", () => {
  it("rolls back optimistic state when remote sync fails", async () => {
    const store = new TaskStore(seedTasks());
    const controller = new BoardController(store, {
      async persistTask() {
        throw new Error("Upstream 503");
      },
    });

    await expect(
      controller.moveTask(editor, {
        taskId: "schema",
        targetStatus: "in_progress",
        expectedVersion: 1,
      })
    ).rejects.toThrow("Upstream 503");

    const task = store.getTask("schema");
    expect(task?.status).toBe("ready");
    expect(task?.version).toBe(1);
    expect(controller.getEvents().some((e) => e.type === "rollback")).toBe(true);
  });

  it("enforces role permissions and prevents viewer mutations", async () => {
    const store = new TaskStore(seedTasks());
    const controller = new BoardController(store);

    await expect(
      controller.moveTask(viewer, {
        taskId: "schema",
        targetStatus: "in_progress",
        expectedVersion: 1,
      })
    ).rejects.toThrow(PermissionDeniedError);
  });
});`
  ),
];

export const SAMPLE_REPOS: Repository[] = [
  {
    id: "pulsepay-checkout",
    name: "PulsePay Checkout Engine",
    source: "sample",
    description:
      "Multi-currency cart pricing with banker's rounding, stackable promo rules, regional tax bases, and idempotent payment authorization.",
    domainTag: "FinTech",
    techTags: ["TypeScript", "Payments", "Vitest"],
    defaultBranch: "main",
    files: PULSEPAY_FILES,
    defaultTargetPaths: [
      "src/services/discountEngine.ts",
      "src/services/cartCalculator.ts",
      "src/services/checkoutController.ts",
    ],
  },
  {
    id: "syncboard-pipeline",
    name: "SyncBoard Task Pipeline",
    source: "sample",
    description:
      "Real-time workflow DAG with Kahn topological sorting, cycle detection, optimistic concurrency rollback, and RBAC transition guards.",
    domainTag: "Real-Time Workflow",
    techTags: ["TypeScript", "DAG", "RBAC"],
    defaultBranch: "main",
    files: SYNCBOARD_FILES,
    defaultTargetPaths: [
      "src/store/taskStore.ts",
      "src/services/dependencyResolver.ts",
      "src/controllers/boardController.ts",
    ],
  },
];
