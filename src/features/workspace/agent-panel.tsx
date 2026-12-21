import {
  Activity,
  Bot,
  ClipboardList,
  Loader2,
  Mail,
  Play,
  Send,
  Sparkles,
} from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useState } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { ScrollArea } from "#/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import type { PublicAiRuntimeInfo } from "#/core/ai/config";
import type { AgentAction } from "#/core/ai/types";
import type { ReviewRecordState } from "#/core/audit/types";
import type { AgentRunStatus } from "#/domain/invoices/queries";
import { AuditLogItem } from "./audit-log-item";
import type { DraftEditPayload } from "./draft-email-card";
import { DraftEmailCard } from "./draft-email-card";
import { TraceStepItem } from "./trace-step-item";

export type WorkspacePanelTab = "trace" | "draft" | "audit";

export interface AgentPanelProps {
  readonly activeTab: WorkspacePanelTab;
  readonly onApproveDraft: () => void;
  readonly onRejectDraft: () => void;
  readonly onRunAgent: (action: AgentAction, instruction?: string) => void;
  readonly onSelectTraceDocument: (documentId: string) => void;
  readonly onTabChange: (tab: WorkspacePanelTab) => void;
  readonly onUpdateDraft: (draft: DraftEditPayload) => void;
  readonly review: ReviewRecordState;
  readonly runStatus: AgentRunStatus;
  readonly runtime: PublicAiRuntimeInfo | null;
}

