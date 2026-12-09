import {
  useOidc,
  useOidcAccessToken,
  useOidcIdToken,
} from "@axa-fr/react-oidc";
import loadConfig from "@utils/config";
import { sleep } from "@utils/helpers";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { isExpired } from "react-jwt";
import useSWR, { useSWRConfig } from "swr";
import { useApplicationContext } from "@/contexts/ApplicationProvider";
import { useErrorBoundary } from "@/contexts/ErrorBoundary";

type Method = "GET" | "POST" | "PUT" | "DELETE";

export type ErrorResponse = {
  code: number;
  message: string;
  requestId?: string;
};

// Header set by newer management API servers to correlate a response with a
// server-side request. Absent on older servers.
const REQUEST_ID_HEADER = "X-Request-Id";

const config = loadConfig();

type RequestOptions = {
  key?: string;
  signal?: AbortSignal;
  origin?: string;
  globalParams?: Params;
  ignoreGlobalParams?: boolean;
  refreshInterval?: number | ((latestData: any) => number);
  blob?: boolean;
  shouldRetryOnError?: boolean;
};

export type Params = Record<string, string | number | boolean>;

async function apiRequest<T>(
  oidcFetch: (input: RequestInfo, init?: RequestInit) => Promise<Response>,
  method: Method,
  url: string,
  data?: any,
  options?: RequestOptions,
) {
  const origin = options?.origin ? options?.origin : config.apiOrigin + "/api";
  let newUrl = mergeUrlParams(
    url,
    options?.ignoreGlobalParams ? undefined : options?.globalParams,
  );

  const res = await oidcFetch(`${origin}${newUrl}`, {
    method,
    body: JSON.stringify(data),
    signal: options?.signal,
  });

  const requestId = res.headers.get(REQUEST_ID_HEADER) || undefined;

  try {
    if (!res.ok) {
      const error = (await res.json()) as ErrorResponse;
      return Promise.reject({ ...error, requestId });
    }
    if (options?.blob) return (await res.blob()) as T;
    return (await res.json()) as T;
  } catch (e) {
    if (!res.ok) {
      const error = {
        code: res.status,
        message: res.statusText,
        requestId,
      } as ErrorResponse;
      return Promise.reject(error);
    }
    return res;
  }
}

export function useNetBirdFetch(ignoreError: boolean = false): {
  fetch: (input: RequestInfo, init?: RequestInit) => Promise<Response>;
} {
  const tokenSource = config.tokenSource || "accessToken";
  const { idToken } = useOidcIdToken();
  const { accessToken } = useOidcAccessToken();
  const token = tokenSource.toLowerCase() == "idtoken" ? idToken : accessToken;
  const handleErrors = useApiErrorHandling(ignoreError);

  const isTokenExpired = async () => {
    let attempts = 4;
    while (isExpired(token) && attempts > 0) {
      await sleep(500);
      attempts = attempts - 1;
    }
    return isExpired(token);
  };

  const nativeFetch = async (input: RequestInfo, init?: RequestInit) => {
    const tokenExpired = await isTokenExpired();
    if (tokenExpired) {
      return handleErrors({
        code: 401,
        message: "token expired",
      } as ErrorResponse);
    }

    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    };

    return fetch(input, {
      ...init,
      headers,
    });
  };

  return {
    fetch: nativeFetch as (
      input: RequestInfo,
      init?: RequestInit,
    ) => Promise<Response>,
  };
}

export default function useFetchApi<T>(
  url: string,
  ignoreError = false,
  revalidate = true,
  allowFetch = true,
  options?: RequestOptions,
) {
  const { fetch } = useNetBirdFetch(ignoreError);
  const handleErrors = useApiErrorHandling(ignoreError);
  const { globalApiParams } = useApplicationContext();

  const cacheKey = !allowFetch
    ? null
    : options?.key
    ? [url, options?.key]
    : url;
  const fetchFn = options?.key
    ? async ([url]: [url: string]) => {
        return apiRequest<T>(fetch, "GET", url, undefined, {
          ...options,
          globalParams: globalApiParams,
        }).catch((err) => handleErrors(err as ErrorResponse));
      }
    : async (url: string) => {
        return apiRequest<T>(fetch, "GET", url, undefined, {
          ...options,
          globalParams: globalApiParams,
        }).catch((err) => handleErrors(err as ErrorResponse));
      };

  const { data, error, isLoading, isValidating, mutate } = useSWR(
    cacheKey,
    fetchFn,
    {
      keepPreviousData: true,
      revalidateOnFocus: revalidate,
      revalidateIfStale: revalidate,
      revalidateOnReconnect: revalidate,
      shouldRetryOnError: options?.shouldRetryOnError ?? true,
      refreshInterval: options?.refreshInterval,
    },
  );

  return {
    data: data as T | undefined,
    error,
    isLoading,
    isValidating,
    mutate,
  } as const;
}

/**
 * Warms the cache for requests another page makes with `useFetchApi`,
 * so that page renders with data instead of a loading state.
 */
