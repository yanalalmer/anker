import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: HomePage });

function HomePage() {
  return (
    <main>
      <h1>homepage</h1>
      <Link params={{ invoiceId: "123" }} to="/invoices/$invoiceId">
        View Invoice 123
      </Link>
    </main>
  );
}
