import {
  createContext,
  useContext,
  type ReactNode,
} from "react";
import {
  getProducts,
  type Product,
  type ProductsResponse,
} from "../services/api";
import { useApiResource } from "../hooks/useApiResource";

type CatalogueContextValue = {
  products: Product[];
  response: ProductsResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const CatalogueContext = createContext<CatalogueContextValue | undefined>(
  undefined
);

export function CatalogueProvider({ children }: { children: ReactNode }) {
  const resource = useApiResource("catalogue", getProducts);

  return (
    <CatalogueContext.Provider
      value={{
        products: resource.data?.products ?? [],
        response: resource.data,
        loading: resource.loading,
        error: resource.error,
        refresh: resource.refresh,
      }}
    >
      {children}
    </CatalogueContext.Provider>
  );
}

export function useCatalogue(): CatalogueContextValue {
  const context = useContext(CatalogueContext);
  if (!context) {
    throw new Error("useCatalogue must be used inside CatalogueProvider.");
  }
  return context;
}
