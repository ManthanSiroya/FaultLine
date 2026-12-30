import type { OptimalFileRef, RepoFile } from "@/types/assessment";

const PULSEPAY_OPTIMAL_DISCOUNT_ENGINE = `import type { AppliedDiscount, CartItem, PromoCode } from "../types";
import { applyPercentage, assertCents } from "../utils/currency";

export interface DiscountEvaluation {
  applied: AppliedDiscount[];
  rejected: Array<{ code: string; reason: string }>;
  totalDiscountCents: number;
}

function calculateSubtotalCents(items: readonly CartItem[]): number {
  return items.reduce((sum, item) => {
    const unitCents = assertCents(item.unitPriceCents, "unitPriceCents");
    if (unitCents < 0) {
      throw new RangeError(\`Negative unit price for SKU \${item.sku}\`);
    }
    return sum + unitCents * item.quantity;
  }, 0);
}

/**
 * Pure helper computing the subtotal eligible for a promo after category exclusions.
 */
function calculateEligibleSubtotal(
  items: readonly CartItem[],
  excludedCategories: ReadonlySet<CartItem["category"]>
): number {
  return items.reduce((sum, item) => {
    if (excludedCategories.has(item.category)) return sum;
    return sum + assertCents(item.unitPriceCents, "unitPriceCents") * item.quantity;
  }, 0);
}

function computePromoAmountCents(promo: PromoCode, effectiveBaseCents: number): number {
  if (effectiveBaseCents <= 0) return 0;

  let rawCents = 0;
  switch (promo.type) {
    case "percentage":
      rawCents = applyPercentage(effectiveBaseCents, promo.value);
      break;
    case "fixed":
      rawCents = assertCents(promo.value, "promo.value");
      break;
    case "tiered_percentage": {
      const bestTier = [...(promo.tiers ?? [])]
        .sort((a, b) => b.minSubtotalCents - a.minSubtotalCents)
        .find((tier) => effectiveBaseCents >= tier.minSubtotalCents);
      rawCents = bestTier ? applyPercentage(effectiveBaseCents, bestTier.percentage) : 0;
      break;
    }
  }

  const capped =
    promo.maxDiscountCents !== undefined
      ? Math.min(rawCents, assertCents(promo.maxDiscountCents, "maxDiscountCents"))
      : rawCents;

  return Math.max(0, Math.min(capped, effectiveBaseCents));
}

function isPromoExpired(promo: PromoCode, nowMs: number): boolean {
  if (!promo.expiresAt) return false;
  const expiryMs = Date.parse(promo.expiresAt);
  return Number.isFinite(expiryMs) && expiryMs < nowMs;
}

/**
 * Deduplicates and orders candidate promos deterministically without mutating input arrays.
 */
function normalizePromoQueue(
  promoCodes: readonly PromoCode[]
): { ordered: PromoCode[]; rejected: Array<{ code: string; reason: string }> } {
  const seen = new Set<string>();
  const unique: PromoCode[] = [];
  const rejected: Array<{ code: string; reason: string }> = [];

  for (const promo of promoCodes) {
    const key = promo.code.trim().toUpperCase();
    if (!key) {
      rejected.push({ code: promo.code, reason: "Empty promo code" });
      continue;
    }
    if (seen.has(key)) {
      rejected.push({ code: promo.code, reason: "Duplicate promo code ignored" });
      continue;
    }
    seen.add(key);
    unique.push(promo);
  }

  const ordered = unique.sort((a, b) =>
    b.priority !== a.priority ? b.priority - a.priority : a.code.localeCompare(b.code)
  );
  return { ordered, rejected };
}

/**
 * Evaluates promo codes against an immutable running balance with strict category
 * exclusion filtering, exclusivity enforcement, and integer-cent safety invariants.
 */
export function evaluateDiscounts(
  items: CartItem[],
  promoCodes: PromoCode[],
  now: Date = new Date()
): DiscountEvaluation {
  const subtotalCents = calculateSubtotalCents(items);
  const { ordered, rejected } = normalizePromoQueue(promoCodes);
  const nowMs = now.getTime();

  const applied: AppliedDiscount[] = [];
  let remainingBalanceCents = subtotalCents;
  let exclusiveApplied = false;

  for (const promo of ordered) {
    if (isPromoExpired(promo, nowMs)) {
      rejected.push({ code: promo.code, reason: "Promo code has expired" });
      continue;
    }
    if (exclusiveApplied) {
      rejected.push({ code: promo.code, reason: "Cannot stack with an exclusive promo code" });
      continue;
    }
    if (!promo.stackable && applied.length > 0) {
      rejected.push({
        code: promo.code,
        reason: "Non-stackable code cannot be combined with active discounts",
      });
      continue;
    }

    const excluded = new Set(promo.excludedCategories ?? []);
    const eligibleSubtotalCents = calculateEligibleSubtotal(items, excluded);
    if (promo.minSubtotalCents !== undefined && eligibleSubtotalCents < promo.minSubtotalCents) {
      rejected.push({
        code: promo.code,
        reason: \`Requires minimum eligible subtotal of \${promo.minSubtotalCents} cents\`,
      });
      continue;
    }

    // Compound strictly against the lower of eligible subtotal and remaining balance
    const effectiveBaseCents = Math.min(eligibleSubtotalCents, remainingBalanceCents);
    const amountCents = computePromoAmountCents(promo, effectiveBaseCents);
    if (amountCents <= 0) {
      rejected.push({ code: promo.code, reason: "Promo code yields no eligible discount" });
      continue;
    }

    applied.push({
      code: promo.code,
      amountCents,
      reason: promo.stackable ? "Stackable discount applied" : "Exclusive discount applied",
    });
    remainingBalanceCents = Math.max(0, remainingBalanceCents - amountCents);
    if (!promo.stackable) exclusiveApplied = true;
  }

  const totalDiscountCents = Math.min(
    applied.reduce((sum, entry) => sum + entry.amountCents, 0),
    subtotalCents
  );

  return { applied, rejected, totalDiscountCents };
}
`;

