import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { fetchAiRuntime, streamAgentAnalysis } from "#/core/ai/client";
import type { PublicAiRuntimeInfo } from "#/core/ai/config";
import type { AgentAction, AgentStreamEvent } from "#/core/ai/types";
import type { ReviewAction } from "#/core/audit/reducer";
import { reviewStateReducer } from "#/core/audit/reducer";
import {
  applyInvoiceReviewAction,
  getInvoiceById,
  listInvoices,
  resetDemoInvoices,
} from "./repository";
import type { InvoiceRecord } from "./schema";

export const invoiceKeys = {
  all: ["invoices"] as const,
  detail: (id: string) => ["invoices", id] as const,
  runtime: ["ai-runtime"] as const,
};

export function useAiRuntimeQuery() {
  return useQuery<PublicAiRuntimeInfo>({
    queryFn: fetchAiRuntime,
    queryKey: invoiceKeys.runtime,
    retry: 1,
    staleTime: 60_000,
  });
}

export function useInvoicesQuery() {
  return useQuery<InvoiceRecord[]>({
    queryFn: () => listInvoices(),
    queryKey: invoiceKeys.all,
    staleTime: 0,
  });
}

export function useInvoiceQuery(invoiceId: string) {
  return useQuery<InvoiceRecord | null>({
    queryFn: () => getInvoiceById(invoiceId),
    queryKey: invoiceKeys.detail(invoiceId),
    staleTime: 0,
  });
}

interface InvoiceMutationContext {
  readonly previousItem: InvoiceRecord | null | undefined;
  readonly previousList: InvoiceRecord[] | undefined;
}

export function useDispatchInvoiceActionMutation(invoiceId: string) {
  const queryClient = useQueryClient();

  return useMutation<
    InvoiceRecord,
    Error,
    ReviewAction,
    InvoiceMutationContext
  >({
    mutationFn: (action: ReviewAction) =>
      Promise.resolve(applyInvoiceReviewAction(invoiceId, action)),
    onError: (_error, _action, context) => {
      if (context?.previousItem !== undefined) {
        queryClient.setQueryData(
          invoiceKeys.detail(invoiceId),
          context.previousItem
        );
      }
      if (context?.previousList !== undefined) {
        queryClient.setQueryData(invoiceKeys.all, context.previousList);
      }
    },
    onMutate: async (action) => {
      await queryClient.cancelQueries({ queryKey: invoiceKeys.all });
      await queryClient.cancelQueries({
        queryKey: invoiceKeys.detail(invoiceId),
      });

      const previousList = queryClient.getQueryData<InvoiceRecord[]>(
        invoiceKeys.all
      );
      const previousItem = queryClient.getQueryData<InvoiceRecord | null>(
        invoiceKeys.detail(invoiceId)
      );

      if (previousItem) {
        const optimistic: InvoiceRecord = {
          ...previousItem,
          review: reviewStateReducer(previousItem.review, action),
        };
        queryClient.setQueryData(invoiceKeys.detail(invoiceId), optimistic);
        if (previousList) {
          queryClient.setQueryData(
            invoiceKeys.all,
            previousList.map((item) =>
              item.id === invoiceId ? optimistic : item
            )
          );
        }
      }

      return { previousItem, previousList };
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(invoiceKeys.detail(invoiceId), updated);
      queryClient.setQueryData<InvoiceRecord[]>(invoiceKeys.all, (current) => {
        if (!current) {
          return [updated];
        }
        return current.map((item) => (item.id === updated.id ? updated : item));
      });
    },
  });
}

export function useResetInvoicesMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => Promise.resolve(resetDemoInvoices()),
    onSuccess: (fresh) => {
      queryClient.setQueryData(invoiceKeys.all, fresh);
      for (const item of fresh) {
        queryClient.setQueryData(invoiceKeys.detail(item.id), item);
      }
    },
  });
}

export interface AgentRunStatus {
  readonly error: string | null;
  readonly isRunning: boolean;
  readonly summary: string | null;
}

export function useRunAgentAnalysis(invoiceId: string) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AgentRunStatus>({
    error: null,
    isRunning: false,
    summary: null,
  });

  const commitAction = useCallback(
    (action: ReviewAction) => {
      const updated = applyInvoiceReviewAction(invoiceId, action);
      queryClient.setQueryData(invoiceKeys.detail(invoiceId), updated);
      queryClient.setQueryData<InvoiceRecord[]>(invoiceKeys.all, (current) => {
        if (!current) {
          return [updated];
        }
        return current.map((item) => (item.id === updated.id ? updated : item));
      });
    },
    [invoiceId, queryClient]
  );

  const run = useCallback(
    async (params: {
      readonly action: AgentAction;
      readonly instruction?: string;
      readonly onDraftGenerated?: () => void;
    }) => {
      const invoice = getInvoiceById(invoiceId);
      if (!invoice) {
        return;
      }

      setStatus({ error: null, isRunning: true, summary: null });

      let activeModel = invoice.review.lastRunModel ?? "configured-model";

      const handleEvent = (event: AgentStreamEvent) => {
        switch (event.type) {
          case "run_started": {
            activeModel = event.model;
            commitAction({
              model: activeModel,
              type: "RESET_TRACE",
            });
            break;
          }
          case "trace_step": {
            commitAction({
              model: activeModel,
              step: {
                detail: event.detail,
                documentId: event.documentId,
                label: event.label,
                status: event.status,
                stepId: event.stepId,
                timestamp: event.timestamp,
              },
              type: "RECORD_TRACE_STEP",
            });
            break;
          }
          case "tool_result": {
            if (event.toolName === "flag_discrepancy") {
              commitAction({
                model: event.model,
                payload: event.payload,
                timestamp: event.timestamp,
                type: "APPLY_AI_DISCREPANCY",
              });
            } else if (event.toolName === "propose_field_update") {
              commitAction({
                model: event.model,
                payload: event.payload,
                timestamp: event.timestamp,
                type: "APPLY_AI_PROPOSAL",
              });
            } else {
              commitAction({
                model: event.model,
                payload: event.payload,
                timestamp: event.timestamp,
                type: "APPLY_AI_DRAFT",
              });
              params.onDraftGenerated?.();
            }
            break;
          }
          case "run_completed": {
            setStatus({
              error: null,
              isRunning: false,
              summary: event.summary,
            });
            break;
          }
          case "run_error": {
            setStatus({
              error: event.message,
              isRunning: false,
              summary: null,
            });
            break;
          }
          default:
            break;
        }
      };

      try {
        await streamAgentAnalysis(
          {
            action: params.action,
            instruction: params.instruction,
            invoiceId: invoice.id,
            invoiceSnapshot: {
              documents: invoice.documents.map((doc) => ({
                content: doc.content,
                id: doc.id,
                kind: doc.kind,
                title: doc.title,
              })),
              existingDiscrepancyIds: invoice.review.discrepancies.map(
                (item) => item.id
              ),
              fields: invoice.review.fields,
              id: invoice.id,
              submitterName: invoice.submitterName,
              vendorEmail: invoice.vendorEmail,
            },
          },
          handleEvent
        );

        setStatus((current) =>
          current.isRunning ? { ...current, isRunning: false } : current
        );
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Unable to complete agent run.";
        setStatus({ error: message, isRunning: false, summary: null });
      }
    },
    [commitAction, invoiceId]
  );

  return { run, status };
}
