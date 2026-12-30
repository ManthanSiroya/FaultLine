import ts from "typescript";
import type {
  RunnerLogEntry,
  TestCaseResult,
  TestRunResult,
  TestSuiteResult,
} from "../types/assessment";

interface WorkerRequest {
  runId: string;
  files: Record<string, string>;
  testPaths: string[];
}

type HookFn = () => unknown | Promise<unknown>;
type TestFn = () => unknown | Promise<unknown>;

interface RegisteredTest {
  name: string;
  fn: TestFn;
  beforeEachFns: HookFn[];
  afterEachFns: HookFn[];
}

interface RegisteredSuite {
  name: string;
  filePath: string;
  tests: RegisteredTest[];
}

interface MockFn extends Function {
  mock: {
    calls: unknown[][];
    results: Array<{ type: "return" | "throw"; value: unknown }>;
  };
  mockImplementation: (fn: (...args: unknown[]) => unknown) => MockFn;
  mockReturnValue: (val: unknown) => MockFn;
  mockResolvedValue: (val: unknown) => MockFn;
  mockRejectedValue: (err: unknown) => MockFn;
  mockClear: () => MockFn;
  mockReset: () => MockFn;
  _isMockFunction: true;
}

function normalizePath(rawPath: string): string {
  const parts = rawPath.replace(/\\/g, "/").split("/");
  const resolved: string[] = [];

  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }

  return resolved.join("/");
}

function dirname(filePath: string): string {
  const norm = normalizePath(filePath);
  const idx = norm.lastIndexOf("/");
  return idx === -1 ? "" : norm.slice(0, idx);
}

function resolveVirtualModule(
  specifier: string,
  fromFile: string,
  fileMap: Map<string, string>
): string | null {
  if (!specifier.startsWith(".") && !specifier.startsWith("/")) {
    return null;
  }

  const baseDir = specifier.startsWith("/") ? "" : dirname(fromFile);
  const joined = normalizePath(baseDir ? `${baseDir}/${specifier}` : specifier);

  const candidates = [
    joined,
    `${joined}.ts`,
    `${joined}.tsx`,
    `${joined}.js`,
    `${joined}.jsx`,
    `${joined}.json`,
    `${joined}/index.ts`,
    `${joined}/index.tsx`,
    `${joined}/index.js`,
    `${joined}/index.jsx`,
  ];

  for (const candidate of candidates) {
    if (fileMap.has(candidate)) {
      return candidate;
    }
  }

  return null;
}

function formatValue(value: unknown, depth = 0): string {
  if (depth > 3) return "…";
  if (typeof value === "string") return value;
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  if (typeof value === "function") return `[Function ${value.name || "anonymous"}]`;
  if (value instanceof Error) {
    return value.stack ? value.stack : `${value.name}: ${value.message}`;
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof RegExp) return value.toString();
  if (Array.isArray(value)) {
    return `[${value.map((item) => formatValue(item, depth + 1)).join(", ")}]`;
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

function inspectShort(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value);
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return `Date(${value.toISOString()})`;
  if (value instanceof RegExp) return value.toString();
  if (value instanceof Error) return `${value.name}("${value.message}")`;
  try {
    const serialized = JSON.stringify(value);
    return serialized.length > 180 ? `${serialized.slice(0, 177)}...` : serialized;
  } catch {
    return Object.prototype.toString.call(value);
  }
}

function deepEqual(a: unknown, b: unknown, strict = false): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    return false;
  }

  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }
  if (a instanceof RegExp && b instanceof RegExp) {
    return a.source === b.source && a.flags === b.flags;
  }
  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    for (const [k, v] of a.entries()) {
      if (!b.has(k) || !deepEqual(v, b.get(k), strict)) return false;
    }
    return true;
  }
  if (a instanceof Set && b instanceof Set) {
    if (a.size !== b.size) return false;
    for (const item of a.values()) {
      if (!b.has(item)) return false;
    }
    return true;
  }

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i], strict)) return false;
    }
    return true;
  }

  if (strict && Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) {
    return false;
  }

  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = strict
    ? Object.keys(objA)
    : Object.keys(objA).filter((k) => objA[k] !== undefined);
  const keysB = strict
    ? Object.keys(objB)
    : Object.keys(objB).filter((k) => objB[k] !== undefined);

  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(objB, key)) return false;
    if (!deepEqual(objA[key], objB[key], strict)) return false;
  }

  return true;
}