const PULSEPAY_OPTIMAL_CART_CALCULATOR = `import type {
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

const TAX_RATE_BY_REGION_BPS: Readonly<Record<string, number>> = {
  "US-CA": 825,
  "US-NY": 888,
  "US-TX": 625,
  "US-OR": 0,
  "GB-LDN": 2000,
  "DE-BE": 1900,
};

const DEFAULT_COUNTRY_TAX_BPS: Readonly<Record<string, number>> = {
  US: 700,
  GB: 2000,
  DE: 1900,
  FR: 2000,
};

export interface CalculateCartInput {
  currency: CurrencyCode;
  items: CartItem[];
  promoCodes: PromoCode[];
  address: ShippingAddress;
  expressShipping?: boolean;
  now?: Date;
}

function validateCartItems(items: readonly CartItem[]): number[] {
  if (items.length === 0) {
    throw new Error("Cannot calculate totals for an empty cart");
  }

  return items.map((item) => {
    const unitPrice = assertCents(item.unitPriceCents, \`item[\${item.sku}].unitPriceCents\`);
    if (unitPrice < 0) {
      throw new RangeError(\`Unit price cannot be negative for SKU \${item.sku}\`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new RangeError(\`Quantity must be a positive integer for SKU \${item.sku}\`);
    }
    return unitPrice * item.quantity;
  });
}

export function resolveTaxRateBps(address: ShippingAddress): number {
  const country = address.country.trim().toUpperCase();
  const region = address.region.trim().toUpperCase();
  const regionKey = \`\${country}-\${region}\`;
  if (regionKey in TAX_RATE_BY_REGION_BPS) {
    return TAX_RATE_BY_REGION_BPS[regionKey];
  }
  return DEFAULT_COUNTRY_TAX_BPS[country] ?? 0;
}

export function calculateShippingCents(
  netSubtotalCents: number,
  expressShipping = false
): number {
  const safeSubtotal = assertCents(netSubtotalCents, "netSubtotalCents");
  if (safeSubtotal <= 0) return 0;
  if (expressShipping) return EXPRESS_SHIPPING_CENTS;
  return safeSubtotal >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : STANDARD_SHIPPING_CENTS;
}

function computeTaxableBaseCents(
  items: readonly CartItem[],
  itemAllocations: ReadonlyArray<{ itemId: string; netCents: number }>
): number {
  return items.reduce((sum, item, idx) => {
    if (!item.taxable) return sum;
    return sum + assertCents(itemAllocations[idx].netCents, \`allocation[\${item.id}]\`);
  }, 0);
}

/**
 * Pure checkout totals pipeline with validated integer-cent inputs, largest-remainder
 * discount allocation, and invariant assertions preventing tax/subtotal drift.
 */
export function calculateCartTotals(input: CalculateCartInput): CartTotals {
  const { currency, items, promoCodes, address, expressShipping = false, now } = input;
  const lineSubtotals = validateCartItems(items);
  const subtotalCents = lineSubtotals.reduce((sum, value) => sum + value, 0);

  const discounts = evaluateDiscounts(items, promoCodes, now);
  const allocatedDiscounts = allocateCents(discounts.totalDiscountCents, lineSubtotals);

  const itemAllocations = items.map((item, idx) => ({
    itemId: item.id,
    netCents: Math.max(0, lineSubtotals[idx] - allocatedDiscounts[idx]),
  }));

  const netSubtotalCents = Math.max(0, subtotalCents - discounts.totalDiscountCents);
  const taxableBaseCents = computeTaxableBaseCents(items, itemAllocations);
  const rateBps = resolveTaxRateBps(address);
  const taxCents = applyBasisPoints(taxableBaseCents, rateBps);
  const shippingCents = calculateShippingCents(netSubtotalCents, expressShipping);
  const grandTotalCents = assertCents(
    netSubtotalCents + shippingCents + taxCents,
    "grandTotalCents"
  );

  return {
    currency,
    subtotalCents,
    discountTotalCents: discounts.totalDiscountCents,
    appliedDiscounts: discounts.applied,
    rejectedCodes: discounts.rejected,
    shippingCents,
    tax: {
      rateBps,
      taxableBaseCents,
      taxCents,
    },
    grandTotalCents,
    itemAllocations,
  };
}
`;

