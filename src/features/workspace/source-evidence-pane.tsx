import { AlertCircle, BookOpen, FileText, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { ScrollArea } from "#/components/ui/scroll-area";
import { buildHighlightedSegments } from "#/core/grounding/highlight";
import type { SourceDocument } from "#/domain/invoices/schema";

export interface ActiveSourceHighlight {
  readonly documentId: string;
  readonly field?: string;
  readonly label: string;
  readonly quote: string;
}

export interface SourceEvidencePaneProps {
  readonly activeDocumentId: string;
  readonly activeHighlight: ActiveSourceHighlight | null;
  readonly documents: readonly SourceDocument[];
  readonly onClearHighlight: () => void;
  readonly onSelectDocument: (documentId: string) => void;
}

function DocumentTabButton({
  doc,
  isHighlightedTarget,
  isSelected,
  onSelect,
}: {
  readonly doc: SourceDocument;
  readonly isHighlightedTarget: boolean;
  readonly isSelected: boolean;
  readonly onSelect: (documentId: string) => void;
}) {
  const handleClick = useCallback(() => {
    onSelect(doc.id);
  }, [doc.id, onSelect]);

  return (
    <button
      aria-pressed={isSelected}
      className={
        isSelected
          ? "border-border bg-background text-foreground inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium shadow-xs"
          : "text-muted-foreground hover:bg-muted hover:text-foreground inline-flex items-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-[11px] transition-colors"
      }
      onClick={handleClick}
      type="button"
    >
      {doc.kind === "policy" ? (
        <BookOpen className="size-3" />
      ) : (
        <FileText className="size-3" />
      )}
      <span className="max-w-[170px] truncate">{doc.referenceCode}</span>
      {isHighlightedTarget ? (
        <span
          className="bg-ai-text size-1.5 rounded-full"
          title="Contains active quote"
        />
      ) : null}
    </button>
  );
}

export function SourceEvidencePane({
  activeDocumentId,
  activeHighlight,
  documents,
  onClearHighlight,
  onSelectDocument,
}: SourceEvidencePaneProps) {
  const activeMarkRef = useRef<HTMLElement | null>(null);

  const selectedDoc = useMemo(
    () =>
      documents.find((doc) => doc.id === activeDocumentId) ??
      documents[0] ??
      null,
    [activeDocumentId, documents]
  );

  const highlightForDoc =
    selectedDoc && activeHighlight?.documentId === selectedDoc.id
      ? activeHighlight
      : null;

  const highlightResult = useMemo(() => {
    if (!selectedDoc) {
      return null;
    }
    return buildHighlightedSegments(
      selectedDoc.content,
      highlightForDoc?.quote ?? null
    );
  }, [highlightForDoc?.quote, selectedDoc]);

  useEffect(() => {
    if (highlightResult?.found && activeMarkRef.current) {
      activeMarkRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [highlightResult]);

  return (
    <section
      aria-label="Source evidence and policy rules"
      className="border-border bg-card flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border"
    >
      <div className="border-border bg-muted/30 flex items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex items-center gap-1.5">
          <FileText className="text-muted-foreground size-3.5" />
          <h2 className="text-xs font-semibold tracking-tight">
            Source Evidence &amp; Policies
          </h2>
        </div>
        <span className="text-muted-foreground font-mono text-[10px]">
          {documents.length} source{documents.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="border-border bg-muted/15 flex flex-wrap gap-1 border-b p-2">
        {documents.map((doc) => (
          <DocumentTabButton
            doc={doc}
            isHighlightedTarget={activeHighlight?.documentId === doc.id}
            isSelected={doc.id === selectedDoc?.id}
            key={doc.id}
            onSelect={onSelectDocument}
          />
        ))}
      </div>

      {highlightForDoc ? (
        <div className="border-ai-border bg-ai-surface flex items-start justify-between gap-2 border-b px-3 py-2 text-[11px]">
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex items-center gap-1.5">
              <Badge variant="aiProposed">Grounded Citation</Badge>
              <span className="text-ai-text truncate font-medium">
                {highlightForDoc.label}
              </span>
            </div>
            {highlightResult?.found ? (
              <span className="text-muted-foreground truncate">
                Matched {highlightResult.matchMode} quote: &ldquo;
                {highlightForDoc.quote}&rdquo;
              </span>
            ) : (
              <span className="text-severity-high-text inline-flex items-center gap-1">
                <AlertCircle className="size-3 shrink-0" />
                Exact quote not found verbatim in this document.
              </span>
            )}
          </div>
          <Button
            aria-label="Clear highlight"
            className="size-6 shrink-0"
            onClick={onClearHighlight}
            size="icon"
            variant="ghost"
          >
            <X className="size-3" />
          </Button>
        </div>
      ) : null}

      <ScrollArea className="min-h-0 flex-1">
        {selectedDoc && highlightResult ? (
          <div className="flex flex-col gap-2 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-foreground text-xs font-medium">
                {selectedDoc.title}
              </p>
              <Badge variant="outline">
                {selectedDoc.kind === "policy" ? "Policy Clause" : "Evidence"}
              </Badge>
            </div>
            <pre className="border-border bg-muted/25 text-foreground/90 rounded-md border p-3 font-mono text-[11.5px] leading-relaxed break-words whitespace-pre-wrap">
              {highlightResult.segments.map((segment) =>
                segment.highlighted ? (
                  <mark
                    className="source-quote-mark"
                    data-highlight-active="true"
                    key={`hl-${segment.start}`}
                    ref={activeMarkRef}
                  >
                    {segment.text}
                  </mark>
                ) : (
                  <span key={`txt-${segment.start}`}>{segment.text}</span>
                )
              )}
            </pre>
          </div>
        ) : (
          <div className="text-muted-foreground p-4 text-xs">
            No source documents attached.
          </div>
        )}
      </ScrollArea>
    </section>
  );
}
