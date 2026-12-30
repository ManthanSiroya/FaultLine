import {
  computePrimaryLanguage,
  countLines,
  isCodeSourceFile,
  isJsTsAssessment,
  isTestFilePath,
} from "@/lib/utils";
import type {
  BugConfig,
  InjectedAssessment,
  RepoFile,
  Repository,
} from "@/types/assessment";

function cloneFiles(files: RepoFile[]): RepoFile[] {
  return files.map((file) => ({ ...file }));
}

function replaceOrThrow(
  source: string,
  target: string,
  replacement: string,
  label: string
): string {
  if (!source.includes(target)) {
    throw new Error(`Demo scenario patch target not found for ${label}`);
  }
  return source.replace(target, replacement);
}

function applyFileMutations(
  originalFiles: RepoFile[],
  mutations: Record<string, (content: string) => string>
): { buggyFiles: RepoFile[]; mutatedPaths: string[] } {
  const mutatedPaths: string[] = [];
  const buggyFiles = originalFiles.map((file) => {
    const patch = mutations[file.path];
    if (!patch) return { ...file };
    const nextContent = patch(file.content);
    mutatedPaths.push(file.path);
    return {
      ...file,
      content: nextContent,
      lineCount: countLines(nextContent.trimEnd()),
    };
  });
  return { buggyFiles, mutatedPaths };
}

const PULSEPAY_HIDDEN_TEST = `import { describe, expect, it } from "vitest";
import { evaluateDiscounts } from "../services/discountEngine";
import { calculateCartTotals } from "../services/cartCalculator";
import type { CartItem, PromoCode } from "../types";

const mixedCart: CartItem[] = [
  {
    id: "sku-sw",
    sku: "SUITE-PRO",
    name: "Pro Suite Annual",
    category: "software",
    unitPriceCents: 10000,
    quantity: 1,
    taxable: true,
  },
  {
    id: "sku-gc",
    sku: "GIFT-100",
    name: "Digital Gift Card",
    category: "gift_card",
    unitPriceCents: 10000,
    quantity: 1,
    taxable: false,
  },
];

describe("PulsePay hidden verification — discount exclusions & tax base", () => {
  it("excludes gift_card line items when evaluating category-restricted percentage promos", () => {
    const promos: PromoCode[] = [
      {
        code: "SW20",
        type: "percentage",
        value: 20,
        stackable: true,
        priority: 10,
        excludedCategories: ["gift_card"],
      },
    ];

    const evaluation = evaluateDiscounts(mixedCart, promos, new Date("2026-01-15"));
    expect(evaluation.totalDiscountCents).toBe(2000);
    expect(evaluation.applied[0].amountCents).toBe(2000);
  });

  it("applies cumulative stackable discounts against the remaining balance instead of full subtotal", () => {
    const promos: PromoCode[] = [
      {
        code: "HALF",
        type: "percentage",
        value: 50,
        stackable: true,
        priority: 20,
      },
      {
        code: "EXTRA20",
        type: "percentage",
        value: 20,
        stackable: true,
        priority: 10,
      },
    ];

    const softwareOnly: CartItem[] = [mixedCart[0]];
    const evaluation = evaluateDiscounts(softwareOnly, promos, new Date("2026-01-15"));
    expect(evaluation.applied).toHaveLength(2);
    expect(evaluation.applied[0].amountCents).toBe(5000);
    expect(evaluation.applied[1].amountCents).toBe(1000);
    expect(evaluation.totalDiscountCents).toBe(6000);
  });

  it("assesses regional sales tax strictly on discounted taxable line items", () => {
    const promos: PromoCode[] = [
      {
        code: "SAVE10",
        type: "percentage",
        value: 10,
        stackable: true,
        priority: 1,
      },
    ];

    const totals = calculateCartTotals({
      currency: "USD",
      items: [mixedCart[0]],
      promoCodes: promos,
      address: { country: "US", region: "CA", postalCode: "94107" },
      now: new Date("2026-01-15"),
    });

    expect(totals.discountTotalCents).toBe(1000);
    expect(totals.tax.taxableBaseCents).toBe(9000);
    expect(totals.tax.taxCents).toBe(742);
    expect(totals.grandTotalCents).toBe(9000 + 795 + 742);
  });

  it("preserves net line allocations inside mixed taxable/non-taxable tax calculations", () => {
    const promos: PromoCode[] = [
      {
        code: "SW10",
        type: "percentage",
        value: 10,
        stackable: true,
        priority: 1,
        excludedCategories: ["gift_card"],
      },
    ];

    const totals = calculateCartTotals({
      currency: "USD",
      items: mixedCart,
      promoCodes: promos,
      address: { country: "US", region: "CA", postalCode: "94107" },
      now: new Date("2026-01-15"),
    });

    expect(totals.discountTotalCents).toBe(1000);
    expect(totals.tax.taxableBaseCents).toBe(9500);
    expect(totals.tax.taxCents).toBe(784);
  });
});
`;

