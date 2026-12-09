import { queryString, request } from "./client";
import type { Transaction } from "./sales";

export interface Customer {
  sheet_row: number;
  customer_id: string | null;
  customer_name: string | null;
  phone1: string | null;
  phone2: string | null;
  first_visit: string | null;
  last_visit: string | null;
  expenditure: string | null;
  total_bills: string | null;
  points: string | null;
  duplicate_customer_id: boolean;
  transaction_count: number | null;
}

export interface CustomersResponse {
  status: string;
  summary: {
    customer_count: number;
    unique_customer_count: number;
    duplicate_customer_ids: number;
    rows_missing_customer_id: number;
  };
  total: number;
  limit: number;
  offset: number;
  customers: Customer[];
}

export interface CustomerDetail {
  status: string;
  customer: Customer;
  transactions: Transaction[];
}

export async function getCustomers(
  search?: string,
  limit = 100,
  offset = 0
): Promise<CustomersResponse> {
  return request<CustomersResponse>(
    `/api/customers${queryString({ search, limit, offset })}`
  );
}

export async function getCustomer(
  customerId: string
): Promise<CustomerDetail> {
  return request<CustomerDetail>(
    `/api/customers/${encodeURIComponent(customerId)}`
  );
}
