import { env } from "./env.js";

export type QueryParams = Record<string, string | number | boolean | null | undefined>;
export type JsonObject = Record<string, unknown>;

type RawResultSet = {
  name: string;
  headers: string[];
  rowSet: unknown[][];
};

export class NBAApiError extends Error {
  constructor(
    message: string,
    readonly url: string,
    readonly statusCode?: number,
    readonly responseBody?: string,
  ) {
    super(message);
    this.name = "NBAApiError";
  }
}

class RateLimiter {
  private nextAvailableAt = 0;

  constructor(private readonly intervalMs: number) {}

  async wait(): Promise<void> {
    if (this.intervalMs <= 0) {
      return;
    }

    const now = Date.now();
    const waitMs = Math.max(0, this.nextAvailableAt - now);
    this.nextAvailableAt = Math.max(now, this.nextAvailableAt) + this.intervalMs;

    if (waitMs > 0) {
      await delay(waitMs);
    }
  }
}

const statsLimiter = new RateLimiter(env.statsRateLimitMs);

export async function liveGet<T = unknown>(path: string): Promise<T> {
  const url = new URL(joinUrl(env.liveBaseUrl, path));
  return fetchJson<T>(url, liveHeaders(), env.liveTimeoutMs, 1);
}

export async function statsGet(endpoint: string, params: QueryParams = {}): Promise<JsonObject> {
  await statsLimiter.wait();

  const url = new URL(joinUrl(env.statsBaseUrl, endpoint));
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  }

  const raw = await fetchJson<unknown>(url, statsHeaders(), env.statsTimeoutMs, env.maxRetries);
  return normalizeStatsResponse(raw);
}

function joinUrl(baseUrl: string, path: string): string {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const normalizedPath = path.replace(/^\/+/, "");
  return `${normalizedBase}/${normalizedPath}`;
}

function statsHeaders(): HeadersInit {
  return {
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Cache-Control": "no-cache",
    Origin: "https://www.nba.com",
    Pragma: "no-cache",
    Referer: "https://www.nba.com/",
    "User-Agent": env.userAgent,
  };
}

function liveHeaders(): HeadersInit {
  return {
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Cache-Control": "no-cache",
    "User-Agent": env.userAgent,
  };
}

async function fetchJson<T>(
  url: URL,
  headers: HeadersInit,
  timeoutMs: number,
  maxRetries: number,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const response = await fetchWithTimeout(url, headers, timeoutMs);
      const text = await response.text();

      if (!response.ok) {
        throw new NBAApiError(
          `NBA API returned HTTP ${response.status}`,
          url.toString(),
          response.status,
          text.slice(0, 1_000),
        );
      }

      try {
        return JSON.parse(text) as T;
      } catch (error) {
        throw new NBAApiError(
          "NBA API returned a non-JSON response",
          url.toString(),
          response.status,
          text.slice(0, 1_000),
        );
      }
    } catch (error) {
      lastError = error;
      if (!shouldRetry(error, attempt, maxRetries)) {
        break;
      }

      await delay(250 * 2 ** attempt);
    }
  }

  if (lastError instanceof NBAApiError) {
    throw lastError;
  }

  throw new NBAApiError(errorMessage(lastError), url.toString());
}

async function fetchWithTimeout(
  url: URL,
  headers: HeadersInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

function shouldRetry(error: unknown, attempt: number, maxRetries: number): boolean {
  if (attempt >= maxRetries) {
    return false;
  }

  if (error instanceof NBAApiError) {
    return error.statusCode === 429 || (error.statusCode !== undefined && error.statusCode >= 500);
  }

  return true;
}

function normalizeStatsResponse(raw: unknown): JsonObject {
  if (!isRecord(raw)) {
    return { raw };
  }

  const resultSets = raw.resultSets ?? raw.resultSet;
  if (resultSets === undefined) {
    return raw;
  }

  const sets = Array.isArray(resultSets) ? resultSets : [resultSets];
  const normalized: JsonObject = {};

  for (const set of sets) {
    if (!isResultSet(set)) {
      continue;
    }

    normalized[toCamelCase(set.name)] = set.rowSet.map((row) => rowToObject(set.headers, row));
  }

  return Object.keys(normalized).length > 0 ? normalized : raw;
}

function rowToObject(headers: string[], row: unknown[]): JsonObject {
  return Object.fromEntries(headers.map((header, index) => [toCamelCase(header), row[index]]));
}

function isResultSet(value: unknown): value is RawResultSet {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    Array.isArray(value.headers) &&
    value.headers.every((header) => typeof header === "string") &&
    Array.isArray(value.rowSet)
  );
}

function isRecord(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toCamelCase(value: string): string {
  const separated = value
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2");

  return separated
    .toLowerCase()
    .replace(/[_\s-]+([a-z0-9])/g, (_match, char: string) => char.toUpperCase());
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "AbortError") {
      return "NBA API request timed out";
    }
    return error.message;
  }

  return String(error);
}