const SYNCBOARD_OPTIMAL_DEPENDENCY_RESOLVER = `import type { DependencyCycleResult, Task } from "../types";

export class CyclicDependencyError extends Error {
  constructor(public readonly cyclePath: string[]) {
    super(\`Cyclic task dependency detected: \${cyclePath.join(" -> ")}\`);
    this.name = "CyclicDependencyError";
  }
}

const VisitState = {
  Unvisited: 0,
  Active: 1,
  Completed: 2,
} as const;

type VisitStateValue = (typeof VisitState)[keyof typeof VisitState];

function indexTasksById(tasks: readonly Task[]): Map<string, Task> {
  return new Map(tasks.map((task) => [task.id, task]));
}

/**
 * Three-color DFS detecting any direct or transitive back-edge cycle on the active stack.
 */
export function detectCycle(tasks: Task[]): DependencyCycleResult {
  const byId = indexTasksById(tasks);
  const state = new Map<string, VisitStateValue>();
  const activeStack: string[] = [];

  function visit(nodeId: string): string[] | null {
    state.set(nodeId, VisitState.Active);
    activeStack.push(nodeId);

    const task = byId.get(nodeId);
    for (const depId of task?.dependsOn ?? []) {
      if (!byId.has(depId)) continue;
      const depState = state.get(depId) ?? VisitState.Unvisited;

      if (depState === VisitState.Active) {
        const cycleStart = activeStack.indexOf(depId);
        return [...activeStack.slice(cycleStart), depId];
      }
      if (depState === VisitState.Unvisited) {
        const found = visit(depId);
        if (found) return found;
      }
    }

    activeStack.pop();
    state.set(nodeId, VisitState.Completed);
    return null;
  }

  for (const task of tasks) {
    if ((state.get(task.id) ?? VisitState.Unvisited) === VisitState.Unvisited) {
      const cycle = visit(task.id);
      if (cycle) {
        return { hasCycle: true, cyclePath: cycle };
      }
    }
  }

  return { hasCycle: false, cyclePath: [] };
}

/**
 * Deterministic Kahn topological ordering enforcing acyclic prerequisite graphs.
 */
export function resolveTopologicalOrder(tasks: Task[]): string[] {
  const cycle = detectCycle(tasks);
  if (cycle.hasCycle) {
    throw new CyclicDependencyError(cycle.cyclePath);
  }

  const byId = indexTasksById(tasks);
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const task of tasks) {
    inDegree.set(task.id, 0);
    dependents.set(task.id, []);
  }

  for (const task of tasks) {
    const uniquePrereqs = new Set(task.dependsOn);
    for (const prereqId of uniquePrereqs) {
      if (!byId.has(prereqId)) continue;
      inDegree.set(task.id, (inDegree.get(task.id) ?? 0) + 1);
      dependents.get(prereqId)?.push(task.id);
    }
  }

  const readyQueue = tasks
    .filter((t) => (inDegree.get(t.id) ?? 0) === 0)
    .map((t) => t.id)
    .sort();

  const order: string[] = [];
  while (readyQueue.length > 0) {
    const current = readyQueue.shift()!;
    order.push(current);

    for (const nextId of dependents.get(current) ?? []) {
      const remaining = (inDegree.get(nextId) ?? 0) - 1;
      inDegree.set(nextId, remaining);
      if (remaining === 0) {
        readyQueue.push(nextId);
        readyQueue.sort();
      }
    }
  }

  if (order.length !== tasks.length) {
    throw new CyclicDependencyError(tasks.map((t) => t.id));
  }
  return order;
}

/**
 * Collects all transitive incomplete prerequisites for a task in deterministic order.
 */
export function getUnresolvedBlockers(tasks: Task[], taskId: string): Task[] {
  const byId = indexTasksById(tasks);
  if (!byId.has(taskId)) return [];

  const visited = new Set<string>([taskId]);
  const blockers: Task[] = [];

  function walk(id: string): void {
    const node = byId.get(id);
    if (!node) return;
    for (const depId of node.dependsOn) {
      if (visited.has(depId)) continue;
      visited.add(depId);
      const dep = byId.get(depId);
      if (!dep) continue;
      if (dep.status !== "done") blockers.push(dep);
      walk(depId);
    }
  }

  walk(taskId);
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
  const projected = tasks.map((task) =>
    task.id === taskId && !task.dependsOn.includes(prerequisiteId)
      ? { ...task, dependsOn: [...task.dependsOn, prerequisiteId] }
      : task
  );
  return detectCycle(projected);
}
`;

