import type { Metadata } from "next";
import Link from "next/link";
import { Bot, Lock, MessageSquarePlus, Sparkles } from "lucide-react";
import { getConversation, latestInsights, listConversations, type AiInsight } from "@lifeos/database";
import { deleteConversationAction } from "@/actions/ai";
import { requireProfile } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/health/range-tabs";
import { AnswerBody, BriefingButton, Chat, type ChatMessage } from "@/components/ai/chat";
import { ConfirmDelete } from "@/components/lifestyle/confirm-delete";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "LIFEOS Intelligence" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function Briefing({ title, insight, kind, enabled }: { title: string; insight: AiInsight | null; kind: "daily" | "weekly"; enabled: boolean }) {
  const c = insight?.content as ChatMessage["structured"] & { answer?: string };
  return (
    <Card aria-label={title}>
      <CardHeader
        icon={<Sparkles size={16} />}
        title={title}
        subtitle={insight ? (kind === "daily" ? `For ${fmtDate(insight.period_start!)}` : `${fmtDate(insight.period_start!)} – ${fmtDate(insight.period_end!)}`) : undefined}
        action={insight && enabled ? <BriefingButton kind={kind} refresh label="Refresh" /> : undefined}
      />
      {insight && c?.answer ? (
        <AnswerBody m={{ content: c.answer, structured: c }} />
      ) : enabled ? (
        <div className="space-y-2">
          <p className="text-[13px] text-text-muted">{kind === "daily" ? "A short look at yesterday, with ideas for today." : "Last week compared with the week before."}</p>
          <BriefingButton kind={kind} refresh={false} label={kind === "daily" ? "Create today's briefing" : "Create weekly summary"} />
        </div>
      ) : (
        <p className="text-[13px] text-text-muted">Available when LIFEOS Intelligence is on.</p>
      )}
    </Card>
  );
}

export default async function AiPage({ searchParams }: PageProps<"/ai">) {
  const { supabase, profile } = await requireProfile();
  const sp = await searchParams;
  const c = typeof sp.c === "string" && UUID.test(sp.c) ? sp.c : null;
  const enabled = profile.ai_enabled;
  const [conversations, current, insights] = await Promise.all([
    listConversations(supabase),
    c ? getConversation(supabase, c) : null,
    latestInsights(supabase),
  ]);

  return (
    <div className="space-y-5 lo-fade-in">
      <PageHeader title="LIFEOS Intelligence" subtitle="Answers and briefings from your own tracked data. Not medical advice." />

      {!enabled ? (
        <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-text-muted"><Lock size={16} /></span>
            <div>
              <p className="text-[15px] font-medium">LIFEOS Intelligence is off</p>
              <p className="text-[13px] text-text-muted">
                When you turn it on, daily totals for the period you ask about (sleep, water, steps, weight, mood, habits) are sent to the AI service to answer. Notes, meal descriptions and health records are never sent, and journals only if you allow it separately.
              </p>
            </div>
          </div>
          <Link href="/settings" className="inline-flex h-10 shrink-0 items-center rounded-xl bg-accent px-4 text-sm font-medium text-accent-fg">Turn on in Settings</Link>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[300px_1fr]">
        <div className="space-y-5">
          <Briefing title="Daily briefing" insight={insights.daily} kind="daily" enabled={enabled} />
          <Briefing title="Weekly summary" insight={insights.weekly} kind="weekly" enabled={enabled} />
          <Card>
            <CardHeader
              icon={<Bot size={16} />}
              title="Conversations"
              action={
                <Link href="/ai" className="inline-flex items-center gap-1 text-[13px] text-accent" aria-label="New conversation">
                  <MessageSquarePlus size={15} /> New
                </Link>
              }
            />
            {conversations.length ? (
              <ul className="space-y-0.5">
                {conversations.map((conv) => (
                  <li key={conv.id} className={cn("flex items-center gap-1 rounded-lg pr-1", conv.id === c && "bg-surface-2")}>
                    <Link href={`/ai?c=${conv.id}`} className="min-w-0 flex-1 truncate px-2.5 py-2 text-[13.5px]" aria-current={conv.id === c ? "page" : undefined}>
                      {conv.title ?? "Conversation"}
                    </Link>
                    <ConfirmDelete action={deleteConversationAction.bind(null, conv.id)} label={`Delete conversation ${conv.title ?? ""}`} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-text-muted">No conversations yet.</p>
            )}
          </Card>
        </div>

        <Card className="p-4 sm:p-5">
          <Chat
            key={c ?? "new"}
            conversationId={current ? c : null}
            enabled={enabled}
            messages={(current?.messages ?? []).map((m) => ({ id: m.id, role: m.role, content: m.content, structured: m.structured as ChatMessage["structured"] }))}
          />
        </Card>
      </div>
    </div>
  );
}
