"use client";
import { useTransition } from "react";
import { setTrackerActiveAction } from "@/actions/lifestyle";
import { Button } from "@/components/ui/button";

export function TrackerToggle({ id, active }: { id: string; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => void (await setTrackerActiveAction(id, !active)))}>
      {active ? "Pause" : "Resume"}
    </Button>
  );
}