function isMockFn(val: unknown): val is MockFn {
  return (
    typeof val === "function" &&
    (val as Partial<MockFn>)._isMockFunction === true &&
    Boolean((val as Partial<MockFn>).mock)
  );
}

function matchThrownError(thrown: unknown, expected?: unknown): boolean {
  if (expected === undefined) return true;
  const message = thrown instanceof Error ? thrown.message : String(thrown);

  if (typeof expected === "string") {
    return message.includes(expected);
  }
  if (expected instanceof RegExp) {
    return expected.test(message);
  }
  if (typeof expected === "function") {
    return thrown instanceof expected;
  }
  if (expected instanceof Error) {
    return thrown instanceof Error && thrown.message === expected.message;
  }
  return false;
}

function createVitestShim() {
  const suites: RegisteredSuite[] = [];
  const suiteStack: RegisteredSuite[] = [];
  const beforeEachStack: HookFn[][] = [];
  const afterEachStack: HookFn[][] = [];
  let currentFilePath = "";

  function ensureSuite(name: string): RegisteredSuite {
    const existing = suites.find((s) => s.name === name && s.filePath === currentFilePath);
    if (existing) return existing;
    const created: RegisteredSuite = { name, filePath: currentFilePath, tests: [] };
    suites.push(created);
    return created;
  }

  function describe(name: string, fn: () => void): void {
    const fullName =
      suiteStack.length > 0 ? `${suiteStack[suiteStack.length - 1].name} > ${name}` : name;
    const suite = ensureSuite(fullName);
    suiteStack.push(suite);
    beforeEachStack.push([]);
    afterEachStack.push([]);
    try {
      fn();
    } finally {
      suiteStack.pop();
      beforeEachStack.pop();
      afterEachStack.pop();
    }
  }

  function registerTest(name: string, fn: TestFn): void {
    const suite =
      suiteStack.length > 0 ? suiteStack[suiteStack.length - 1] : ensureSuite(currentFilePath || "Suite");
    const beforeEachFns = beforeEachStack.flat();
    const afterEachFns = [...afterEachStack].reverse().flat();
    suite.tests.push({ name, fn, beforeEachFns, afterEachFns });
  }

  function beforeEach(fn: HookFn): void {
    if (beforeEachStack.length === 0) {
      beforeEachStack.push([fn]);
    } else {
      beforeEachStack[beforeEachStack.length - 1].push(fn);
    }
  }

  function afterEach(fn: HookFn): void {
    if (afterEachStack.length === 0) {
      afterEachStack.push([fn]);
    } else {
      afterEachStack[afterEachStack.length - 1].push(fn);
    }
  }

  function createMock(initialImpl?: (...args: unknown[]) => unknown): MockFn {
    let impl = initialImpl;
    const calls: unknown[][] = [];
    const results: Array<{ type: "return" | "throw"; value: unknown }> = [];

    const mockFn = function (this: unknown, ...args: unknown[]) {
      calls.push(args);
      if (!impl) {
        results.push({ type: "return", value: undefined });
        return undefined;
      }
      try {
        const value = impl.apply(this, args);
        results.push({ type: "return", value });
        return value;
      } catch (err) {
        results.push({ type: "throw", value: err });
        throw err;
      }
    } as unknown as MockFn;

    mockFn._isMockFunction = true;
    mockFn.mock = { calls, results };
    mockFn.mockImplementation = (nextImpl) => {
      impl = nextImpl;
      return mockFn;
    };
    mockFn.mockReturnValue = (val) => {
      impl = () => val;
      return mockFn;
    };
    mockFn.mockResolvedValue = (val) => {
      impl = async () => val;
      return mockFn;
    };
    mockFn.mockRejectedValue = (err) => {
      impl = async () => {
        throw err;
      };
      return mockFn;
    };
    mockFn.mockClear = () => {
      calls.length = 0;
      results.length = 0;
      return mockFn;
    };
    mockFn.mockReset = () => {
      calls.length = 0;
      results.length = 0;
      impl = undefined;
      return mockFn;
    };

    return mockFn;
  }

  function makeMatchers(actual: unknown, negated: boolean) {
    const assert = (passed: boolean, message: string) => {
      const ok = negated ? !passed : passed;
      if (!ok) {
        throw new Error(negated ? `Expected negation to fail: ${message}` : message);
      }
    };

    return {
      toBe(expected: unknown) {
        assert(
          Object.is(actual, expected),
          `Expected ${inspectShort(actual)} to be ${inspectShort(expected)}`
        );
      },
      toEqual(expected: unknown) {
        assert(
          deepEqual(actual, expected, false),
          `Expected ${inspectShort(actual)} to equal ${inspectShort(expected)}`
        );
      },
      toStrictEqual(expected: unknown) {
        assert(
          deepEqual(actual, expected, true),
          `Expected ${inspectShort(actual)} to strictly equal ${inspectShort(expected)}`
        );
      },
      toBeCloseTo(expected: number, precision = 2) {
        const numActual = Number(actual);
        const tolerance = Math.pow(10, -precision) / 2;
        assert(
          Number.isFinite(numActual) && Math.abs(numActual - expected) < tolerance,
          `Expected ${inspectShort(actual)} to be close to ${expected} (precision ${precision})`
        );
      },
      toContain(item: unknown) {
        const contains =
          typeof actual === "string"
            ? actual.includes(String(item))
            : Array.isArray(actual)
              ? actual.some((entry) => deepEqual(entry, item, false))
              : actual instanceof Set
                ? actual.has(item)
                : false;
        assert(contains, `Expected ${inspectShort(actual)} to contain ${inspectShort(item)}`);
      },
      toHaveLength(expected: number) {
        const len =
          actual !== null && actual !== undefined && "length" in (actual as object)
            ? Number((actual as { length: unknown }).length)
            : NaN;
        assert(
          len === expected,
          `Expected length ${expected}, received ${Number.isNaN(len) ? inspectShort(actual) : len}`
        );
      },
      toThrow(expected?: unknown) {
        if (typeof actual !== "function") {
          throw new Error(`Expected a function for toThrow(), received ${typeof actual}`);
        }
        let threw = false;
        let thrown: unknown;
        try {
          (actual as () => unknown)();
        } catch (err) {
          threw = true;
          thrown = err;
        }
        if (negated) {
          if (threw && matchThrownError(thrown, expected)) {
            throw new Error(`Expected function not to throw, but threw ${inspectShort(thrown)}`);
          }
          return;
        }
        if (!threw) {
          throw new Error(
            expected !== undefined
              ? `Expected function to throw ${inspectShort(expected)}, but it did not throw`
              : "Expected function to throw an error, but it did not throw"
          );
        }
        if (!matchThrownError(thrown, expected)) {
          throw new Error(
            `Expected function to throw ${inspectShort(expected)}, but received ${inspectShort(thrown)}`
          );
        }
      },
      toBeTruthy() {
        assert(Boolean(actual), `Expected ${inspectShort(actual)} to be truthy`);
      },
      toBeFalsy() {
        assert(!actual, `Expected ${inspectShort(actual)} to be falsy`);
      },
      toBeNull() {
        assert(actual === null, `Expected ${inspectShort(actual)} to be null`);
      },
      toBeUndefined() {
        assert(actual === undefined, `Expected ${inspectShort(actual)} to be undefined`);
      },
      toBeDefined() {
        assert(actual !== undefined, `Expected value to be defined, received undefined`);
      },
      toBeGreaterThan(expected: number) {
        assert(
          Number(actual) > expected,
          `Expected ${inspectShort(actual)} to be greater than ${expected}`
        );
      },
      toBeGreaterThanOrEqual(expected: number) {
        assert(
          Number(actual) >= expected,
          `Expected ${inspectShort(actual)} to be >= ${expected}`
        );
      },
      toBeLessThan(expected: number) {
        assert(
          Number(actual) < expected,
          `Expected ${inspectShort(actual)} to be less than ${expected}`
        );
      },
      toBeLessThanOrEqual(expected: number) {
        assert(
          Number(actual) <= expected,
          `Expected ${inspectShort(actual)} to be <= ${expected}`
        );
      },
      toMatch(expected: string | RegExp) {
        const str = String(actual);
        const matches =
          expected instanceof RegExp ? expected.test(str) : str.includes(expected);
        assert(matches, `Expected ${inspectShort(actual)} to match ${inspectShort(expected)}`);
      },
      toHaveBeenCalled() {
        if (!isMockFn(actual)) {
          throw new Error("Expected a vi.fn() mock for toHaveBeenCalled()");
        }
        assert(actual.mock.calls.length > 0, "Expected mock function to have been called");
      },
      toHaveBeenCalledTimes(count: number) {
        if (!isMockFn(actual)) {
          throw new Error("Expected a vi.fn() mock for toHaveBeenCalledTimes()");
        }
        assert(
          actual.mock.calls.length === count,
          `Expected mock to be called ${count} time(s), received ${actual.mock.calls.length}`
        );
      },
      toHaveBeenCalledWith(...expectedArgs: unknown[]) {
        if (!isMockFn(actual)) {
          throw new Error("Expected a vi.fn() mock for toHaveBeenCalledWith()");
        }
        const matched = actual.mock.calls.some((callArgs) =>
          deepEqual(callArgs, expectedArgs, false)
        );
        assert(
          matched,
          `Expected mock to have been called with ${inspectShort(expectedArgs)}, received ${inspectShort(actual.mock.calls)}`
        );
      },
    };
  }

  function expect(actual: unknown) {
    const base = makeMatchers(actual, false);
    const negated = makeMatchers(actual, true);

    return {
      ...base,
      not: negated,
      resolves: {
        ...Object.fromEntries(
          Object.keys(base).map((key) => [
            key,
            async (...args: unknown[]) => {
              const resolved = await actual;
              const m = makeMatchers(resolved, false) as Record<
                string,
                (...a: unknown[]) => void
              >;
              m[key](...args);
            },
          ])
        ),
        not: Object.fromEntries(
          Object.keys(negated).map((key) => [
            key,
            async (...args: unknown[]) => {
              const resolved = await actual;
              const m = makeMatchers(resolved, true) as Record<
                string,
                (...a: unknown[]) => void
              >;
              m[key](...args);
            },
          ])
        ),
      },
      rejects: {
        async toThrow(expected?: unknown) {
          let rejected = false;
          let reason: unknown;
          try {
            await actual;
          } catch (err) {
            rejected = true;
            reason = err;
          }
          if (!rejected) {
            throw new Error(
              expected !== undefined
                ? `Expected promise to reject with ${inspectShort(expected)}, but it resolved`
                : "Expected promise to reject, but it resolved"
            );
          }
          if (!matchThrownError(reason, expected)) {
            throw new Error(
              `Expected promise to reject with ${inspectShort(expected)}, but received ${inspectShort(reason)}`
            );
          }
        },
        async toMatch(expected: string | RegExp) {
          let rejected = false;
          let reason: unknown;
          try {
            await actual;
          } catch (err) {
            rejected = true;
            reason = err;
          }
          if (!rejected) {
            throw new Error("Expected promise to reject, but it resolved");
          }
          makeMatchers(reason instanceof Error ? reason.message : String(reason), false).toMatch(
            expected
          );
        },
        not: {
          async toThrow() {
            let rejected = false;
            let reason: unknown;
            try {
              await actual;
            } catch (err) {
              rejected = true;
              reason = err;
            }
            if (rejected) {
              throw new Error(
                `Expected promise not to reject, but it rejected with ${inspectShort(reason)}`
              );
            }
          },
        },
      },
    };
  }

  const vi = {
    fn: createMock,
  };

  return {
    api: {
      describe,
      it: registerTest,
      test: registerTest,
      beforeEach,
      afterEach,
      expect,
      vi,
    },
    suites,
    setCurrentFile(filePath: string) {
      currentFilePath = filePath;
    },
  };
}

