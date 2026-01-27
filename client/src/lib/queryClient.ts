import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

function getCookie(name: string): string | null {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) {
    return parts.pop()?.split(';').shift() || null;
  }
  return null;
}

function getGuestToken(): string | null {
  // Try localStorage first
  let token = localStorage.getItem("guestToken");
  if (token) {
    console.log("[getGuestToken] Found in localStorage:", token.substring(0, 20) + "...");
    return token;
  }
  
  // Fall back to cookie (more reliable on mobile)
  token = getCookie("guestToken");
  if (token) {
    console.log("[getGuestToken] Found in cookie:", token);
    // Sync to localStorage for consistency
    try {
      localStorage.setItem("guestToken", token);
    } catch (e) {
      console.warn("[getGuestToken] Could not sync to localStorage:", e);
    }
    return token;
  }
  
  console.log("[getGuestToken] No guest token found");
  return null;
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const guestToken = getGuestToken();
  console.log("[getAuthHeaders] guestToken present:", !!guestToken);
  if (guestToken) {
    headers["Authorization"] = `Bearer ${guestToken}`;
  }
  return headers;
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const headers: Record<string, string> = {
    ...getAuthHeaders(),
  };
  if (data) {
    headers["Content-Type"] = "application/json";
  }
  
  const res = await fetch(url, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await fetch(queryKey.join("/") as string, {
      credentials: "include",
      headers: getAuthHeaders(),
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
