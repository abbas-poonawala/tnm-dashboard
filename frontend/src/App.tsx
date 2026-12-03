
import { BrowserRouter, Route, Routes } from "react-router-dom";
import DashboardLayout from "./layouts/DashboardLayout";
import Overview from "./pages/Overview";
import Categories from "./pages/Categories";
import Inventory from "./pages/Inventory";
import PlaceholderPage from "./pages/PlaceholderPage";
import "./App.css";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<DashboardLayout />}>
          <Route path="/" element={<Overview />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/products" element={<PlaceholderPage />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/restocking" element={<PlaceholderPage />} />
          <Route path="/suppliers" element={<PlaceholderPage />} />
          <Route path="/customers" element={<PlaceholderPage />} />
          <Route path="/profitability" element={<PlaceholderPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
