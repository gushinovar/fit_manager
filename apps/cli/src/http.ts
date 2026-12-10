export interface ApiClientConfig {
  baseUrl: string;
  apiKey?: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public payload: unknown
  ) {
    super(`API request failed with HTTP ${status}`);
  }
}

export function createApiClient(config?: Partial<ApiClientConfig>) {
  const baseUrl = (
    config?.baseUrl ??
    process.env.FITMANAGER_API_URL ??
    "http://127.0.0.1:8787/api/v1"
  ).replace(/\/+$/, "");

  const apiKey = config?.apiKey ?? process.env.FITMANAGER_API_KEY;

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (apiKey) {
      headers.set("X-API-Key", apiKey);
    }

    const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
    const text = await res.text();
    let payload: unknown = text;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      // keep raw text
    }

    if (!res.ok) {
      throw new ApiError(res.status, payload);
    }
    return payload as T;
  }

  return { request, baseUrl };
}
