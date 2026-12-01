const PRIVATE_HOST = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.internal$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\./,
  /^\[?::1\]?$/,
  /^\[?f[cd][0-9a-f]{2}:/i,
];

/**
 * Accepts only https URLs to public hosts, optionally restricted to a list of
 * host suffixes. Blocks obvious internal targets to limit SSRF from webhook URLs.
 */
export function assertSafeUrl(raw: string, allowedHostSuffixes?: string[]): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("Enter a valid URL.");
  }
  if (url.protocol !== "https:") throw new Error("The URL must start with https://");
  if (PRIVATE_HOST.some((re) => re.test(url.hostname))) {
    throw new Error("Private or local addresses are not allowed.");
  }
  if (
    allowedHostSuffixes &&
    !allowedHostSuffixes.some((s) => url.hostname === s || url.hostname.endsWith(`.${s}`))
  ) {
    throw new Error(`The URL must be on ${allowedHostSuffixes.join(" or ")}.`);
  }
  return url.toString();
}

/** POSTs JSON with a timeout and without following redirects. */
export async function postJson(url: string, body: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`${url.split("?")[0]} responded ${res.status}`);
  return res;
}
