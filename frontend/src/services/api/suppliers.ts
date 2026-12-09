import { request } from "./client";

export interface Supplier {
  sheet_row: number;
  supplier_name: string;
  contact_person: string;
  whatsapp_number: string;
  city: string;
  typical_lead_time_days: number | null;
  minimum_order_value: number | null;
  delivery_terms: string;
  status: string;
  notes: string;
}

export interface SupplierCandidate {
  slot: string;
  supplier_name: string;
  priority: number | null;
  priority_missing: boolean;
}

export interface SupplierArticleMapping {
  sheet_row: number;
  category: string;
  sub_category: string;
  article_name: string;
  shade_variants: string;
  candidates: SupplierCandidate[];
  selected_supplier: string | null;
  duplicate: boolean;
}

export interface SupplierIssue {
  type: string;
  source_sheet: string;
  source_row?: number | null;
  source_rows?: number[];
  field?: string;
  value?: string;
  message?: string;
  priority?: number | null;
  supplier_names?: string[];
  key?: {
    category?: string;
    sub_category?: string;
    article_name?: string;
    shade_variants?: string;
  };
}

export interface SupplierData {
  status: string;
  summary: {
    supplier_count: number;
    article_mapping_count: number;
    duplicate_mapping_groups: number;
    issue_count: number;
  };
  suppliers: Supplier[];
  article_mappings: SupplierArticleMapping[];
  issues: SupplierIssue[];
}

export async function getSuppliers(): Promise<SupplierData> {
  return request<SupplierData>("/api/suppliers");
}