const SYNCBOARD_HIDDEN_TEST = `import { describe, expect, it } from "vitest";
import { TaskStore } from "../store/taskStore";
import {
  CyclicDependencyError,
  detectCycle,
  resolveTopologicalOrder,
} from "../services/dependencyResolver";
import { PermissionDeniedError } from "../services/permissionGuard";
import { BlockedTaskError, BoardController } from "../controllers/boardController";
import type { BoardMember, Task } from "../types";

const admin: BoardMember = { id: "u-admin", name: "Ada", role: "admin" };
const editor: BoardMember = { id: "u-editor", name: "Lin", role: "editor" };
const peerEditor: BoardMember = { id: "u-peer", name: "Kai", role: "editor" };

function buildChain(): Task[] {
  return [
    {
      id: "spec",
      title: "Finalize spec",
      status: "ready",
      assigneeId: editor.id,
      dependsOn: [],
      locked: false,
      version: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "backend",
      title: "Build API",
      status: "ready",
      assigneeId: editor.id,
      dependsOn: ["spec"],
      locked: false,
      version: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "frontend",
      title: "Ship UI",
      status: "review",
      assigneeId: editor.id,
      dependsOn: ["backend"],
      locked: false,
      version: 1,
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ];
}

describe("SyncBoard hidden verification — multi-hop cycles & move guards", () => {
  it("detects multi-hop dependency cycles across three tasks", () => {
    const cyclic = buildChain().map((task) =>
      task.id === "spec" ? { ...task, dependsOn: ["frontend"] } : task
    );
    const result = detectCycle(cyclic);
    expect(result.hasCycle).toBe(true);
    expect(result.cyclePath.length).toBeGreaterThanOrEqual(3);
    expect(() => resolveTopologicalOrder(cyclic)).toThrow(CyclicDependencyError);
  });

  it("rejects linking a prerequisite that creates a transitive cycle", async () => {
    const store = new TaskStore(buildChain());
    const controller = new BoardController(store);

    await expect(controller.linkDependency(admin, "spec", "frontend")).rejects.toThrow(
      CyclicDependencyError
    );
    expect(store.getTask("spec")?.dependsOn).toEqual([]);
  });

  it("blocks moving a task to in_progress while prerequisite tasks remain incomplete", async () => {
    const store = new TaskStore(buildChain());
    const controller = new BoardController(store);

    await expect(
      controller.moveTask(editor, {
        taskId: "backend",
        targetStatus: "in_progress",
        expectedVersion: 1,
      })
    ).rejects.toThrow(BlockedTaskError);
    expect(store.getTask("backend")?.status).toBe("ready");
  });

  it("enforces status transition rules and assignee-only done permissions for editors", async () => {
    const store = new TaskStore(buildChain());
    const controller = new BoardController(store);

    await expect(
      controller.moveTask(editor, {
        taskId: "spec",
        targetStatus: "done",
        expectedVersion: 1,
      })
    ).rejects.toThrow(PermissionDeniedError);

    await expect(
      controller.moveTask(peerEditor, {
        taskId: "frontend",
        targetStatus: "done",
        expectedVersion: 1,
      })
    ).rejects.toThrow(PermissionDeniedError);
  });
});
`;

