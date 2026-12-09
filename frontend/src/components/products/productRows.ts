import { formatCurrency } from "../../lib/format";
import type { Product } from "../../services/api";

export interface ProductRow extends Product {
  id: string;
  is_group: boolean;
  variant_count: number;
  subRows?: ProductRow[];
}

function completeTotal(values: (number | null)[]): number | null {
  if (values.some((value) => value === null)) return null;
  return values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

export function priceRange(values: (number | null)[]): string {
  const available = values.filter((value): value is number => value !== null);
  if (!available.length) return "—";
  const minimum = Math.min(...available);
  const maximum = Math.max(...available);
  return minimum === maximum
    ? formatCurrency(minimum)
    : `${formatCurrency(minimum)} – ${formatCurrency(maximum)}`;
}

export function buildProductRows(products: Product[]): ProductRow[] {
  const groups = new Map<string, Product[]>();

  products.forEach((product) => {
    const key = JSON.stringify([
      product.category,
      product.sub_category,
      product.item,
      product.tab_name,
    ]);
    const group = groups.get(key) ?? [];
    group.push(product);
    groups.set(key, group);
  });

  return Array.from(groups.entries()).map(([key, variants]) => {
    const first = variants[0];
    const subRows: ProductRow[] = variants.map((product, index) => ({
      ...product,
      id: `${key}-${index}`,
      is_group: false,
      variant_count: 0,
    }));

    return {
      ...first,
      id: key,
      is_group: true,
      variant_count: variants.length,
      shade: "",
      barcode: null,
      cash_price: null,
      gpay_price: null,
      gpay_price_fallback: false,
      alerts: null,
      hook_stock: completeTotal(variants.map((product) => product.hook_stock)),
      upind: completeTotal(variants.map((product) => product.upind)),
      uppack: completeTotal(variants.map((product) => product.uppack)),
      hook_bhiwandi: completeTotal(variants.map((product) => product.hook_bhiwandi)),
      original_shade_number: null,
      subRows,
    };
  });
}
