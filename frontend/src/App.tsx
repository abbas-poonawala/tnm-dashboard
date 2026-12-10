import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import DashboardLayout from "./layouts/DashboardLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import RouteFallback from "./components/RouteFallback";
import { AuthProvider } from "./context/AuthContext";

const Overview = lazy(() => import("./pages/Overview"));
const Categories = lazy(() => import("./pages/Categories"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Products = lazy(() => import("./pages/Products"));
const ColourOfWeek = lazy(() => import("./pages/ColourOfWeek"));
const Customers = lazy(() => import("./pages/Customers"));
const Profitability = lazy(() => import("./pages/Profitability"));
const Restocking = lazy(() => import("./pages/Restocking"));
const Suppliers = lazy(() => import("./pages/Suppliers"));
const Transactions = lazy(() => import("./pages/Transactions"));
const Basket = lazy(() => import("./pages/Basket"));
const Login = lazy(() => import("./pages/Login"));
const DayView = lazy(() => import("./pages/DayView"));
const Trends = lazy(() => import("./pages/Trends"));

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/login" element={<Login />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route path="/" element={<Overview />} />
                <Route path="/transactions" element={<Transactions />} />
                <Route path="/categories" element={<Categories />} />
                <Route path="/products" element={<Products />} />
                <Route path="/colour-of-the-week" element={<ColourOfWeek />} />
                <Route path="/basket" element={<Basket />} />
                <Route path="/inventory" element={<Inventory />} />
                <Route path="/restocking" element={<Restocking />} />
                <Route path="/suppliers" element={<Suppliers />} />
                <Route path="/customers" element={<Customers />} />
                <Route path="/profitability" element={<Profitability />} />
                <Route path="/day" element={<DayView />} />
                <Route path="/trends" element={<Trends />} />
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
