"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useAssessmentStore } from "@/store/useAssessmentStore";

export function WorkspaceQuerySync() {
  const searchParams = useSearchParams();
  const appliedRef = React.useRef(false);

  React.useEffect(() => {
    if (appliedRef.current) return;
    appliedRef.current = true;

    if (searchParams.get("demo") === "true") {
      useAssessmentStore.getState().setDemoMode(true);
    }
  }, [searchParams]);

  return null;
}