export function usePrefetchApi(urls: readonly string[], enabled = true) {
  const { fetch } = useNetBirdFetch(true);
  const { globalApiParams } = useApplicationContext();
  const { cache, mutate } = useSWRConfig();
  const key = urls.join(" ");

  useEffect(() => {
    if (!enabled) return;
    for (const url of key.split(" ").filter(Boolean)) {
      if (cache.get(url)?.data !== undefined) continue;
      // Written to the cache only once it succeeded, and never while the page
      // is fetching the key itself: a mutation makes SWR discard that request,
      // which may be newer than this one.
      // On failure the page fetches and reports the error itself.
      apiRequest(fetch, "GET", url, undefined, {
        globalParams: globalApiParams,
      })
        .then((data) => {
          const entry = cache.get(url);
          if (entry?.data !== undefined || entry?.isValidating) return;
          return mutate(url, data, { revalidate: false });
        })
        .catch(() => {});
    }
    // Runs once per page visit: `fetch` and the params get a new identity on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
}

export function useApiCall<T>(
  url: string,
  ignoreError = false,
  requestOptions?: RequestOptions,
) {
  const { fetch } = useNetBirdFetch(ignoreError);
  const handleErrors = useApiErrorHandling(ignoreError);
  const { globalApiParams } = useApplicationContext();

  return {
    post: async (data: any, suffix = "", options?: RequestOptions) => {
      return apiRequest<T>(fetch, "POST", url + suffix, data, {
        ...(options || requestOptions),
        globalParams: globalApiParams,
      })
        .then((res) => Promise.resolve(res as T))
        .catch((err) => handleErrors(err as ErrorResponse)) as Promise<T>;
    },
    put: async (data: any, suffix = "", options?: RequestOptions) => {
      return apiRequest<T>(fetch, "PUT", url + suffix, data, {
        ...(options || requestOptions),
        globalParams: globalApiParams,
      })
        .then((res) => Promise.resolve(res as T))
        .catch((err) => handleErrors(err as ErrorResponse)) as Promise<T>;
    },
    del: async (data: any = "", suffix = "", options?: RequestOptions) => {
      return apiRequest<T>(fetch, "DELETE", url + suffix, data, {
        ...(options || requestOptions),
        globalParams: globalApiParams,
      })
        .then((res) => Promise.resolve(res as T))
        .catch((err) => handleErrors(err as ErrorResponse)) as Promise<T>;
    },
    get: async (suffix = "", options?: RequestOptions) => {
      return apiRequest<T>(fetch, "GET", url + suffix, undefined, {
        ...(options || requestOptions),
        globalParams: globalApiParams,
      })
        .then((res) => Promise.resolve(res as T))
        .catch((err) => handleErrors(err as ErrorResponse)) as Promise<T>;
    },
  };
}

export type ApiStatusResponse = {
  code: number;
  // Parsed JSON body, or undefined when the response had none.
  body: unknown;
};

// useApiCallWithStatus is for endpoints whose status code carries meaning the
// shared error path drops: it resolves every HTTP response with its status and
// parsed body (a 202 apart from a 200, a 409 whose body names a value rather
// than an error) and raises no error toast, so the caller owns every outcome.
// It rejects only when no response arrives.
export function useApiCallWithStatus(url: string) {
  const { fetch } = useNetBirdFetch(true);
  const { globalApiParams } = useApplicationContext();

  return {
    post: async (data?: unknown, suffix = ""): Promise<ApiStatusResponse> => {
      const res = await fetch(
        `${config.apiOrigin}/api${mergeUrlParams(url + suffix, globalApiParams)}`,
        {
          method: "POST",
          body: data === undefined ? undefined : JSON.stringify(data),
        },
      );
      const body = await res.json().catch(() => undefined);
      return { code: res.status, body };
    },
  };
}

// Which screen a blocked or unapproved user belongs on is an app-level routing
// decision, and it is made in UserProfileProvider from the responses rather
// than here. Acting on whichever refused call landed first got it wrong: only
// /users/current can tell a pending user from a blocked one on current
// management, and only it names the owner who can approve them.
//
// Nothing else in the app can load for such a user either way, so the calls
// that ignore errors still surface theirs — ignoreError means "do not raise a
// toast for this call", not "swallow the reason the dashboard is empty".

export function useApiErrorHandling(ignoreError = false) {
  const { login } = useOidc();
  const currentPath = usePathname();
  const { setError } = useErrorBoundary();

  if (ignoreError)
    return (err: ErrorResponse) => {
      console.log(err);
      return Promise.reject(err);
    };

  return (err: ErrorResponse) => {
    if (err.code == 401 && err.message == "no valid authentication provided") {
      return login(currentPath);
    }
    if (err.code == 401 && err.message == "token expired") {
      return login(currentPath);
    }
    if (err.code == 401 && err.message == "token invalid") {
      setError(err);
    }

    // UserProfileProvider renders the screen for a blocked or unapproved user,
    // so these must not also raise the error boundary over the top of it. The
    // wording is management's — resolveRefusedUser there reads the same
    // messages to decide which of the two screens it is.
    if (
      err.code == 403 &&
      /pending approval|blocked/i.test(err.message ?? "")
    ) {
      return Promise.reject(err);
    }

    if (err.code == 500 && err.message == "internal server error") {
      setError(err);
    }
    if (err.code > 400 && err.code <= 500) {
      setError(err);
    }

    return Promise.reject(err);
  };
}

export function mergeUrlParams(url: string, params?: Params): string {
  try {
    // Split the URL and query parts
    const [basePath, existingQuery] = url.split("?");

    // Create a search params object with existing query params
    const searchParams = new URLSearchParams(existingQuery || "");

    // Add new params if provided
    if (params && typeof params === "object") {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          searchParams.set(key, String(value));
        }
      });
    }

    // Build the final URL
    const queryString = searchParams.toString();
    return queryString ? `${basePath}?${queryString}` : basePath;
  } catch (error) {
    return url;
  }
}
