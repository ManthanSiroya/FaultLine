import { Suspense } from "react";
import { WorkspaceQuerySync } from "@/components/layout/WorkspaceQuerySync";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";

export default function WorkspacePage() {
  return (
    <>
      <Suspense fallback={null}>
        <WorkspaceQuerySync />
      </Suspense>
      <WorkspaceShell />
    </>
  );
}
