import { queryString, request } from "./client";

export interface SalesSummary {
  status: string;
  read_only: boolean;
  record_counts: Record<string, number>;
  issue_count: number;
  severity_counts: Record<string, number>;
  issue_type_counts: Record<string, number>;
  sales: {
    collected_revenue: string | null;
    product_revenue_all_item_rows: string | null;
    product_revenue_matched_bills: string | null;
    recorded_item_profit: string | null;
    bills_with_valid_final_totals: number;
  };
  reconciliation: {
    checked: number;
    matched: number;
    with_residual: number;
    not_comparable: number;
    total_absolute_residual: string | null;
    maximum_absolute_residual: string | null;
    status_counts: Record<string, number>;
  };
  profit_reconciliation: {
    checked: number;
    mismatch_count: number;
    missing_bill_profit: number;
    missing_item_profit: number;
  };
  other_checks: Record<string, number>;
  headers: Record<string, HeaderCheck>;
}

export interface HeaderCheck {
  valid: boolean;
  actual: string[];
  missing_expected: string[];
}

export interface SalesIssue {
  id: string;
  type: string;
  severity: string;
  source_sheet: string;
  source_row: number | null;
  bill_no: string | null;
  message: string;
  expected: unknown;
  actual: unknown;
  difference: string | null;
  details?: Record<string, unknown>;
}

export interface SalesIssuesResponse {
  status: string;
  count: number;
  issues: SalesIssue[];
}

export interface TransactionItem {
  sheet_row: number;
  bill_no: string | null;
  customer_id: string | null;
  item: string;
  shade: string;
  quantity: string;
  original_price: string;
  price: string;
  reason_of_change: string;
  profit: string;
  total: string;
  line_type: string;
}

export interface Transaction {
  sheet_row: number;
  bill_no: string | null;
  customer_id: string | null;
  date: string;
  time: string;
  payment_mode: string;
  courier_charges: string | null;
  gpay_charges: string | null;
  final_total: string | null;
  total_profit: string | null;
  items: TransactionItem[];
  item_count: number;
  duplicate_bill_number: boolean;
}

export interface TransactionsResponse {
  status: string;
  total: number;
  overall_total: number;
  limit: number;
  offset: number;
  available_payment_modes: string[];
  transactions: Transaction[];
}

export interface TransactionDetail {
  status: string;
  bill_no: string;
  duplicate_bill_number: boolean;
  records: Transaction[];
}

export async function getSalesSummary(): Promise<SalesSummary> {
  return request<SalesSummary>("/api/sales/summary");
}

export async function getSalesIssues(
  filters: {
    issue_type?: string;
    severity?: string;
    source_sheet?: string;
  } = {}
): Promise<SalesIssuesResponse> {
  return request<SalesIssuesResponse>(
    `/api/sales/issues${queryString(filters)}`
  );
}

export async function getTransactions(
  limit = 25,
  offset = 0,
  search?: string,
  paymentMode?: string
): Promise<TransactionsResponse> {
  return request<TransactionsResponse>(
    `/api/sales/transactions${queryString({
      limit,
      offset,
      search,
      payment_mode: paymentMode,
    })}`
  );
}

export async function getTransaction(
  billNo: string
): Promise<TransactionDetail> {
  return request<TransactionDetail>(
    `/api/sales/transactions/${encodeURIComponent(billNo)}`
  );
}
