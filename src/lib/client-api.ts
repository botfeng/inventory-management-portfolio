export async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "content-type": "application/json" }),
      ...options.headers,
    },
  });
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json") ? await response.json() : null;
  if (!response.ok) throw new Error(body?.error || `请求失败（${response.status}）`);
  return body as T;
}

export function yuanToCents(value: string | number) {
  const amount = typeof value === "number" ? value : Number(value || 0);
  return Math.round(amount * 100);
}

export function centsToYuan(value: number) {
  return (value / 100).toFixed(0);
}
