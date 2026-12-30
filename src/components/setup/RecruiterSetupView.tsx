"use client";

import * as React from "react";
import { BugConfiguratorPanel } from "@/components/setup/BugConfiguratorPanel";
import { RepoSourcePanel } from "@/components/setup/RepoSourcePanel";
import { CodeInspector } from "@/components/shared/CodeInspector";
import { useAssessmentStore } from "@/store/useAssessmentStore";

export function RecruiterSetupView() {
  const repository = useAssessmentStore((s) => s.repository);
  const activePreviewPath = useAssessmentStore((s) => s.activePreviewPath);
  const targetFilePaths = useAssessmentStore((s) => s.bugConfig.targetFilePaths);
  const loadingFilePaths = useAssessmentStore((s) => s.loadingFilePaths);
  const fileLoadErrors = useAssessmentStore((s) => s.fileLoadErrors);
  const toggleTargetFile = useAssessmentStore((s) => s.toggleTargetFile);
  const hydrateRepoFiles = useAssessmentStore((s) => s.hydrateRepoFiles);

  const activeFile = React.useMemo(
    () => repository.files.find((f) => f.path === activePreviewPath) ?? null,
    [repository.files, activePreviewPath]
  );

  const isActiveTargeted = activeFile ? targetFilePaths.includes(activeFile.path) : false;
  const isActiveLoading = activeFile ? Boolean(loadingFilePaths[activeFile.path]) : false;
  const activeLoadError = activeFile ? fileLoadErrors[activeFile.path] ?? null : null;

  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] grid-cols-1 lg:h-[calc(100vh-3.5rem)] lg:grid-cols-[310px_1fr_360px] lg:overflow-hidden">
      <RepoSourcePanel />
      <CodeInspector
        file={activeFile}
        isTargeted={isActiveTargeted}
        isLoading={isActiveLoading}
        loadError={activeLoadError}
        onToggleTarget={toggleTargetFile}
        onRetryLoad={(path) => void hydrateRepoFiles([path])}
      />
      <BugConfiguratorPanel />
    </div>
  );
}