function executeInWorker(request: WorkerRequest): Promise<TestRunResult> {
  const startedAll = performance.now();
  const logs: RunnerLogEntry[] = [];
  const fileMap = new Map<string, string>();

  for (const [rawPath, content] of Object.entries(request.files)) {
    fileMap.set(normalizePath(rawPath), content);
  }

  const origLog = console.log;
  const origWarn = console.warn;
  const origError = console.error;

  const pushLog = (level: RunnerLogEntry["level"], args: unknown[]) => {
    logs.push({
      level,
      message: args.map((arg) => formatValue(arg)).join(" "),
      timestamp: Date.now(),
    });
  };

  console.log = (...args: unknown[]) => pushLog("log", args);
  console.warn = (...args: unknown[]) => pushLog("warn", args);
  console.error = (...args: unknown[]) => pushLog("error", args);

  const run = async (): Promise<TestRunResult> => {
    const vitest = createVitestShim();
    const moduleCache = new Map<string, { exports: unknown }>();
    const transpiledCache = new Map<string, string>();

    function transpileFile(filePath: string, source: string): string {
      const cached = transpiledCache.get(filePath);
      if (cached !== undefined) return cached;

      const output = ts.transpileModule(source, {
        fileName: filePath,
        reportDiagnostics: true,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2020,
          esModuleInterop: true,
          jsx: ts.JsxEmit.React,
          isolatedModules: true,
        },
      });

      const syntaxErrors = (output.diagnostics ?? []).filter(
        (diag) => diag.category === ts.DiagnosticCategory.Error
      );

      if (syntaxErrors.length > 0) {
        const formatted = syntaxErrors
          .map((diag) => {
            const msg = ts.flattenDiagnosticMessageText(diag.messageText, "\n");
            if (diag.file && typeof diag.start === "number") {
              const { line, character } = diag.file.getLineAndCharacterOfPosition(diag.start);
              return `${filePath}:${line + 1}:${character + 1} - ${msg}`;
            }
            return `${filePath} - ${msg}`;
          })
          .join("\n");
        throw new Error(formatted);
      }

      transpiledCache.set(filePath, output.outputText);
      return output.outputText;
    }

    function virtualRequire(specifier: string, fromFile: string): unknown {
      if (specifier === "vitest") {
        return vitest.api;
      }

      const resolved = resolveVirtualModule(specifier, fromFile, fileMap);
      if (!resolved) {
        throw new Error(`Cannot resolve module "${specifier}" from "${fromFile}"`);
      }

      const existing = moduleCache.get(resolved);
      if (existing) {
        return existing.exports;
      }

      const raw = fileMap.get(resolved) ?? "";
      if (resolved.endsWith(".json")) {
        const parsed = JSON.parse(raw);
        moduleCache.set(resolved, { exports: parsed });
        return parsed;
      }

      const jsCode = transpileFile(resolved, raw);
      const mod = { exports: {} as Record<string, unknown> };
      moduleCache.set(resolved, mod);

      const localRequire = (childSpecifier: string) => virtualRequire(childSpecifier, resolved);
      const fn = new Function(
        "require",
        "module",
        "exports",
        "__filename",
        "__dirname",
        "console",
        jsCode
      );
      fn(localRequire, mod, mod.exports, resolved, dirname(resolved), console);
      return mod.exports;
    }

    try {
      for (const rawTestPath of request.testPaths) {
        const testPath = normalizePath(rawTestPath);
        if (!fileMap.has(testPath)) {
          return {
            runId: request.runId,
            passed: 0,
            failed: 0,
            total: 0,
            durationMs: Math.round(performance.now() - startedAll),
            suites: [],
            logs,
            compileError: `Test file "${testPath}" not found in workspace.`,
          };
        }

        vitest.setCurrentFile(testPath);
        virtualRequire(`./${testPath}`, "");
      }
    } catch (error) {
      return {
        runId: request.runId,
        passed: 0,
        failed: 0,
        total: 0,
        durationMs: Math.round(performance.now() - startedAll),
        suites: [],
        logs,
        compileError: error instanceof Error ? error.message : String(error),
      };
    }

    const suiteResults: TestSuiteResult[] = [];
    let totalPassed = 0;
    let totalFailed = 0;

    for (const suite of vitest.suites) {
      const suiteStart = performance.now();
      const testResults: TestCaseResult[] = [];
      let suitePassed = 0;
      let suiteFailed = 0;

      for (const testCase of suite.tests) {
        const caseStart = performance.now();
        try {
          for (const hook of testCase.beforeEachFns) {
            await hook();
          }
          await testCase.fn();
          suitePassed += 1;
          totalPassed += 1;
          testResults.push({
            name: testCase.name,
            status: "passed",
            durationMs: Math.max(0, Math.round(performance.now() - caseStart)),
          });
        } catch (err) {
          suiteFailed += 1;
          totalFailed += 1;
          const message = err instanceof Error ? err.message : String(err);
          const stack = err instanceof Error ? err.stack : undefined;
          testResults.push({
            name: testCase.name,
            status: "failed",
            durationMs: Math.max(0, Math.round(performance.now() - caseStart)),
            error: message,
            stack,
          });
        } finally {
          for (const hook of testCase.afterEachFns) {
            try {
              await hook();
            } catch {
              // Ignore cleanup hook errors after recording primary test status
            }
          }
        }
      }

      suiteResults.push({
        name: suite.name,
        filePath: suite.filePath,
        tests: testResults,
        passed: suitePassed,
        failed: suiteFailed,
        durationMs: Math.max(0, Math.round(performance.now() - suiteStart)),
      });
    }

    return {
      runId: request.runId,
      passed: totalPassed,
      failed: totalFailed,
      total: totalPassed + totalFailed,
      durationMs: Math.max(0, Math.round(performance.now() - startedAll)),
      suites: suiteResults,
      logs,
    };
  };

  return run().finally(() => {
    console.log = origLog;
    console.warn = origWarn;
    console.error = origError;
  });
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: TestRunResult) => void;
};

workerScope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const result = await executeInWorker(event.data);
  workerScope.postMessage(result);
};