function buildPulsePayDemo(repository: Repository): InjectedAssessment {
  const originalFiles = cloneFiles(repository.files);

  const { buggyFiles, mutatedPaths } = applyFileMutations(originalFiles, {
    "src/services/discountEngine.ts": (content) => {
      let next = replaceOrThrow(
        content,
        `    if (excluded.has(item.category)) return sum;`,
        `    if (promo.excludedCategories && excluded.size === 0) return sum;`,
        "discountEngine excluded category filter"
      );
      next = replaceOrThrow(
        next,
        `    const effectiveBase = Math.min(eligibleSubtotal, runningRemainingCents);`,
        `    const effectiveBase = Math.max(eligibleSubtotal, subtotalCents - runningRemainingCents === 0 ? eligibleSubtotal : subtotalCents);`,
        "discountEngine running remaining base"
      );
      return next;
    },
    "src/services/cartCalculator.ts": (content) =>
      replaceOrThrow(
        content,
        `  const taxableBaseCents = items.reduce((sum, item, idx) => {
    return item.taxable ? sum + itemAllocations[idx].netCents : sum;
  }, 0);`,
        `  const taxableBaseCents = items.reduce((sum, item, idx) => {
    return item.taxable ? sum + lineSubtotals[idx] : sum;
  }, 0);`,
        "cartCalculator taxable base allocation"
      ),
  });

  return {
    id: `demo-pulsepay-${Date.now()}`,
    createdAt: new Date().toISOString(),
    repositoryId: repository.id,
    sourceMode: "demo",
    executionMode: "vitest_worker",
    primaryLanguage: "typescript",
    originalFiles,
    buggyFiles,
    mutatedPaths,
    ticket: {
      id: "PAY-418",
      title: "Over-discounted carts and inflated sales tax on stacked promo checkouts",
      severity: "P1 Critical",
      reportedBy: "Revenue Ops · Billing Telemetry",
      environment: "Production (checkout-api v1.4.0 · Node 20)",
      summary:
        "Enterprise buyers checking out with software subscriptions alongside digital gift cards are receiving inflated promotional discounts and higher-than-expected regional tax charges. Finance flagged discrepancies between order receipts, net line allocations, and California sales tax filings whenever two stackable promos are applied together.",
      reproductionSteps: [
        "Create a cart containing one taxable software line item ($100.00) and one non-taxable gift_card item ($100.00).",
        "Apply a stackable percentage promo code with excludedCategories: [\"gift_card\"].",
        "Add a second stackable percentage promo code with lower priority and compute totals for address US-CA (8.25%).",
        "Inspect discountTotalCents, tax.taxableBaseCents, and tax.taxCents on the returned CartTotals object.",
      ],
      expectedBehavior:
        "Excluded categories never contribute to a promo's eligible base, sequential stackable promos compound against the remaining cart balance, and regional sales tax is assessed strictly on post-discount taxable line allocations.",
      actualBehavior:
        "Excluded gift cards are counted toward percentage promo discounts, stacked percentage promos recalculate against the full cart subtotal instead of the remaining balance, and tax is calculated against pre-discount line subtotals.",
      acceptanceCriteria: [
        "Percentage promos honor excludedCategories without deducting value for excluded items.",
        "Second and subsequent stackable promos compute against the remaining discounted balance.",
        "tax.taxableBaseCents reflects net post-discount allocations for taxable items only.",
        "All visible checkout unit tests and hidden pricing verification assertions pass.",
      ],
      progressiveHints: [
        "Trace how promo discount totals flow from discount evaluation into regional tax computation when mixed categories are present in the cart.",
        "Check both category exclusion filtering and how the effective base is computed across iterations in src/services/discountEngine.ts.",
        "In src/services/cartCalculator.ts, compare the array summed into taxableBaseCents against the discounted net allocations already computed right above it.",
      ],
    },
    hiddenTest: {
      path: "src/__tests__/hidden_checkout_verify.test.ts",
      content: PULSEPAY_HIDDEN_TEST,
    },
    bugManifest: [
      {
        id: "pay-bug-1",
        title: "Category exclusions ignored & stale base during promo stacking",
        category: "business_logic",
        affectedFiles: ["src/services/discountEngine.ts"],
        rootCause:
          "getEligibleSubtotal bypasses excluded.has(item.category) with a dead size===0 guard, and evaluateDiscounts expands effectiveBase back to full subtotalCents after the first promo is applied.",
        intendedOriginalBehavior:
          "Skip items whose category is in promo.excludedCategories and bound effectiveBase by Math.min(eligibleSubtotal, runningRemainingCents).",
        optimalSolutionNotes:
          "Restore `if (excluded.has(item.category)) return sum;` and `const effectiveBase = Math.min(eligibleSubtotal, runningRemainingCents);`.",
      },
      {
        id: "pay-bug-2",
        title: "Sales tax assessed on pre-discount line subtotals",
        category: "business_logic",
        affectedFiles: ["src/services/cartCalculator.ts"],
        rootCause:
          "taxableBaseCents sums raw lineSubtotals[idx] instead of post-discount itemAllocations[idx].netCents.",
        intendedOriginalBehavior:
          "Taxable base must sum allocated net cents for taxable line items so discounts reduce tax proportionally.",
        optimalSolutionNotes:
          "Replace `lineSubtotals[idx]` with `itemAllocations[idx].netCents` when reducing taxableBaseCents.",
      },
    ],
  };
}

