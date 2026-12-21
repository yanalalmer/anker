import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyInvoiceReviewAction,
  getInvoiceById,
  INVOICES_STORAGE_KEY,
  listInvoices,
  resetDemoInvoices,
} from "#/domain/invoices/repository";

function createMemoryLocalStorage() {
  const store = new Map<string, string>();
  return {
    clear: () => {
      store.clear();
    },
    getItem: (key: string) => store.get(key) ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetDemoInvoices();
});

describe("invoice repository (SSR & memory mode)", () => {
  it("lists seeded invoices, looks up by ID, and returns null for unknown IDs", () => {
    const invoices = listInvoices();
    expect(invoices).toHaveLength(7);

    const found = getInvoiceById("INV-2026-0148");
    expect(found?.review.fields.vendor).toBe("Brasserie Nordique SAS");

    expect(getInvoiceById("INV-9999-0000")).toBeNull();
  });

  it("throws a descriptive error when applying an action to a missing invoice", () => {
    expect(() =>
      applyInvoiceReviewAction("INV-MISSING", {
        field: "amount",
        timestamp: "2026-12-21T08:00:00.000Z",
        type: "MANUAL_EDIT_FIELD",
        value: "500.00",
      })
    ).toThrow("Invoice not found: INV-MISSING");
  });
});

describe("invoice repository (browser localStorage persistence)", () => {
  it("persists review mutations to localStorage and restores seed state on reset", () => {
    const localStorage = createMemoryLocalStorage();
    vi.stubGlobal("window", { localStorage });

    const updated = applyInvoiceReviewAction("INV-2026-0148", {
      field: "amount",
      reviewer: "Senior Reviewer",
      timestamp: "2026-12-21T08:00:00.000Z",
      type: "MANUAL_EDIT_FIELD",
      value: "648.50",
    });

    expect(updated.review.fields.amount).toBe("648.50");
    expect(updated.review.fieldProvenance.amount).toBe("human_verified");

    const rawStored = localStorage.getItem(INVOICES_STORAGE_KEY);
    expect(rawStored).not.toBeNull();

    const reloaded = getInvoiceById("INV-2026-0148");
    expect(reloaded?.review.fields.amount).toBe("648.50");

    const reset = resetDemoInvoices();
    expect(
      reset.find((item) => item.id === "INV-2026-0148")?.review.fields.amount
    ).toBe("412.00");
  });

  it("recovers gracefully from malformed JSON, invalid envelope versions, invalid records, and storage quota errors", () => {
    const localStorage = createMemoryLocalStorage();
    vi.stubGlobal("window", { localStorage });

    // Malformed JSON
    localStorage.setItem(INVOICES_STORAGE_KEY, "{not-valid-json");
    expect(listInvoices()).toHaveLength(7);

    // Invalid schema version
    localStorage.setItem(
      INVOICES_STORAGE_KEY,
      JSON.stringify({ invoices: [], version: 99 })
    );
    expect(listInvoices()).toHaveLength(7);

    // Invalid record shapes inside valid envelope
    localStorage.setItem(
      INVOICES_STORAGE_KEY,
      JSON.stringify({
        invoices: [
          null,
          { id: "bad" },
          { documents: [], id: "x", review: {}, title: "t" },
        ],
        version: 1,
      })
    );
    expect(listInvoices()).toHaveLength(7);

    // QuotaExceededError during setItem does not throw
    const failingStorage = {
      ...localStorage,
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    vi.stubGlobal("window", { localStorage: failingStorage });

    expect(() =>
      applyInvoiceReviewAction("INV-2026-0142", {
        field: "vendor",
        timestamp: "2026-12-21T08:00:00.000Z",
        type: "MANUAL_EDIT_FIELD",
        value: "Linear Orbit EU GmbH",
      })
    ).not.toThrow();
  });
});
