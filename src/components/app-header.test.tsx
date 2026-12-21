import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { HeaderRuntimeInfo } from "#/components/app-header";
import { AppHeader } from "#/components/app-header";
import { TooltipProvider } from "#/components/ui/tooltip";
import { invoiceKeys } from "#/domain/invoices/queries";
import {
  applyInvoiceReviewAction,
  getInvoiceById,
} from "#/domain/invoices/repository";

async function renderHeader(runtime: HeaderRuntimeInfo | null = null) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const rootRoute = createRootRoute({
    component: () => (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AppHeader runtime={runtime} />
        </TooltipProvider>
      </QueryClientProvider>
    ),
  });

  const indexRoute = createRoute({
    component: () => <div>Home</div>,
    getParentRoute: () => rootRoute,
    path: "/",
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: rootRoute.addChildren([indexRoute]),
  });

  await router.load();
  render(<RouterProvider router={router} />);
  return { queryClient };
}

describe("AppHeader", () => {
  it("renders Fidacta AI branding, loading badge when runtime is null, and missing-key status when unconfigured", async () => {
    await renderHeader(null);

    expect(screen.getByText("Fidacta AI")).toBeInTheDocument();
    expect(
      screen.getByText("Invoice Compliance Workbench")
    ).toBeInTheDocument();
    expect(screen.getByTestId("header-model-badge")).toHaveTextContent(
      "Loading..."
    );
    expect(screen.getByText("Checking API...")).toBeInTheDocument();
  });

  it("displays API Key Missing badge when runtime responds with configured: false", async () => {
    await renderHeader({
      baseUrlHost: "openrouter.ai",
      configured: false,
      model: "openai/gpt-4o-mini",
    });

    expect(screen.getByText("API Key Missing")).toBeInTheDocument();
  });

  it("displays configured model name and Live API badge when runtime is active", async () => {
    await renderHeader({
      baseUrlHost: "openrouter.ai",
      configured: true,
      model: "openai/gpt-4o-mini",
    });

    expect(screen.getByTestId("header-model-badge")).toHaveTextContent(
      "openai/gpt-4o-mini"
    );
    expect(screen.getByText("Live API")).toBeInTheDocument();
  });

  it("resets mutated invoice state and refreshes QueryClient cache on Reset Invoices click", async () => {
    const user = userEvent.setup();

    applyInvoiceReviewAction("INV-2026-0148", {
      field: "amount",
      timestamp: "2026-12-21T09:00:00.000Z",
      type: "MANUAL_EDIT_FIELD",
      value: "648.50",
    });
    expect(getInvoiceById("INV-2026-0148")?.review.fields.amount).toBe(
      "648.50"
    );

    const { queryClient } = await renderHeader({
      baseUrlHost: "openrouter.ai",
      configured: false,
      model: "openai/gpt-4o-mini",
    });

    await user.click(screen.getByRole("button", { name: "Reset Invoices" }));

    await waitFor(() => {
      expect(getInvoiceById("INV-2026-0148")?.review.fields.amount).toBe(
        "412.00"
      );
    });

    expect(
      queryClient.getQueryData(invoiceKeys.detail("INV-2026-0148"))
    ).toMatchObject({
      id: "INV-2026-0148",
      review: { fields: { amount: "412.00" } },
    });
  });
});
