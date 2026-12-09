import axios from "axios";
import { saveBlob } from "../../lib/csv";
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const AUTH_STORAGE_KEY = "tnm_basic_auth";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

apiClient.interceptors.request.use((config) => {
  const authorization = sessionStorage.getItem(AUTH_STORAGE_KEY);

  if (authorization) {
    config.headers.Authorization = authorization;
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      sessionStorage.getItem(AUTH_STORAGE_KEY)
    ) {
      window.dispatchEvent(new Event("tnm:unauthorized"));
    }

    return Promise.reject(error);
  }
);

function encodeBasicCredentials(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return `Basic ${btoa(binary)}`;
}
export async function loginWithBasicAuth(
  username: string,
  password: string
): Promise<void> {
  const authorization = encodeBasicCredentials(username, password);

  try {
    await apiClient.get("/api/sources/registry", {
      headers: { Authorization: authorization },
    });

    sessionStorage.setItem(AUTH_STORAGE_KEY, authorization);
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 401) {
        throw new Error("Incorrect username or password.");
      }

      if (error.response?.status === 503) {
        throw new Error("Backend authentication is not configured.");
      }

      if (!error.response) {
        throw new Error("Cannot connect to the TNM backend.");
      }
    }
    throw new Error("Login failed. Please try again.");
  }
}
export async function verifyStoredAuthentication(): Promise<void> {
  await apiClient.get("/api/sources/registry");
}
export function hasStoredAuthentication(): boolean {
  return Boolean(sessionStorage.getItem(AUTH_STORAGE_KEY));
}
export function clearStoredAuthentication(): void {
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function queryString(params: object): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (
      (typeof value === "string" && value !== "") ||
      typeof value === "number"
    ) {
      search.set(key, String(value));
    }
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

function responseDetail(detail: unknown, fallback: string): string {
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }

  if (Array.isArray(detail)) {
    const messages = detail.flatMap((entry) => {
      if (typeof entry === "string" && entry.trim()) {
        return [entry];
      }

      if (entry && typeof entry === "object") {
        const validation = entry as { loc?: unknown; msg?: unknown };
        if (typeof validation.msg !== "string" || !validation.msg.trim()) {
          return [];
        }

        const location = Array.isArray(validation.loc)
          ? validation.loc
              .filter((part) => typeof part === "string" || typeof part === "number")
              .join(".")
          : "";
        return [location ? `${location}: ${validation.msg}` : validation.msg];
      }

      return [];
    });

    if (messages.length > 0) {
      return messages.join("; ");
    }
  }

  return fallback;
}

function responseError(error: unknown): ApiError {
  if (axios.isAxiosError(error)) {
    if (error.response) {
      if (error.response.status === 401 && sessionStorage.getItem(AUTH_STORAGE_KEY)) {
        window.dispatchEvent(new Event("tnm:unauthorized"));
      }
      const body = error.response.data as { detail?: unknown };
      const detail = responseDetail(
        body?.detail,
        error.response.statusText || "Request failed"
      );
      return new ApiError(`TNM API error (${error.response.status}): ${detail}`, error.response.status);
    }
    return new ApiError(`TNM API is unreachable: ${error.message}`, 0);
  }
  return new ApiError("Network request failed.", 0);
}

export async function putRequest<T>(path: string, body: unknown): Promise<T> {
  try {
    const response = await apiClient.put<T>(path, body);
    return response.data;
  } catch (error) {
    throw responseError(error);
  }
}

export async function postRequest<T>(path: string, body: unknown): Promise<T> {
  try {
    const response = await apiClient.post<T>(path, body);
    return response.data;
  } catch (error) {
    throw responseError(error);
  }
}

export async function downloadCsvFile(path: string, filename: string): Promise<void> {
  try {
    const response = await apiClient.get<Blob>(path, { responseType: "blob" });
    saveBlob(response.data, filename);
  } catch (error) {
    throw responseError(error);
  }
}

export async function request<T>(path: string): Promise<T> {
  try {
    const response = await apiClient.get<T>(path);
    return response.data;
  } catch (error) {
    throw responseError(error);
  }
}