export function AgentPanel({
  activeTab,
  onApproveDraft,
  onRejectDraft,
  onRunAgent,
  onSelectTraceDocument,
  onTabChange,
  onUpdateDraft,
  review,
  runStatus,
  runtime,
}: AgentPanelProps) {
  const [instruction, setInstruction] = useState("");
  const configuredModel =
    review.lastRunModel ?? runtime?.model ?? "Loading model...";
  const isConfigured = runtime?.configured ?? false;
  const isFinalized = Boolean(review.finalizedAt);
  const isDisabled = runStatus.isRunning || isFinalized || !isConfigured;

  const handleRunPolicyCheck = useCallback(() => {
    onRunAgent("check_policy");
  }, [onRunAgent]);

  const handleRunDraft = useCallback(() => {
    onRunAgent("draft_followup");
  }, [onRunAgent]);

  const handleInstructionChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setInstruction(event.target.value);
    },
    []
  );

  const handleCustomSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = instruction.trim();
      if (trimmed.length === 0 || runStatus.isRunning) {
        return;
      }
      onRunAgent("custom", trimmed);
      setInstruction("");
    },
    [instruction, onRunAgent, runStatus.isRunning]
  );

  const handleTabValueChange = useCallback(
    (value: string) => {
      onTabChange(value as WorkspacePanelTab);
    },
    [onTabChange]
  );

  const pendingDraftIndicator = review.draft?.status === "pending";

  return (
    <section
      aria-label="Agent controls, execution trace, and audit log"
      className="border-border bg-card flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border"
    >
      <div className="border-border bg-muted/25 flex flex-col gap-2.5 border-b p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="text-ai-trace-text size-3.5" />
            <h2 className="text-xs font-semibold tracking-tight">
              Agent Controls &amp; Audit
            </h2>
          </div>
          <Badge variant={isConfigured ? "humanVerified" : "aiProposed"}>
            {isConfigured ? "Live API" : "Key Required"}
          </Badge>
        </div>

        {runtime && !isConfigured ? (
          <div className="border-ai-border bg-ai-surface text-ai-text rounded-md border px-2.5 py-2 text-[11px]">
            Set{" "}
            <code className="font-mono font-semibold">OPENROUTER_API_KEY</code>{" "}
            in <code className="font-mono">.env.local</code> to enable live
            OpenRouter analysis.
          </div>
        ) : null}

        <div className="flex flex-wrap gap-1.5">
          <Button
            className="flex-1"
            disabled={isDisabled}
            onClick={handleRunPolicyCheck}
            size="sm"
          >
            {runStatus.isRunning ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Play />
            )}
            Run Policy &amp; Document Check
          </Button>
          <Button
            disabled={isDisabled}
            onClick={handleRunDraft}
            size="sm"
            variant="outline"
          >
            <Mail />
            Draft Clarification Email
          </Button>
        </div>

        <form
          className="flex items-center gap-1.5"
          onSubmit={handleCustomSubmit}
        >
          <Input
            aria-label="Contextual agent instruction"
            disabled={isDisabled}
            onChange={handleInstructionChange}
            placeholder='Ask agent (e.g. "Re-check VAT rules")'
            value={instruction}
          />
          <Button
            aria-label="Run contextual instruction"
            disabled={isDisabled || instruction.trim().length === 0}
            size="icon"
            type="submit"
            variant="outline"
          >
            <Send />
          </Button>
        </form>
      </div>

      <Tabs
        className="flex min-h-0 flex-1 flex-col gap-0"
        onValueChange={handleTabValueChange}
        value={activeTab}
      >
        <div className="border-border bg-muted/15 border-b px-3 py-2">
          <TabsList className="w-full">
            <TabsTrigger className="flex-1" value="trace">
              <Activity className="size-3" />
              Trace
            </TabsTrigger>
            <TabsTrigger className="flex-1" value="draft">
              <Mail className="size-3" />
              Draft
              {pendingDraftIndicator ? (
                <span className="bg-ai-text size-1.5 rounded-full" />
              ) : null}
            </TabsTrigger>
            <TabsTrigger className="flex-1" value="audit">
              <ClipboardList className="size-3" />
              Audit ({review.auditLog.length})
            </TabsTrigger>
          </TabsList>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          <TabsContent className="p-3" value="trace">
            <div className="flex flex-col gap-3">
              <div className="border-ai-trace-border bg-ai-trace-surface flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-[11px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Bot className="text-ai-trace-text size-3.5 shrink-0" />
                  <span className="text-ai-trace-text font-medium">Model:</span>
                  <span
                    className="text-foreground truncate font-mono text-[10.5px]"
                    data-testid="execution-trace-model"
                  >
                    {configuredModel}
                  </span>
                </div>
                <span className="text-ai-trace-text shrink-0 font-mono text-[10px]">
                  {runtime?.baseUrlHost ?? "openrouter.ai"}
                </span>
              </div>

              {runStatus.error ? (
                <div
                  className="border-severity-high-border bg-severity-high-surface text-severity-high-text rounded-md border p-2.5 text-[11px]"
                  role="alert"
                >
                  {runStatus.error}
                </div>
              ) : null}

              {runStatus.summary ? (
                <div className="border-border bg-muted/40 text-foreground rounded-md border p-2.5 text-[11px]">
                  {runStatus.summary}
                </div>
              ) : null}

              {review.trace.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-xs">
                  No agent run yet. Click{" "}
                  <strong className="text-foreground font-medium">
                    Run Policy &amp; Document Check
                  </strong>{" "}
                  to inspect evidence and queue structured proposals.
                </p>
              ) : (
                <ol className="flex flex-col gap-2">
                  {review.trace.map((step) => (
                    <TraceStepItem
                      key={step.stepId}
                      onOpenDocument={onSelectTraceDocument}
                      step={step}
                    />
                  ))}
                </ol>
              )}
            </div>
          </TabsContent>

          <TabsContent className="p-3" value="draft">
            {review.draft ? (
              <DraftEmailCard
                disabled={isFinalized}
                draft={review.draft}
                onApproveDraft={onApproveDraft}
                onRejectDraft={onRejectDraft}
                onUpdateDraft={onUpdateDraft}
              />
            ) : (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <Mail className="text-muted-foreground size-5" />
                <p className="text-muted-foreground max-w-[240px] text-xs">
                  No follow-up draft generated yet. Use{" "}
                  <strong className="text-foreground font-medium">
                    Draft Clarification Email
                  </strong>{" "}
                  to prepare a grounded message.
                </p>
              </div>
            )}
          </TabsContent>

          <TabsContent className="p-3" value="audit">
            {review.auditLog.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-xs">
                Every AI proposal and human decision is appended here immutably.
              </p>
            ) : (
              <ol
                aria-label="Immutable audit trail"
                className="flex flex-col gap-2"
              >
                {[...review.auditLog].reverse().map((entry) => (
                  <AuditLogItem entry={entry} key={entry.id} />
                ))}
              </ol>
            )}
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </section>
  );
}
