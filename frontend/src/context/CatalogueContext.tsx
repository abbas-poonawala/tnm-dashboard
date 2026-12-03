
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { getProducts, type Product } from "../services/api";

type CatalogueContextValue = {
  products: Product[];
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
};

// Shared in-memory cache. Also prevents duplicate requests in React StrictMode.
let cachedProducts: Product[] | null = null;
let pendingRequest: Promise<Product[]> | null = null;

async function fetchCatalogue(forceRefresh = false): Promise<Product[]> {
  if (!forceRefresh && cachedProducts !== null) {
    return cachedProducts;
  }

  if (!forceRefresh && pendingRequest) {
    return pendingRequest;
  }

  let request: Promise<Product[]>;

  request = getProducts()
    .then((response) => {
      cachedProducts = response.products ?? [];
      return cachedProducts;
    })
    .finally(() => {
      if (pendingRequest === request) {
        pendingRequest = null;
      }
    });

  pendingRequest = request;
  return request;
}

const CatalogueContext = createContext<CatalogueContextValue | undefined>(
  undefined
);

export function CatalogueProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>(cachedProducts ?? []);
  const [loading, setLoading] = useState(cachedProducts === null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    fetchCatalogue()
      .then((data) => {
        if (active) {
          setProducts(data);
          setError("");
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load the product catalogue."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await fetchCatalogue(true);
      setProducts(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not refresh the product catalogue."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <CatalogueContext.Provider
      value={{ products, loading, error, refresh }}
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
