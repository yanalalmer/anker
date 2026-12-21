import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
