"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { getDemoAssessment } from "@/data/demoScenarios";
import { SAMPLE_REPOS } from "@/data/sampleRepos";
import { generateDemoEvaluationReport } from "@/lib/demoEvaluator";
import { dispatchHiddenTests, dispatchVisibleTests } from "@/lib/testRunner";
import {
  countLines,
  discoverConnectedContextPaths,
  isCodeSourceFile,
  isTestFilePath,
  selectDefaultTargetPaths,
} from "@/lib/utils";
import type {
  AssessmentStage,
  BugConfig,
  CandidateTelemetry,
  EvaluationReport,
  InjectedAssessment,
  RepoFile,
  Repository,
  TelemetryEvent,
  TelemetryEventType,
  TestRunResult,
} from "@/types/assessment";

const EDIT_MILESTONE_THROTTLE_MS = 15_000;
const HYDRATE_CHUNK_SIZE = 20;
const MAX_SELECT_ALL_SOURCE = 10;

// Module-scoped AbortControllers (never persisted in Zustand state)
let activeInjectionController: AbortController | null = null;
let activeEvaluationController: AbortController | null = null;

function isAbortLikeError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function makeEvent(
  type: TelemetryEventType,
  elapsedSeconds: number,
  extra?: { path?: string; detail?: string }
): TelemetryEvent {
  return {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    timestamp: Date.now(),
    elapsedSeconds,
    ...extra,
  };
}

function createInitialTelemetry(
  timeLimitMinutes: BugConfig["timeLimitMinutes"] = 30
): CandidateTelemetry {
  return {
    startedAt: Date.now(),
    submittedAt: null,
    elapsedSeconds: 0,
    timeLimitSeconds: timeLimitMinutes !== null ? timeLimitMinutes * 60 : null,
    timeToFirstEditSeconds: null,
    filesInspectedBeforeFirstEdit: [],
    fileVisitCounts: {},
    hintsRevealed: [],
    testRuns: [],
    timelineEvents: [],
    finalVisibleTestResult: null,
    finalHiddenTestResult: null,
  };
}

function deriveDefaultTargets(repo: Repository): string[] {
  const existingPaths = new Set(repo.files.map((f) => f.path));
  const explicitValid = repo.defaultTargetPaths.filter((p) => existingPaths.has(p));
  if (explicitValid.length > 0) {
    return Array.from(new Set(explicitValid));
  }
  return selectDefaultTargetPaths(
    repo.files.map((f) => f.path),
    3
  );
}

function deriveInitialPreviewPath(repo: Repository, targets: string[]): string | null {
  if (targets.length > 0) return targets[0];
  const firstCode = repo.files.find((f) => isCodeSourceFile(f.path) && !isTestFilePath(f.path));
  return firstCode?.path ?? repo.files[0]?.path ?? null;
}

