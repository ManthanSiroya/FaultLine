"use client";

import { CandidateWorkspaceView } from "@/components/candidate/CandidateWorkspaceView";
import { TopNavBar } from "@/components/layout/TopNavBar";
import { EvaluationReportView } from "@/components/report/EvaluationReportView";
import { RecruiterSetupView } from "@/components/setup/RecruiterSetupView";
import { useAssessmentStore } from "@/store/useAssessmentStore";

export function WorkspaceShell() {
  const activeStage = useAssessmentStore((s) => s.activeStage);

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] dark:bg-[#09090B]">
      <TopNavBar />
      <main className="flex-1">
        {activeStage === "setup" && <RecruiterSetupView />}
        {activeStage === "candidate" && <CandidateWorkspaceView />}
        {activeStage === "report" && <EvaluationReportView />}
      </main>
    </div>
  );
}