function buildSyncBoardDemo(repository: Repository): InjectedAssessment {
  const originalFiles = cloneFiles(repository.files);

  const { buggyFiles, mutatedPaths } = applyFileMutations(originalFiles, {
    "src/services/dependencyResolver.ts": (content) =>
      replaceOrThrow(
        content,
        `      if (state === GRAY) {
        const startIndex = stack.indexOf(depId);
        return [...stack.slice(startIndex), depId];
      }`,
        `      if (state === GRAY && depId === nodeId) {
        return [nodeId, depId];
      }`,
        "dependencyResolver multi-hop cycle check"
      ),
    "src/controllers/boardController.ts": (content) => {
      let next = replaceOrThrow(
        content,
        `    assertCanPerform(actor, "task:move", task, input.targetStatus);`,
        `    assertCanPerform(actor, "task:move", task);`,
        "boardController targetStatus guard forwarding"
      );
      next = replaceOrThrow(
        next,
        `    if (input.targetStatus === "in_progress" || input.targetStatus === "done") {`,
        `    if (input.targetStatus === "done") {`,
        "boardController blocker check for in_progress"
      );
      return next;
    },
  });

  return {
    id: `demo-syncboard-${Date.now()}`,
    createdAt: new Date().toISOString(),
    repositoryId: repository.id,
    sourceMode: "demo",
    executionMode: "vitest_worker",
    primaryLanguage: "typescript",
    originalFiles,
    buggyFiles,
    mutatedPaths,
    ticket: {
      id: "SYNC-209",
      title: "Circular dependency links accepted and blocked tasks moved to in_progress",
      severity: "P1 Critical",
      reportedBy: "Workflow Platform · On-Call Rotation",
      environment: "Staging & Canary (syncboard-engine v2.1.0)",
      summary:
        "Workspace planners reported two correlated integrity regressions during sprint triage: linking a root task to a downstream task silently succeeds and corrupts execution ordering, while editors are able to move blocked or non-assigned tasks across disallowed statuses without encountering guard errors.",
      reproductionSteps: [
        "Seed a linear dependency chain: spec -> backend -> frontend.",
        "Call controller.linkDependency(admin, \"spec\", \"frontend\") and observe no CyclicDependencyError is thrown.",
        "Call controller.moveTask(editor, { taskId: \"backend\", targetStatus: \"in_progress\", expectedVersion: 1 }) while \"spec\" is still ready.",
        "Attempt an invalid jump (ready -> done) or have a non-assignee editor mark \"frontend\" done.",
      ],
      expectedBehavior:
        "Any direct or multi-hop cycle must be rejected with CyclicDependencyError leaving tasks unchanged. Moving a task to in_progress or done must fail with BlockedTaskError if prerequisites remain incomplete, and invalid transitions or non-assignee done actions must throw PermissionDeniedError.",
      actualBehavior:
        "Only self-referencing dependencies are rejected while multi-hop cycles slip through. Blocked tasks enter in_progress, status transition validation is skipped, and non-assignee editors can mark tasks done.",
      acceptanceCriteria: [
        "detectCycle and resolveTopologicalOrder detect cycles of length >= 2.",
        "linkDependency rejects transitive cycles without mutating task dependencies.",
        "moveTask enforces unresolved blocker checks for both in_progress and done transitions.",
        "moveTask forwards targetStatus into permission validation so RBAC and transition guards fire.",
      ],
      progressiveHints: [
        "Reproduce both failures separately: graph cycle rejection happens in the resolver service, whereas status/blocker enforcement happens in the controller.",
        "Inspect the DFS back-edge condition in src/services/dependencyResolver.ts — what happens when a GRAY ancestor is not equal to nodeId?",
        "Check src/controllers/boardController.ts inside moveTask: verify what arguments are passed to assertCanPerform and which target statuses trigger getUnresolvedBlockers.",
      ],
    },
    hiddenTest: {
      path: "src/__tests__/hidden_board_verify.test.ts",
      content: SYNCBOARD_HIDDEN_TEST,
    },
    bugManifest: [
      {
        id: "sync-bug-1",
        title: "DFS cycle detector ignores multi-hop back edges",
        category: "state_data_flow",
        affectedFiles: ["src/services/dependencyResolver.ts"],
        rootCause:
          "detectCycle checks `state === GRAY && depId === nodeId`, restricting detection strictly to self-loops and allowing transitive cycles through.",
        intendedOriginalBehavior:
          "Any traversal reaching a GRAY node on the active stack signals a cycle and returns the sliced cycle path.",
        optimalSolutionNotes:
          "Restore `if (state === GRAY)` and return `[...stack.slice(stack.indexOf(depId)), depId]`.",
      },
      {
        id: "sync-bug-2",
        title: "moveTask drops targetStatus guard and skips in_progress blocker check",
        category: "security_validation",
        affectedFiles: ["src/controllers/boardController.ts"],
        rootCause:
          "moveTask omits targetStatus when calling assertCanPerform and narrows the blocker check to `input.targetStatus === \"done\"` only.",
        intendedOriginalBehavior:
          "Forward targetStatus to assertCanPerform and reject moves into both in_progress and done while prerequisites are incomplete.",
        optimalSolutionNotes:
          "Pass `input.targetStatus` as the fourth argument to assertCanPerform and restore `input.targetStatus === \"in_progress\" || input.targetStatus === \"done\"`.",
      },
    ],
  };
}