const SYNCBOARD_OPTIMAL_BOARD_CONTROLLER = `import type { BoardEvent, BoardMember, MoveTaskInput, Task, TaskStatus } from "../types";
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

const GATED_EXECUTION_STATUSES: ReadonlySet<TaskStatus> = new Set([
  "in_progress",
  "done",
]);

/**
 * Coordinates RBAC authorization, acyclic DAG invariants, blocker enforcement,
 * and optimistic concurrency rollback with structured audit events.
 */
export class BoardController {
  private readonly eventLog: BoardEvent[] = [];

  constructor(
    private readonly store: TaskStore,
    private readonly syncAdapter?: BoardSyncAdapter
  ) {}

  private recordEvent(
    type: BoardEvent["type"],
    taskId: string,
    actorId: string,
    now: Date,
    detail: string
  ): void {
    this.eventLog.push({
      type,
      taskId,
      actorId,
      timestamp: now.toISOString(),
      detail,
    });
  }

  private assertNoUnresolvedBlockers(taskId: string, targetStatus: TaskStatus): void {
    if (!GATED_EXECUTION_STATUSES.has(targetStatus)) return;
    const blockers = getUnresolvedBlockers(this.store.listTasks(), taskId);
    if (blockers.length > 0) {
      throw new BlockedTaskError(
        taskId,
        blockers.map((blocker) => blocker.id)
      );
    }
  }

  getEvents(): BoardEvent[] {
    return this.eventLog.map((entry) => ({ ...entry }));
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

    const sanitizedTitle = input.title.trim();
    if (!sanitizedTitle) {
      throw new RangeError("Task title cannot be empty");
    }

    const nextTask: Task = {
      id: input.id,
      title: sanitizedTitle,
      status: "backlog",
      assigneeId: input.assigneeId ?? null,
      dependsOn: Array.from(new Set(input.dependsOn ?? [])),
      locked: false,
      version: 1,
      updatedAt: now.toISOString(),
    };

    resolveTopologicalOrder([...this.store.listTasks(), nextTask]);
    const saved = this.store.upsertTask(nextTask);
    this.recordEvent("task_created", saved.id, actor.id, now, \`Created "\${saved.title}"\`);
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
    const cycleCheck = canAddDependency(this.store.listTasks(), taskId, prerequisiteId);
    if (cycleCheck.hasCycle) {
      throw new CyclicDependencyError(cycleCheck.cyclePath);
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

    this.recordEvent(
      "dependency_added",
      taskId,
      actor.id,
      now,
      \`Linked prerequisite "\${prerequisiteId}"\`
    );
    return updated;
  }

  async moveTask(
    actor: BoardMember,
    input: MoveTaskInput,
    now: Date = new Date()
  ): Promise<Task> {
    const task = this.store.getTask(input.taskId);
    if (!task) throw new Error(\`Task "\${input.taskId}" not found\`);

    // Forward targetStatus so both transition state-machine and assignee-only guards execute
    assertCanPerform(actor, "task:move", task, input.targetStatus);
    this.assertNoUnresolvedBlockers(input.taskId, input.targetStatus);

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

      this.recordEvent(
        "task_moved",
        moved.id,
        actor.id,
        now,
        \`\${task.status} -> \${input.targetStatus}\`
      );
      return moved;
    } catch (error) {
      this.recordEvent(
        "rollback",
        input.taskId,
        actor.id,
        now,
        error instanceof Error ? error.message : "Remote sync failed"
      );
      throw error;
    }
  }
}
`;

