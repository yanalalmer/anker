import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/invoices/$invoiceId")({
  component: InvoicePage,
});

function InvoicePage() {
  const { invoiceId } = Route.useParams();

  return (
    <main>
      <h1>Invoice {invoiceId}</h1>
    </main>
  );
}
