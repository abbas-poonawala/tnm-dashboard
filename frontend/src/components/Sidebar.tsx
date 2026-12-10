
import { NavLink } from "react-router-dom";
import {
  Calendar,
  ChartLine,
  BarChart3,
  ShoppingBasket,
  Boxes,
  LayoutDashboard,
  Package,
  Palette,
  Receipt,
  Tags,
  Truck,
  Users,
  PackageArrowBendUpLeft,
} from "lucide-react";

const sections = [
  {
    label: "WORKSPACE",
    items: [
      { name: "Overview", path: "/", icon: LayoutDashboard },
      { name: "Transactions", path: "/transactions", icon: Receipt },
      { name: "Day view", path: "/day", icon: Calendar },
    ],
  },
  {
    label: "ANALYTICS",
    items: [
      { name: "Categories", path: "/categories", icon: Tags },
      { name: "Products", path: "/products", icon: Package },
      { name: "Colour of the Week", path: "/colour-of-the-week", icon: Palette },
      { name: "Basket & cross-sell", path: "/basket", icon: ShoppingBasket },
      { name: "Trends", path: "/trends", icon: ChartLine },
      { name: "Customers", path: "/customers", icon: Users },
      { name: "Profitability", path: "/profitability", icon: BarChart3 },
    ],
  },
  {
    label: "OPERATIONS",
    items: [
      { name: "Inventory", path: "/inventory", icon: Boxes },
      { name: "Restocking", path: "/restocking", icon: PackageArrowBendUpLeft },
      { name: "Suppliers", path: "/suppliers", icon: Truck },
    ],
  },
];

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="brand-mark">B</span>
        <div>
          <strong>B.U.R.H.A.N.</strong>
          <span>Broad Utility Resource Handling Analysis Network</span>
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
                aria-label={item.name}
              >
                <item.icon className="nav-icon" size={17} aria-hidden="true" />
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