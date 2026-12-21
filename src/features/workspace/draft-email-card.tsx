import { CheckCircle2, Mail, XCircle } from "lucide-react";
import type { ChangeEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Textarea } from "#/components/ui/textarea";
import type {
  FollowUpDraftRecord,
  FollowUpDraftStatus,
} from "#/core/audit/types";

export interface DraftEditPayload {
  readonly body: string;
  readonly recipient: string;
  readonly subject: string;
}

export interface DraftEmailCardProps {
  readonly disabled?: boolean;
  readonly draft: FollowUpDraftRecord;
  readonly onApproveDraft: () => void;
  readonly onRejectDraft: () => void;
  readonly onUpdateDraft: (draft: DraftEditPayload) => void;
}

function getDraftBadgeVariant(
  status: FollowUpDraftStatus
): "humanVerified" | "highSeverity" | "aiProposed" {
  if (status === "approved") {
    return "humanVerified";
  }
  if (status === "rejected") {
    return "highSeverity";
  }
  return "aiProposed";
}

function getDraftBadgeLabel(status: FollowUpDraftStatus): string {
  if (status === "approved") {
    return "Approved & Ready";
  }
  if (status === "rejected") {
    return "Discarded";
  }
  return "AI Draft";
}

export function DraftEmailCard({
  disabled = false,
  draft,
  onApproveDraft,
  onRejectDraft,
  onUpdateDraft,
}: DraftEmailCardProps) {
  const [recipient, setRecipient] = useState(draft.recipient);
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);

  useEffect(() => {
    setRecipient(draft.recipient);
    setSubject(draft.subject);
    setBody(draft.body);
  }, [draft.body, draft.recipient, draft.subject]);

  const isDirty =
    recipient !== draft.recipient ||
    subject !== draft.subject ||
    body !== draft.body;

  const isReadOnly = disabled || draft.status === "approved";

  const handleRecipientChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setRecipient(event.target.value);
    },
    []
  );

  const handleSubjectChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setSubject(event.target.value);
    },
    []
  );

  const handleBodyChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      setBody(event.target.value);
    },
    []
  );

  const handleSave = useCallback(() => {
    onUpdateDraft({ body, recipient, subject });
  }, [body, onUpdateDraft, recipient, subject]);

  const handleApprove = useCallback(() => {
    if (isDirty) {
      onUpdateDraft({ body, recipient, subject });
    }
    onApproveDraft();
  }, [body, isDirty, onApproveDraft, onUpdateDraft, recipient, subject]);

  return (
    <div className="border-border bg-background flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Mail className="text-muted-foreground size-3.5" />
          <span className="text-xs font-semibold">Clarification Draft</span>
        </div>
        <Badge variant={getDraftBadgeVariant(draft.status)}>
          {getDraftBadgeLabel(draft.status)}
        </Badge>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-1 text-[11px]">
          <label
            className="text-muted-foreground font-medium"
            htmlFor="draft-recipient"
          >
            Recipient
          </label>
          <Input
            disabled={isReadOnly}
            id="draft-recipient"
            onChange={handleRecipientChange}
            value={recipient}
          />
        </div>

        <div className="flex flex-col gap-1 text-[11px]">
          <label
            className="text-muted-foreground font-medium"
            htmlFor="draft-subject"
          >
            Subject
          </label>
          <Input
            disabled={isReadOnly}
            id="draft-subject"
            onChange={handleSubjectChange}
            value={subject}
          />
        </div>

        <div className="flex flex-col gap-1 text-[11px]">
          <label
            className="text-muted-foreground font-medium"
            htmlFor="draft-body"
          >
            Message Body
          </label>
          <Textarea
            className="min-h-[168px] font-sans leading-relaxed"
            disabled={isReadOnly}
            id="draft-body"
            onChange={handleBodyChange}
            value={body}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <span className="text-muted-foreground text-[10px]">References:</span>
        {draft.referencedIssues.map((issueId) => (
          <Badge
            className="font-mono text-[10px]"
            key={issueId}
            variant="outline"
          >
            {issueId}
          </Badge>
        ))}
      </div>

      <div className="border-border flex flex-wrap items-center gap-2 border-t pt-2.5">
        {isDirty && !isReadOnly ? (
          <Button onClick={handleSave} size="sm" variant="outline">
            Save Draft Edits
          </Button>
        ) : null}
        {draft.status === "approved" ? null : (
          <Button disabled={disabled} onClick={handleApprove} size="sm">
            <CheckCircle2 />
            Approve &amp; Mark Ready
          </Button>
        )}
        {draft.status === "pending" ? (
          <Button
            disabled={disabled}
            onClick={onRejectDraft}
            size="sm"
            variant="ghost"
          >
            <XCircle />
            Discard
          </Button>
        ) : null}
      </div>
    </div>
  );
}
