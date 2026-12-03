
import { useLocation } from "react-router-dom";

const descriptions: Record<string, string> = {
  "/categories": "Explore performance across your product categories.",
  "/products": "Understand sales and movement at article and shade level.",
  "/inventory": "See stock across Hooks, Loft and Bhiwandi.",
  "/restocking": "Identify shortages and prepare restocking decisions.",
  "/suppliers": "Manage supplier relationships and article mappings.",
  "/customers": "Find customers and explore their purchase history.",
  "/profitability": "Understand revenue, costs and margins.",
};

export default function PlaceholderPage() {
  const location = useLocation();

  return (
    <section className="placeholder-page">
      <p className="eyebrow">WORKSPACE / IN DEVELOPMENT</p>
      <h2>{descriptions[location.pathname] ?? "This section is being built."}</h2>
      <p>
        The structure is ready. We'll connect this section to the
        central data layer as development progresses.
      </p>
      <span className="empty-state-tag">COMING IN A FUTURE PHASE</span>
    </section>
  );
}