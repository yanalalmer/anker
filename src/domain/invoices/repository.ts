import { z } from "zod";
import type { ReviewAction } from "#/core/audit/reducer";
import { reviewStateReducer } from "#/core/audit/reducer";
import type { InvoiceRecord } from "./schema";
import { createSeedInvoices } from "./seed";

export const INVOICES_STORAGE_KEY = "fidacta.compliance.invoices.v1";

const storedEnvelopeSchema = z.object({
  invoices: z.array(z.unknown()),
  version: z.literal(1),
});

let memoryStore: InvoiceRecord[] = createSeedInvoices();

function isValidInvoiceShape(candidate: unknown): candidate is InvoiceRecord {
  if (typeof candidate !== "object" || candidate === null) {
    return false;
  }
  const record = candidate as Record<string, unknown>;
  if (
    typeof record.id !== "string" ||
    typeof record.title !== "string" ||
    !Array.isArray(record.documents) ||
    typeof record.review !== "object" ||
    record.review === null
  ) {
    return false;
  }
  const review = record.review as Record<string, unknown>;
  return typeof review.fields === "object" && review.fields !== null;
}

function readFromStorage(): InvoiceRecord[] | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(INVOICES_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsedJson: unknown = JSON.parse(raw);
    const envelope = storedEnvelopeSchema.safeParse(parsedJson);
    if (!envelope.success) {
      return null;
    }
    const valid = envelope.data.invoices.filter(isValidInvoiceShape);
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

function writeToStorage(invoices: readonly InvoiceRecord[]): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(
      INVOICES_STORAGE_KEY,
      JSON.stringify({ invoices, version: 1 })
    );
  } catch {
    // Ignore storage quota errors in restricted browsing contexts.
  }
}

function ensureStore(): InvoiceRecord[] {
  const persisted = readFromStorage();
  if (persisted) {
    memoryStore = persisted;
  }
  return memoryStore;
}

export function listInvoices(): InvoiceRecord[] {
  return ensureStore().map((invoice) => ({ ...invoice }));
}

export function getInvoiceById(invoiceId: string): InvoiceRecord | null {
  const found = ensureStore().find((invoice) => invoice.id === invoiceId);
  return found ? { ...found } : null;
}

export function applyInvoiceReviewAction(
  invoiceId: string,
  action: ReviewAction
): InvoiceRecord {
  const current = ensureStore();
  const target = current.find((invoice) => invoice.id === invoiceId);

  if (!target) {
    throw new Error(`Invoice not found: ${invoiceId}`);
  }

  const nextReview = reviewStateReducer(target.review, action);
  const updatedInvoice: InvoiceRecord = {
    ...target,
    review: nextReview,
  };

  memoryStore = current.map((invoice) =>
    invoice.id === invoiceId ? updatedInvoice : invoice
  );
  writeToStorage(memoryStore);
  return updatedInvoice;
}

export function resetDemoInvoices(): InvoiceRecord[] {
  memoryStore = createSeedInvoices();
  writeToStorage(memoryStore);
  return memoryStore.map((invoice) => ({ ...invoice }));
}
