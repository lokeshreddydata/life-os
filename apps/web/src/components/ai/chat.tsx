"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowUp, RefreshCw, Stethoscope } from "lucide-react";
import { askAction, briefingAction, type AskState } from "@/actions/ai";
import { Button } from "@/components/ui/button";

export interface ChatMessage {
  id: string;
  role: string;
  content: string;
  structured: {
    highlights?: string[];
    suggestions?: string[];
    data_used?: string[];
    uncertainty?: string;
    safety_flag?: string;
    period?: { label: string; from: string; to: string } | null;
    error?: string;
  } | null;
}

const STARTERS = ["How did I sleep last week?", "How is my water this month?", "Summarise my habits over the last 30 days", "What changed in November?"];

export function AnswerBody({ m }: { m: Pick<ChatMessage, "content" | "structured"> }) {
  const s = m.structured ?? {};
  if (s.error) return <p role="alert" className="text-[14px] text-text-muted">{m.content}</p>;
  return (
    <div className="space-y-2.5">
      {s.safety_flag === "urgent" ? (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-[13px] text-danger">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" /> This may be urgent. Contact your local emergency number now.
        </p>
      ) : s.safety_flag === "see_professional" ? (
        <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-[13px]">
          <Stethoscope size={15} className="mt-0.5 shrink-0" /> Worth talking to a healthcare professional about this.
        </p>
      ) : null}
      <p className="whitespace-pre-wrap text-[14.5px] leading-6">{m.content}</p>
      {s.highlights?.length ? (
        <div>
          <p className="text-caption font-medium text-text-muted">Highlights</p>
          <ul className="mt-1 space-y-1 text-[14px]">{s.highlights.map((h) => <li key={h} className="flex gap-2"><span className="text-accent">•</span>{h}</li>)}</ul>
        </div>
      ) : null}
      {s.suggestions?.length ? (
        <div>
          <p className="text-caption font-medium text-text-muted">Suggestions</p>
          <ul className="mt-1 space-y-1 text-[14px]">{s.suggestions.map((h) => <li key={h} className="flex gap-2"><span className="text-success">→</span>{h}</li>)}</ul>
        </div>
      ) : null}
      {s.data_used?.length || s.uncertainty || s.period ? (
        <p className="text-caption text-text-subtle">
          {s.period ? `Period: ${s.period.label}. ` : ""}
          {s.data_used?.length ? `Based on: ${s.data_used.join("; ")}. ` : ""}
          {s.uncertainty ?? ""}
        </p>
      ) : null}
    </div>
  );
}

export function Chat({ conversationId, messages, enabled }: { conversationId: string | null; messages: ChatMessage[]; enabled: boolean }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [state, run, pending] = useActionState(async (prev: AskState, form: FormData) => {
    setPendingText(String(form.get("message") ?? ""));
    const r = await askAction(conversationId, prev, form);
    setPendingText(null);
    if (!r.error) formRef.current?.reset();
    if (r.conversationId && r.conversationId !== conversationId) router.push(`/ai?c=${r.conversationId}`);
    return r;
  }, { conversationId });

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pending]);

  return (
    <div className="flex min-h-[60vh] flex-col">
      <div className="flex-1 space-y-4 pb-4" aria-live="polite">
        {!messages.length && !pendingText ? (
          <div className="py-8 text-center">
            <p className="text-[15px] font-medium">Ask about your own data</p>
            <p className="mx-auto mt-1 max-w-sm text-[13px] text-text-muted">Answers use your logs for the period you ask about. Not medical advice.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={!enabled}
                  onClick={() => {
                    const input = formRef.current?.elements.namedItem("message") as HTMLTextAreaElement | null;
                    if (input) {
                      input.value = s;
                      formRef.current?.requestSubmit();
                    }
                  }}
                  className="rounded-full border border-border px-3 py-1.5 text-[13px] text-text-muted hover:text-text disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-[14.5px] text-accent-fg">{m.content}</p>
            </div>
          ) : (
            <div key={m.id} className="max-w-[92%] rounded-2xl rounded-bl-md border border-border bg-surface px-4 py-3" data-testid="ai-answer">
              <AnswerBody m={m} />
            </div>
          ),
        )}
        {pendingText ? (
          <>
            <div className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent/70 px-3.5 py-2 text-[14.5px] text-accent-fg">{pendingText}</p>
            </div>
            <p className="text-[13px] text-text-muted" role="status">Looking at your data…</p>
          </>
        ) : null}
        {state.error && !pending ? <p role="alert" className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-[13px]">{state.error}</p> : null}
        <div ref={endRef} />
      </div>
      <form ref={formRef} action={run} className="sticky bottom-24 flex items-end gap-2 rounded-2xl border border-border bg-surface p-2 shadow-sm lg:bottom-4">
        <textarea
          name="message"
          aria-label="Ask LIFEOS Intelligence"
          required
          maxLength={2000}
          rows={1}
          disabled={!enabled || pending}
          placeholder={enabled ? "Ask about your sleep, habits, water, mood…" : "Turn on LIFEOS Intelligence in Settings first"}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
          className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-[14.5px] outline-none placeholder:text-text-subtle"
        />
        <Button type="submit" size="icon" aria-label="Send" loading={pending} disabled={!enabled}>
          <ArrowUp size={16} />
        </Button>
      </form>
    </div>
  );
}

export function BriefingButton({ kind, refresh, label }: { kind: "daily" | "weekly"; refresh: boolean; label: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-1.5">
      <Button
        variant={refresh ? "ghost" : "secondary"}
        size="sm"
        loading={pending}
        onClick={() =>
          start(async () => {
            const r = await briefingAction(kind, refresh);
            setError(r.error ?? null);
          })
        }
      >
        {refresh ? <RefreshCw size={13} /> : null} {label}
      </Button>
      {error ? <p role="alert" className="text-caption text-warning">{error}</p> : null}
    </div>
  );
}
