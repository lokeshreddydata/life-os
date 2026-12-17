"use client";
import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-[13px] font-medium hover:bg-surface-2"
    >
      <Printer size={15} /> Print
    </button>
  );
}
