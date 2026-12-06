
import { BrowserRouter, Route, Routes } from "react-router-dom";

import DashboardLayout from "./layouts/DashboardLayout";
import Overview from "./pages/Overview";
import Categories from "./pages/Categories";
import Inventory from "./pages/Inventory";
import Products from "./pages/Products";
import Customers from "./pages/Customers";
import Profitability from "./pages/Profitability";
import Restocking from "./pages/Restocking";
import Suppliers from "./pages/Suppliers";
import Transactions from "./pages/Transactions";
import Basket from "./pages/Basket";
import Login from "./pages/Login";
import DayView from "./pages/DayView";
import Trends from "./pages/Trends";

import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";

import "./App.css";

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route path="/" element={<Overview />} />
              <Route path="/transactions" element={<Transactions />} />
              <Route path="/categories" element={<Categories />} />
              <Route path="/products" element={<Products />} />
              <Route path="/basket" element={<Basket />} />
              <Route path="/inventory" element={<Inventory />} />
              <Route path="/restocking" element={<Restocking />} />
              <Route path="/suppliers" element={<Suppliers />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/profitability" element={<Profitability />} />
              <Route path="/day-view" element={<DayView />} />
              <Route path="/trends" element={<Trends />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