function pickInitialCandidateTab(files: RepoFile[], fallbackPaths: string[]): string | null {
  const hydratedTest = files.find((f) => f.loaded !== false && isTestFilePath(f.path));
  if (hydratedTest) return hydratedTest.path;
  const hydratedCode = files.find((f) => f.loaded !== false && isCodeSourceFile(f.path));
  if (hydratedCode) return hydratedCode.path;
  return fallbackPaths[0] ?? files[0]?.path ?? null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const DEFAULT_REPO = SAMPLE_REPOS[0];
const DEFAULT_TARGETS = deriveDefaultTargets(DEFAULT_REPO);

export interface AssessmentState {
  activeStage: AssessmentStage;
  unlockedStages: AssessmentStage[];
  repository: Repository;
  githubRepository: Repository | null;
  activePreviewPath: string | null;
  bugConfig: BugConfig;
  demoMode: boolean;

  // Lazy GitHub file hydration cache state
  loadingFilePaths: Record<string, boolean>;
  fileLoadErrors: Record<string, string>;

  // Injection lifecycle
  isPreparingInjection: boolean;
  injectionPhaseText: string | null;
  injectionError: string | null;
  injectedAssessment: InjectedAssessment | null;

  // Candidate IDE state
  candidateFiles: RepoFile[];
  openTabs: string[];
  activeTabPath: string | null;
  timerPaused: boolean;
  timeExpired: boolean;
  latestTestResult: TestRunResult | null;
  isRunningTests: boolean;
  isSubmitting: boolean;
  lastEditMilestoneAt: Record<string, number>;

  // Telemetry & Phase 3 evaluation report
  candidateTelemetry: CandidateTelemetry;
  evaluationReport: EvaluationReport | null;
  isEvaluating: boolean;
  evaluationPhaseText: string | null;
  evaluationError: string | null;

  // Setup actions (Phase 1)
  loadRepository: (repo: Repository) => void;
  setActivePreviewPath: (path: string | null) => void;
  toggleTargetFile: (path: string) => void;
  selectAllSourceFiles: (allowedPaths?: string[]) => void;
  clearTargetFiles: () => void;
  updateBugConfig: (patch: Partial<Omit<BugConfig, "targetFilePaths">>) => void;
  setDemoMode: (enabled: boolean) => void;
  setStage: (stage: AssessmentStage) => void;
  unlockStage: (stage: AssessmentStage) => void;
  isStageUnlocked: (stage: AssessmentStage) => boolean;
  onPrepareInjection: () => void;
  resetAssessment: () => void;

  // Phase 4 lazy hydration
  hydrateRepoFiles: (paths: string[]) => Promise<RepoFile[]>;

  // Phase 2 actions
  clearInjectionError: () => void;
  launchBugInjection: (overrideDemoMode?: boolean) => Promise<boolean>;
  openCandidateFile: (path: string) => void;
  closeCandidateTab: (path: string) => void;
  updateCandidateFile: (path: string, newContent: string) => void;
  resetCandidateFile: (path: string) => void;
  resetAllCandidateFiles: () => void;
  revealHint: (index: number) => void;
  toggleTimerPaused: () => void;
  tickTimer: () => void;
  runVisibleTests: () => Promise<TestRunResult | null>;
  submitCandidateFix: () => Promise<void>;

  // Phase 3 actions
  generateEvaluationReport: (forceDemo?: boolean) => Promise<boolean>;
  clearEvaluationError: () => void;
  resetToNewAssessment: () => void;

  // Latency & cancellation control
  cancelActiveAiRequest: () => void;
}

export const useAssessmentStore = create<AssessmentState>()(
  persist(
    (set, get) => ({
      activeStage: "setup",
      unlockedStages: ["setup"],
      repository: DEFAULT_REPO,
      githubRepository: null,
      activePreviewPath: deriveInitialPreviewPath(DEFAULT_REPO, DEFAULT_TARGETS),
      bugConfig: {
        category: "business_logic",
        difficulty: "senior",
        bugCount: 2,
        crossFilePropagation: true,
        targetFilePaths: DEFAULT_TARGETS,
        customInstructions: "",
        timeLimitMinutes: 30,
      },
      demoMode: false,

      loadingFilePaths: {},
      fileLoadErrors: {},

      isPreparingInjection: false,
      injectionPhaseText: null,
      injectionError: null,
      injectedAssessment: null,

      candidateFiles: [],
      openTabs: [],
      activeTabPath: null,
      timerPaused: false,
      timeExpired: false,
      latestTestResult: null,
      isRunningTests: false,
      isSubmitting: false,
      lastEditMilestoneAt: {},

      candidateTelemetry: createInitialTelemetry(30),
      evaluationReport: null,
      isEvaluating: false,
      evaluationPhaseText: null,
      evaluationError: null,

      loadRepository: (repo) => {
        const defaultTargets = deriveDefaultTargets(repo);
        const previewPath = deriveInitialPreviewPath(repo, defaultTargets);

        set((state) => ({
          repository: repo,
          githubRepository: repo.source === "github" ? repo : state.githubRepository,
          activePreviewPath: previewPath,
          activeStage: "setup",
          unlockedStages: ["setup"],
          loadingFilePaths: {},
          fileLoadErrors: {},
          isPreparingInjection: false,
          injectionPhaseText: null,
          injectionError: null,
          bugConfig: {
            ...state.bugConfig,
            targetFilePaths: defaultTargets,
          },
          injectedAssessment: null,
          candidateFiles: [],
          openTabs: [],
          activeTabPath: null,
          timerPaused: false,
          timeExpired: false,
          latestTestResult: null,
          isRunningTests: false,
          isSubmitting: false,
          lastEditMilestoneAt: {},
          candidateTelemetry: createInitialTelemetry(state.bugConfig.timeLimitMinutes),
          evaluationReport: null,
          isEvaluating: false,
          evaluationPhaseText: null,
          evaluationError: null,
        }));

        // Ensure preview file hydrates immediately if it arrived unloaded
        if (previewPath) {
          const previewFile = repo.files.find((f) => f.path === previewPath);
          if (previewFile && previewFile.loaded === false) {
            void get().hydrateRepoFiles([previewPath]);
          }
        }
      },

      hydrateRepoFiles: async (paths) => {
        const state = get();
        const repo = state.repository;
        const owner = repo.owner;
        const repoName = repo.repoName;
        const branch = repo.branch ?? repo.defaultBranch;

        if (repo.source !== "github" || !owner || !repoName || !branch) {
          return [];
        }

        const fileMap = new Map(repo.files.map((f) => [f.path, f]));
        const toFetch = Array.from(new Set(paths)).filter((filePath) => {
          const entry = fileMap.get(filePath);
          if (!entry) return false;
          if (entry.loaded !== false) return false;
          if (state.loadingFilePaths[filePath]) return false;
          return true;
        });

        if (toFetch.length === 0) return [];

        set((prev) => {
          const nextLoading = { ...prev.loadingFilePaths };
          const nextErrors = { ...prev.fileLoadErrors };
          for (const p of toFetch) {
            nextLoading[p] = true;
            delete nextErrors[p];
          }
          return { loadingFilePaths: nextLoading, fileLoadErrors: nextErrors };
        });

        const hydratedFiles: RepoFile[] = [];
        const failedMap: Record<string, string> = {};

        for (let i = 0; i < toFetch.length; i += HYDRATE_CHUNK_SIZE) {
          const chunk = toFetch.slice(i, i + HYDRATE_CHUNK_SIZE);
          try {
            const response = await fetch("/api/github-file", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                owner,
                repo: repoName,
                branch,
                paths: chunk,
              }),
            });

            const payload = (await response.json()) as {
              files?: RepoFile[];
              failedPaths?: string[];
              error?: string;
            };

            if (!response.ok) {
              const errMsg = payload.error ?? `Failed to fetch files (HTTP ${response.status}).`;
              for (const p of chunk) {
                failedMap[p] = errMsg;
              }
              continue;
            }

            for (const file of payload.files ?? []) {
              hydratedFiles.push(file);
            }
            for (const failed of payload.failedPaths ?? []) {
              failedMap[failed] = "File could not be fetched from GitHub.";
            }
          } catch (error) {
            const errMsg =
              error instanceof Error ? error.message : "Network error fetching file from GitHub.";
            for (const p of chunk) {
              failedMap[p] = errMsg;
            }
          }
        }

        const hydratedByPath = new Map(hydratedFiles.map((f) => [f.path, f]));

        set((prev) => {
          const nextLoading = { ...prev.loadingFilePaths };
          const nextErrors = { ...prev.fileLoadErrors };
          for (const p of toFetch) {
            delete nextLoading[p];
          }
          Object.assign(nextErrors, failedMap);

          // Drop stale repo updates if user switched repositories mid-flight
          if (prev.repository.id !== repo.id) {
            return { loadingFilePaths: nextLoading, fileLoadErrors: nextErrors };
          }

          const nextRepoFiles = prev.repository.files.map((file) => {
            const loaded = hydratedByPath.get(file.path);
            return loaded ? { ...loaded } : file;
          });

          const nextRepo: Repository = { ...prev.repository, files: nextRepoFiles };
          const nextGithubRepo =
            prev.githubRepository?.id === repo.id ? nextRepo : prev.githubRepository;

          // Keep active assessment baselines synced for untouched lazy-loaded files
          let nextAssessment = prev.injectedAssessment;
          let nextCandidateFiles = prev.candidateFiles;

          if (prev.injectedAssessment && prev.injectedAssessment.repositoryId === repo.id) {
            nextAssessment = {
              ...prev.injectedAssessment,
              originalFiles: prev.injectedAssessment.originalFiles.map((file) => {
                const loaded = hydratedByPath.get(file.path);
                return loaded && file.loaded === false ? { ...loaded } : file;
              }),
              buggyFiles: prev.injectedAssessment.buggyFiles.map((file) => {
                const loaded = hydratedByPath.get(file.path);
                return loaded && file.loaded === false ? { ...loaded } : file;
              }),
            };

            nextCandidateFiles = prev.candidateFiles.map((file) => {
              const loaded = hydratedByPath.get(file.path);
              return loaded && file.loaded === false ? { ...loaded } : file;
            });
          }

          return {
            repository: nextRepo,
            githubRepository: nextGithubRepo,
            injectedAssessment: nextAssessment,
            candidateFiles: nextCandidateFiles,
            loadingFilePaths: nextLoading,
            fileLoadErrors: nextErrors,
          };
        });

        return hydratedFiles;
      },

      setActivePreviewPath: (path) => {
        set({ activePreviewPath: path });
        if (path) {
          const entry = get().repository.files.find((f) => f.path === path);
          if (entry && entry.loaded === false) {
            void get().hydrateRepoFiles([path]);
          }
        }
      },

      toggleTargetFile: (path) => {
        set((state) => {
          const exists = state.repository.files.some((f) => f.path === path);
          if (!exists) return state;

          const current = state.bugConfig.targetFilePaths;
          const next = current.includes(path)
            ? current.filter((p) => p !== path)
            : [...current, path];

          return {
            bugConfig: {
              ...state.bugConfig,
              targetFilePaths: Array.from(new Set(next)),
            },
          };
        });
      },

      selectAllSourceFiles: (allowedPaths) => {
        set((state) => {
          const allowedSet = allowedPaths ? new Set(allowedPaths) : null;
          const candidates = state.repository.files
            .filter((f) => (!allowedSet || allowedSet.has(f.path)))
            .filter((f) => isCodeSourceFile(f.path) && !isTestFilePath(f.path))
            .map((f) => f.path);

          const selected = candidates.slice(0, MAX_SELECT_ALL_SOURCE);
          return {
            bugConfig: {
              ...state.bugConfig,
              targetFilePaths: Array.from(new Set(selected)),
            },
          };
        });
      },

      clearTargetFiles: () => {
        set((state) => ({
          bugConfig: {
            ...state.bugConfig,
            targetFilePaths: [],
          },
        }));
      },

      updateBugConfig: (patch) => {
        set((state) => ({
          bugConfig: {
            ...state.bugConfig,
            ...patch,
          },
        }));
      },

      setDemoMode: (enabled) => {
        set({ demoMode: enabled, injectionError: null, evaluationError: null });
      },

      isStageUnlocked: (stage) => {
        if (stage === "setup") return true;
        const { unlockedStages, demoMode } = get();
        return demoMode || unlockedStages.includes(stage);
      },

      unlockStage: (stage) => {
        set((state) => ({
          unlockedStages: state.unlockedStages.includes(stage)
            ? state.unlockedStages
            : [...state.unlockedStages, stage],
        }));
      },

      setStage: (stage) => {
        const { unlockedStages, demoMode } = get();
        if (stage === "setup" || demoMode || unlockedStages.includes(stage)) {
          set({ activeStage: stage });
        }
      },

      onPrepareInjection: () => {
        void get().launchBugInjection();
      },

      clearInjectionError: () => {
        set({ injectionError: null });
      },

      clearEvaluationError: () => {
        set({ evaluationError: null });
      },

      cancelActiveAiRequest: () => {
        if (activeInjectionController) {
          activeInjectionController.abort();
          activeInjectionController = null;
        }
        if (activeEvaluationController) {
          activeEvaluationController.abort();
          activeEvaluationController = null;
        }
        set((state) => ({
          isPreparingInjection: state.isPreparingInjection ? false : state.isPreparingInjection,
          injectionPhaseText: state.isPreparingInjection ? null : state.injectionPhaseText,
          isEvaluating: state.isEvaluating ? false : state.isEvaluating,
          evaluationPhaseText: state.isEvaluating ? null : state.evaluationPhaseText,
        }));
      },

      launchBugInjection: async (overrideDemoMode) => {
        const initialState = get();
        if (initialState.bugConfig.targetFilePaths.length === 0) {
          return false;
        }

        // Allow one-click switch to Instant Demo to cancel an in-flight Live AI call
        if (initialState.isPreparingInjection) {
          if (overrideDemoMode === true) {
            get().cancelActiveAiRequest();
          } else {
            return false;
          }
        }

        const useDemo = overrideDemoMode ?? initialState.demoMode;
        if (overrideDemoMode === true && !initialState.demoMode) {
          set({ demoMode: true });
        }

        const controller = new AbortController();
        activeInjectionController = controller;

        set({
          isPreparingInjection: true,
          injectionError: null,
          injectionPhaseText:
            initialState.repository.source === "github"
              ? "Hydrating target & connected source files..."
              : "Mapping repository dependencies...",
        });

        let phaseTimer1: ReturnType<typeof setTimeout> | null = null;
        let phaseTimer2: ReturnType<typeof setTimeout> | null = null;

        try {
          // Pre-hydrate targets + up to 3 connected context files for GitHub repositories
          if (initialState.repository.source === "github") {
            const connectedExtras = discoverConnectedContextPaths(
              initialState.repository.files,
              initialState.bugConfig.targetFilePaths,
              3
            );
            const neededPaths = Array.from(
              new Set([...initialState.bugConfig.targetFilePaths, ...connectedExtras])
            );
            const unloadedNeeded = neededPaths.filter((p) => {
              const entry = get().repository.files.find((f) => f.path === p);
              return entry && entry.loaded === false;
            });

            if (unloadedNeeded.length > 0) {
              await get().hydrateRepoFiles(unloadedNeeded);
            }
          }

          if (controller.signal.aborted || activeInjectionController !== controller) {
            return false;
          }

          const state = get();
          let assessment: InjectedAssessment;

          if (useDemo) {
            set({ injectionPhaseText: "Injecting multi-file semantic faults..." });
            await sleep(220);
            if (controller.signal.aborted || activeInjectionController !== controller) {
              return false;
            }
            set({ injectionPhaseText: "Synthesizing verification suite & incident ticket..." });
            await sleep(210);
            if (controller.signal.aborted || activeInjectionController !== controller) {
              return false;
            }
            assessment = getDemoAssessment(state.repository, state.bugConfig);
          } else {
            set({ injectionPhaseText: "Mapping repository dependencies..." });
            phaseTimer1 = setTimeout(() => {
              if (get().isPreparingInjection && activeInjectionController === controller) {
                set({ injectionPhaseText: "Injecting multi-file semantic faults..." });
              }
            }, 900);
            phaseTimer2 = setTimeout(() => {
              if (get().isPreparingInjection && activeInjectionController === controller) {
                set({ injectionPhaseText: "Synthesizing verification suite & incident ticket..." });
              }
            }, 2400);

            // Send only hydrated files plus compact tree summary (max 60 paths)
            const hydratedRepoFiles = state.repository.files.filter((f) => f.loaded !== false);
            const payloadRepo: Repository = {
              ...state.repository,
              files: hydratedRepoFiles,
            };
            const repoTreeSummary = state.repository.files
              .map((f) => f.path)
              .slice(0, 60);

            const response = await fetch("/api/inject-bug", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                repository: payloadRepo,
                bugConfig: state.bugConfig,
                repoTreeSummary,
              }),
            });

            const payload = (await response.json()) as InjectedAssessment & { error?: string };

            if (controller.signal.aborted || activeInjectionController !== controller) {
              return false;
            }

            if (!response.ok) {
              set({
                isPreparingInjection: false,
                injectionPhaseText: null,
                injectionError:
                  payload.error ?? `Bug injection failed with HTTP ${response.status}.`,
              });
              return false;
            }

            // Re-attach unloaded stub entries so CandidateFileTree can lazily browse the full repo
            const hydratedOrigByPath = new Map(payload.originalFiles.map((f) => [f.path, f]));
            const hydratedBuggyByPath = new Map(payload.buggyFiles.map((f) => [f.path, f]));
            assessment = {
              ...payload,
              originalFiles: state.repository.files.map(
                (f) => hydratedOrigByPath.get(f.path) ?? { ...f }
              ),
              buggyFiles: state.repository.files.map(
                (f) => hydratedBuggyByPath.get(f.path) ?? { ...f }
              ),
            };
          }

          if (controller.signal.aborted || activeInjectionController !== controller) {
            return false;
          }

          const candidateFiles: RepoFile[] = assessment.buggyFiles.map((file) => ({ ...file }));
          const initialTab = pickInitialCandidateTab(
            candidateFiles,
            state.bugConfig.targetFilePaths
          );
          const now = Date.now();
          const telemetry = createInitialTelemetry(state.bugConfig.timeLimitMinutes);
          telemetry.startedAt = now;
          telemetry.timelineEvents = [
            makeEvent("session_started", 0, {
              detail: `${assessment.ticket.id} (${assessment.sourceMode === "demo" ? "Instant Demo" : "Live AI"})`,
            }),
          ];

          if (initialTab) {
            telemetry.fileVisitCounts[initialTab] = 1;
            telemetry.timelineEvents.push(makeEvent("file_opened", 0, { path: initialTab }));
          }

          set((prev) => ({
            injectedAssessment: assessment,
            candidateFiles,
            openTabs: initialTab ? [initialTab] : [],
            activeTabPath: initialTab,
            timerPaused: false,
            timeExpired: false,
            latestTestResult: null,
            isRunningTests: false,
            isSubmitting: false,
            lastEditMilestoneAt: {},
            candidateTelemetry: telemetry,
            evaluationReport: null,
            isEvaluating: false,
            evaluationPhaseText: null,
            evaluationError: null,
            isPreparingInjection: false,
            injectionPhaseText: null,
            injectionError: null,
            unlockedStages: prev.unlockedStages.includes("candidate")
              ? prev.unlockedStages
              : [...prev.unlockedStages, "candidate"],
            activeStage: "candidate",
          }));

          return true;
        } catch (error) {
          if (isAbortLikeError(error) || controller.signal.aborted) {
            return false;
          }
          set({
            isPreparingInjection: false,
            injectionPhaseText: null,
            injectionError:
              error instanceof Error
                ? `Injection request failed: ${error.message}`
                : "Network error while contacting the bug injection engine.",
          });
          return false;
        } finally {
          if (phaseTimer1) clearTimeout(phaseTimer1);
          if (phaseTimer2) clearTimeout(phaseTimer2);
          if (activeInjectionController === controller) {
            activeInjectionController = null;
          }
        }
      },

      openCandidateFile: (path) => {
        let shouldHydrate = false;
        set((state) => {
          const entry = state.candidateFiles.find((f) => f.path === path);
          if (!entry) return state;
          shouldHydrate = entry.loaded === false;

          const openTabs = state.openTabs.includes(path)
            ? state.openTabs
            : [...state.openTabs, path];

          if (state.activeTabPath === path) {
            return { openTabs };
          }

          const nextCount = (state.candidateTelemetry.fileVisitCounts[path] ?? 0) + 1;
          const nextEvents = [
            ...state.candidateTelemetry.timelineEvents,
            makeEvent("file_opened", state.candidateTelemetry.elapsedSeconds, { path }),
          ];

          return {
            openTabs,
            activeTabPath: path,
            candidateTelemetry: {
              ...state.candidateTelemetry,
              fileVisitCounts: {
                ...state.candidateTelemetry.fileVisitCounts,
                [path]: nextCount,
              },
              timelineEvents: nextEvents,
            },
          };
        });

        if (shouldHydrate) {
          void get().hydrateRepoFiles([path]);
        }
      },

      closeCandidateTab: (path) => {
        set((state) => {
          const idx = state.openTabs.indexOf(path);
          if (idx === -1) return state;

          const nextTabs = state.openTabs.filter((tab) => tab !== path);
          let nextActive = state.activeTabPath;

          if (state.activeTabPath === path) {
            if (nextTabs.length === 0) {
              nextActive = null;
            } else {
              nextActive = nextTabs[Math.min(idx, nextTabs.length - 1)];
            }
          }

          return {
            openTabs: nextTabs,
            activeTabPath: nextActive,
          };
        });
      },

      updateCandidateFile: (path, newContent) => {
        set((state) => {
          const assessment = state.injectedAssessment;
          const buggyFile = assessment?.buggyFiles.find((f) => f.path === path);
          const currentFile = state.candidateFiles.find((f) => f.path === path);
          if (!currentFile || currentFile.loaded === false || currentFile.content === newContent) {
            return state;
          }

          const nextCandidateFiles = state.candidateFiles.map((file) =>
            file.path === path
              ? {
                  ...file,
                  content: newContent,
                  lineCount: countLines(newContent.trimEnd()),
                }
              : file
          );

          const isRealDiffFromBuggy = buggyFile ? newContent !== buggyFile.content : true;
          let { timeToFirstEditSeconds, filesInspectedBeforeFirstEdit, timelineEvents } =
            state.candidateTelemetry;
          let nextMilestones = state.lastEditMilestoneAt;

          if (isRealDiffFromBuggy && timeToFirstEditSeconds === null) {
            timeToFirstEditSeconds = state.candidateTelemetry.elapsedSeconds;
            filesInspectedBeforeFirstEdit = Object.keys(state.candidateTelemetry.fileVisitCounts);
          }

          const now = Date.now();
          const lastLogged = state.lastEditMilestoneAt[path] ?? 0;
          if (isRealDiffFromBuggy && now - lastLogged >= EDIT_MILESTONE_THROTTLE_MS) {
            timelineEvents = [
              ...timelineEvents,
              makeEvent("file_edited", state.candidateTelemetry.elapsedSeconds, { path }),
            ];
            nextMilestones = {
              ...state.lastEditMilestoneAt,
              [path]: now,
            };
          }

          return {
            candidateFiles: nextCandidateFiles,
            lastEditMilestoneAt: nextMilestones,
            candidateTelemetry: {
              ...state.candidateTelemetry,
              timeToFirstEditSeconds,
              filesInspectedBeforeFirstEdit,
              timelineEvents,
            },
          };
        });
      },

      resetCandidateFile: (path) => {
        set((state) => {
          const baseline = state.injectedAssessment?.buggyFiles.find((f) => f.path === path);
          if (!baseline) return state;

          return {
            candidateFiles: state.candidateFiles.map((file) =>
              file.path === path ? { ...baseline } : file
            ),
            candidateTelemetry: {
              ...state.candidateTelemetry,
              timelineEvents: [
                ...state.candidateTelemetry.timelineEvents,
                makeEvent("file_reset", state.candidateTelemetry.elapsedSeconds, { path }),
              ],
            },
          };
        });
      },

      resetAllCandidateFiles: () => {
        set((state) => {
          const assessment = state.injectedAssessment;
          if (!assessment) return state;

          return {
            candidateFiles: assessment.buggyFiles.map((file) => ({ ...file })),
            candidateTelemetry: {
              ...state.candidateTelemetry,
              timelineEvents: [
                ...state.candidateTelemetry.timelineEvents,
                makeEvent("all_files_reset", state.candidateTelemetry.elapsedSeconds, {
                  detail: `Restored ${assessment.buggyFiles.length} files to injected baseline`,
                }),
              ],
            },
          };
        });
      },

      revealHint: (index) => {
        set((state) => {
          if (state.candidateTelemetry.hintsRevealed.includes(index)) {
            return state;
          }

          return {
            candidateTelemetry: {
              ...state.candidateTelemetry,
              hintsRevealed: [...state.candidateTelemetry.hintsRevealed, index].sort(
                (a, b) => a - b
              ),
              timelineEvents: [
                ...state.candidateTelemetry.timelineEvents,
                makeEvent("hint_revealed", state.candidateTelemetry.elapsedSeconds, {
                  detail: `Hint ${index + 1} revealed`,
                }),
              ],
            },
          };
        });
      },

      toggleTimerPaused: () => {
        set((state) => {
          if (state.candidateTelemetry.submittedAt !== null) return state;
          const nextPaused = !state.timerPaused;
          return {
            timerPaused: nextPaused,
            candidateTelemetry: {
              ...state.candidateTelemetry,
              timelineEvents: [
                ...state.candidateTelemetry.timelineEvents,
                makeEvent(
                  nextPaused ? "timer_paused" : "timer_resumed",
                  state.candidateTelemetry.elapsedSeconds
                ),
              ],
            },
          };
        });
      },

      tickTimer: () => {
        set((state) => {
          if (
            state.activeStage !== "candidate" ||
            state.timerPaused ||
            state.candidateTelemetry.submittedAt !== null ||
            !state.injectedAssessment
          ) {
            return state;
          }

          const nextElapsed = state.candidateTelemetry.elapsedSeconds + 1;
          const limit = state.candidateTelemetry.timeLimitSeconds;

          if (limit !== null && nextElapsed >= limit) {
            return {
              timerPaused: true,
              timeExpired: true,
              candidateTelemetry: {
                ...state.candidateTelemetry,
                elapsedSeconds: limit,
                timelineEvents: [
                  ...state.candidateTelemetry.timelineEvents,
                  makeEvent("timer_expired", limit, {
                    detail: "Assessment time limit reached",
                  }),
                ],
              },
            };
          }

          return {
            candidateTelemetry: {
              ...state.candidateTelemetry,
              elapsedSeconds: nextElapsed,
            },
          };
        });
      },

      runVisibleTests: async () => {
        const state = get();
        if (state.isRunningTests || state.candidateFiles.length === 0) return null;

        set({ isRunningTests: true });
        const result = await dispatchVisibleTests(
          state.injectedAssessment,
          state.candidateFiles
        );

        set((prev) => ({
          isRunningTests: false,
          latestTestResult: result,
          candidateTelemetry: {
            ...prev.candidateTelemetry,
            testRuns: [
              ...prev.candidateTelemetry.testRuns,
              {
                runId: result.runId,
                timestamp: Date.now(),
                elapsedSeconds: prev.candidateTelemetry.elapsedSeconds,
                passed: result.passed,
                failed: result.failed,
                total: result.total,
                durationMs: result.durationMs,
                kind: "visible",
              },
            ],
            timelineEvents: [
              ...prev.candidateTelemetry.timelineEvents,
              makeEvent("tests_run", prev.candidateTelemetry.elapsedSeconds, {
                detail: result.compileError
                  ? `Compile error: ${result.compileError}`
                  : `${result.passed}/${result.total} passed (${result.durationMs}ms)`,
              }),
            ],
          },
        }));

        return result;
      },

      submitCandidateFix: async () => {
        const state = get();
        const assessment = state.injectedAssessment;
        if (!assessment || state.isSubmitting) return;

        set({
          isSubmitting: true,
          timerPaused: true,
          evaluationReport: null,
          evaluationError: null,
        });

        const [visibleResult, hiddenResult] = await Promise.all([
          dispatchVisibleTests(assessment, state.candidateFiles),
          dispatchHiddenTests(assessment, state.candidateFiles),
        ]);

        const submittedAt = Date.now();

        set((prev) => ({
          isSubmitting: false,
          timerPaused: true,
          latestTestResult: visibleResult,
          candidateTelemetry: {
            ...prev.candidateTelemetry,
            submittedAt,
            finalVisibleTestResult: visibleResult,
            finalHiddenTestResult: hiddenResult,
            testRuns: [
              ...prev.candidateTelemetry.testRuns,
              {
                runId: visibleResult.runId,
                timestamp: submittedAt,
                elapsedSeconds: prev.candidateTelemetry.elapsedSeconds,
                passed: visibleResult.passed,
                failed: visibleResult.failed,
                total: visibleResult.total,
                durationMs: visibleResult.durationMs,
                kind: "visible",
              },
              {
                runId: hiddenResult.runId,
                timestamp: submittedAt,
                elapsedSeconds: prev.candidateTelemetry.elapsedSeconds,
                passed: hiddenResult.passed,
                failed: hiddenResult.failed,
                total: hiddenResult.total,
                durationMs: hiddenResult.durationMs,
                kind: "hidden",
              },
            ],
            timelineEvents: [
              ...prev.candidateTelemetry.timelineEvents,
              makeEvent("session_submitted", prev.candidateTelemetry.elapsedSeconds, {
                detail: `Visible ${visibleResult.passed}/${visibleResult.total} · Hidden ${hiddenResult.passed}/${hiddenResult.total}`,
              }),
            ],
          },
          unlockedStages: prev.unlockedStages.includes("report")
            ? prev.unlockedStages
            : [...prev.unlockedStages, "report"],
          activeStage: "report",
        }));

        await get().generateEvaluationReport();
      },

      generateEvaluationReport: async (forceDemo) => {
        const state = get();
        const assessment = state.injectedAssessment;
        if (!assessment) return false;

        // Allow one-click switch to Instant Demo to cancel an in-flight Live AI evaluation
        if (state.isEvaluating) {
          if (forceDemo === true) {
            get().cancelActiveAiRequest();
          } else {
            return false;
          }
        }

        const useDemo = forceDemo ?? state.demoMode;
        if (forceDemo === true && !state.demoMode) {
          set({ demoMode: true });
        }

        const controller = new AbortController();
        activeEvaluationController = controller;

        set({
          isEvaluating: true,
          evaluationError: null,
          evaluationPhaseText: "Analyzing candidate patch & blast radius...",
        });

        let timer1: ReturnType<typeof setTimeout> | null = null;
        let timer2: ReturnType<typeof setTimeout> | null = null;

        try {
          let report: EvaluationReport;

          if (useDemo) {
            await sleep(190);
            if (controller.signal.aborted || activeEvaluationController !== controller) {
              return false;
            }
            set({ evaluationPhaseText: "Synthesizing optimal reference solution..." });
            await sleep(190);
            if (controller.signal.aborted || activeEvaluationController !== controller) {
              return false;
            }
            set({
              evaluationPhaseText: "Computing engineering rubric & debugging telemetry...",
            });
            await sleep(170);
            if (controller.signal.aborted || activeEvaluationController !== controller) {
              return false;
            }

            report = generateDemoEvaluationReport({
              repository: state.repository,
              bugConfig: state.bugConfig,
              injectedAssessment: assessment,
              candidateFiles: state.candidateFiles,
              telemetry: state.candidateTelemetry,
            });
          } else {
            timer1 = setTimeout(() => {
              if (get().isEvaluating && activeEvaluationController === controller) {
                set({ evaluationPhaseText: "Synthesizing optimal reference solution..." });
              }
            }, 900);
            timer2 = setTimeout(() => {
              if (get().isEvaluating && activeEvaluationController === controller) {
                set({
                  evaluationPhaseText: "Computing engineering rubric & debugging telemetry...",
                });
              }
            }, 2200);

            // Send only hydrated files to keep large-repo payloads compact and fast
            const compactAssessment: InjectedAssessment = {
              ...assessment,
              originalFiles: assessment.originalFiles.filter((f) => f.loaded !== false),
              buggyFiles: assessment.buggyFiles.filter((f) => f.loaded !== false),
            };
            const compactCandidateFiles = state.candidateFiles.filter((f) => f.loaded !== false);

            const response = await fetch("/api/evaluate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                repository: {
                  ...state.repository,
                  files: [],
                },
                bugConfig: state.bugConfig,
                injectedAssessment: compactAssessment,
                candidateFiles: compactCandidateFiles,
                telemetry: state.candidateTelemetry,
              }),
            });

            const payload = (await response.json()) as EvaluationReport & { error?: string };

            if (controller.signal.aborted || activeEvaluationController !== controller) {
              return false;
            }

            if (!response.ok) {
              set({
                isEvaluating: false,
                evaluationPhaseText: null,
                evaluationError:
                  payload.error ?? `Evaluation failed with HTTP ${response.status}.`,
              });
              return false;
            }

            report = payload;
          }

          if (controller.signal.aborted || activeEvaluationController !== controller) {
            return false;
          }

          set({
            evaluationReport: report,
            isEvaluating: false,
            evaluationPhaseText: null,
            evaluationError: null,
          });
          return true;
        } catch (error) {
          if (isAbortLikeError(error) || controller.signal.aborted) {
            return false;
          }
          set({
            isEvaluating: false,
            evaluationPhaseText: null,
            evaluationError:
              error instanceof Error
                ? `Evaluation request failed: ${error.message}`
                : "Network error while contacting the evaluation engine.",
          });
          return false;
        } finally {
          if (timer1) clearTimeout(timer1);
          if (timer2) clearTimeout(timer2);
          if (activeEvaluationController === controller) {
            activeEvaluationController = null;
          }
        }
      },

      resetToNewAssessment: () => {
        set((state) => ({
          activeStage: "setup",
          unlockedStages: ["setup"],
          loadingFilePaths: {},
          fileLoadErrors: {},
          isPreparingInjection: false,
          injectionPhaseText: null,
          injectionError: null,
          injectedAssessment: null,
          candidateFiles: [],
          openTabs: [],
          activeTabPath: null,
          timerPaused: false,
          timeExpired: false,
          latestTestResult: null,
          isRunningTests: false,
          isSubmitting: false,
          lastEditMilestoneAt: {},
          candidateTelemetry: createInitialTelemetry(state.bugConfig.timeLimitMinutes),
          evaluationReport: null,
          isEvaluating: false,
          evaluationPhaseText: null,
          evaluationError: null,
        }));
      },

      resetAssessment: () => {
        get().resetToNewAssessment();
      },
    }),
    {
      name: "faultline-preferences",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        demoMode: state.demoMode,
      }),
    }
  )
);
