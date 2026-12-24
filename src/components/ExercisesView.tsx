"use client";

import { useCallback, useState } from "react";
import { CustomExerciseForm } from "@/components/CustomExerciseForm";
import { ExerciseBrowser } from "@/components/ExerciseBrowser";

export function ExercisesView({ muscle = "" }: { muscle?: string }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);
  return (
    <div>
      <CustomExerciseForm onCreated={refresh} />
      <ExerciseBrowser muscle={muscle} key={refreshKey} refreshKey={refreshKey} />
    </div>
  );
}
