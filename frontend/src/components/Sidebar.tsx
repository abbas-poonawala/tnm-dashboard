
import { NavLink } from "react-router-dom";
import "./Sidebar.css";

const sections = [
  {
    label: "WORKSPACE",
    items: [
      { name: "Overview", path: "/", icon: "◫" },
      { name: "Categories", path: "/categories", icon: "▦" },
      { name: "Products", path: "/products", icon: "◇" },
    ],
  },
  {
    label: "OPERATIONS",
    items: [
      { name: "Inventory", path: "/inventory", icon: "▤" },
      { name: "Restocking", path: "/restocking", icon: "↗" },
      { name: "Suppliers", path: "/suppliers", icon: "⌑" },
    ],
  },
  {
    label: "BUSINESS",
    items: [
      { name: "Customers", path: "/customers", icon: "♙" },
      { name: "Profitability", path: "/profitability", icon: "◷" },
    ],
  },
];

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="brand-mark">T</span>
        <div>
          <strong>THREADS & MORE</strong>
          <span>RETAIL INTELLIGENCE</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        {sections.map((section) => (
          <div className="nav-section" key={section.label}>
            <p className="nav-section-label">{section.label}</p>

            {section.items.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/"}
                className={({ isActive }) =>
                  `nav-link ${isActive ? "active" : ""}`
                }
              >
                <span className="nav-icon">{item.icon}</span>
                <span>{item.name}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-store">
          <span className="store-indicator" />
          <div>
            <strong>TNM Store</strong>
            <span>Development environment</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