export function getOptimalReferences(
  repositoryId: string,
  mutatedPaths: string[],
  originalFiles: RepoFile[]
): OptimalFileRef[] {
  if (repositoryId === "pulsepay-checkout") {
    const refs: Record<string, OptimalFileRef> = {
      "src/services/discountEngine.ts": {
        path: "src/services/discountEngine.ts",
        content: PULSEPAY_OPTIMAL_DISCOUNT_ENGINE,
        rationale:
          "Decomposes normalization, category exclusion, and promo math into pure helpers with explicit non-negative remaining-balance clamping and zero input mutation.",
      },
      "src/services/cartCalculator.ts": {
        path: "src/services/cartCalculator.ts",
        content: PULSEPAY_OPTIMAL_CART_CALCULATOR,
        rationale:
          "Isolates item validation and taxable-base aggregation behind explicit integer-cent guards so tax always uses post-discount net line allocations.",
      },
    };

    const selected = mutatedPaths.map((p) => refs[p]).filter(Boolean);
    if (selected.length > 0) return selected;
    return Object.values(refs);
  }

  if (repositoryId === "syncboard-pipeline") {
    const refs: Record<string, OptimalFileRef> = {
      "src/services/dependencyResolver.ts": {
        path: "src/services/dependencyResolver.ts",
        content: SYNCBOARD_OPTIMAL_DEPENDENCY_RESOLVER,
        rationale:
          "Uses a typed three-color VisitState enum, deduplicates prerequisite edges during in-degree setup, and guards topological output length against unexpected cycles.",
      },
      "src/controllers/boardController.ts": {
        path: "src/controllers/boardController.ts",
        content: SYNCBOARD_OPTIMAL_BOARD_CONTROLLER,
        rationale:
          "Centralizes execution-status blocker gating in a typed set, forwards targetStatus into RBAC checks, validates non-empty titles, and returns cloned audit events.",
      },
    };

    const selected = mutatedPaths.map((p) => refs[p]).filter(Boolean);
    if (selected.length > 0) return selected;
    return Object.values(refs);
  }

  // Custom GitHub repo fallback: use clean original files annotated with rationale
  const origByPath = new Map(originalFiles.map((f) => [f.path, f]));
  return mutatedPaths
    .map((path) => {
      const orig = origByPath.get(path);
      if (!orig) return null;
      return {
        path,
        content: orig.content,
        rationale:
          "Clean baseline reference (switch to Live AI Evaluator for custom synthesized best-practice refactoring on imported GitHub repositories).",
      };
    })
    .filter((entry): entry is OptimalFileRef => entry !== null);
}