function buildGenericFallbackDemo(
  repository: Repository,
  bugConfig: BugConfig
): InjectedAssessment {
  const originalFiles = cloneFiles(repository.files);
  const hydratedCodeTargets = bugConfig.targetFilePaths.filter((p) =>
    originalFiles.some(
      (f) => f.path === p && f.loaded !== false && isCodeSourceFile(f.path) && !isTestFilePath(f.path)
    )
  );
  const hydratedAny = originalFiles.filter((f) => f.loaded !== false);
  const targetPath = hydratedCodeTargets[0] ?? hydratedAny[0]?.path;
  let mutatedPaths: string[] = [];

  const primaryLanguage =
    repository.primaryLanguage && repository.primaryLanguage !== "plaintext"
      ? repository.primaryLanguage
      : computePrimaryLanguage(bugConfig.targetFilePaths);
  const executionMode = isJsTsAssessment(bugConfig.targetFilePaths, hydratedAny)
    ? "vitest_worker"
    : "ai_verifier";

  const buggyFiles = originalFiles.map((file) => {
    if (file.path !== targetPath || file.loaded === false) return { ...file };
    let mutated = file.content;

    if (mutated.includes("===")) {
      mutated = mutated.replace("===", "!==");
      mutatedPaths = [file.path];
    } else if (mutated.includes(">=")) {
      mutated = mutated.replace(">=", ">");
      mutatedPaths = [file.path];
    } else if (mutated.includes("return true;")) {
      mutated = mutated.replace("return true;", "return false;");
      mutatedPaths = [file.path];
    }

    return {
      ...file,
      content: mutated,
      lineCount: countLines(mutated.trimEnd()),
    };
  });

  const didMutate = mutatedPaths.length > 0;
  return {
    id: `demo-custom-${Date.now()}`,
    createdAt: new Date().toISOString(),
    repositoryId: repository.id,
    sourceMode: "demo",
    executionMode,
    primaryLanguage,
    originalFiles,
    buggyFiles,
    mutatedPaths,
    ticket: {
      id: "FLT-101",
      title: didMutate
        ? `Regression investigation in ${repository.name}`
        : `Custom repo loaded — switch to Live AI for tailored injection`,
      severity: "P2 High",
      reportedBy: "FaultLine Instant Demo Fallback",
      environment: `Repository: ${repository.name}`,
      summary: didMutate
        ? `Instant Demo applied a lightweight deterministic mutation inside ${mutatedPaths[0]} because pre-verified multi-file demo packs are built specifically for PulsePay and SyncBoard. For richer cross-file bugs tailored to this GitHub repository, switch to Live AI with a GEMINI_API_KEY configured.`
        : `No safe automatic demo mutation pattern matched ${targetPath ?? "this repository"}. Switch to Live AI mode (with GEMINI_API_KEY) to synthesize custom bugs and hidden verification tests for external GitHub repositories.`,
      reproductionSteps: [
        `Inspect the targeted module(s) inside ${repository.name}.`,
        "Run the workspace test suite to observe runtime behavior.",
        "Switch to Live AI mode when ready to generate full Gemini-powered cross-file scenarios.",
      ],
      expectedBehavior:
        "All repository invariants and boundary comparisons match the original clean baseline.",
      actualBehavior: didMutate
        ? `A conditional or return invariant in ${mutatedPaths[0]} was inverted in Instant Demo fallback mode.`
        : "Original source code was preserved unmodified.",
      acceptanceCriteria: [
        "Verify the affected conditional logic against repository requirements.",
        "Run the test suite cleanly after completing edits.",
      ],
      progressiveHints: [
        "Instant Demo packs are tailored to PulsePay Checkout Engine and SyncBoard Task Pipeline.",
        didMutate
          ? `Focus your inspection on comparison or boolean return expressions inside ${mutatedPaths[0]}.`
          : "Use Live AI mode with GEMINI_API_KEY for full multi-file custom GitHub bug injection.",
        didMutate
          ? "Check the first inverted equality, threshold, or boolean literal introduced in the target file."
          : "Reset or switch back to Recruiter Setup to select a built-in sample repo for offline demoing.",
      ],
    },
    hiddenTest: {
      path: "src/__tests__/hidden_demo_check.test.ts",
      content: `import { describe, expect, it } from "vitest";\ndescribe("Instant Demo fallback verification", () => {\n  it("confirms workspace executes cleanly inside the browser runner", () => {\n    expect(true).toBe(true);\n  });\n});\n`,
    },
    bugManifest: [
      {
        id: "demo-fallback-1",
        title: didMutate
          ? `Fallback invariant flip in ${mutatedPaths[0]}`
          : "No automatic fallback mutation applied",
        category: bugConfig.category,
        affectedFiles: mutatedPaths,
        rootCause: didMutate
          ? `Single-site deterministic fallback mutation applied in ${mutatedPaths[0]}.`
          : "Custom repository lacked a matching safe fallback pattern.",
        intendedOriginalBehavior: "Original repository behavior before fallback toggle.",
        optimalSolutionNotes:
          "Use Live AI mode for deep semantic multi-file faults on arbitrary GitHub repositories.",
      },
    ],
  };
}

export function getDemoAssessment(
  repository: Repository,
  bugConfig: BugConfig
): InjectedAssessment {
  if (repository.id === "pulsepay-checkout") {
    return buildPulsePayDemo(repository);
  }
  if (repository.id === "syncboard-pipeline") {
    return buildSyncBoardDemo(repository);
  }
  return buildGenericFallbackDemo(repository, bugConfig);
}
