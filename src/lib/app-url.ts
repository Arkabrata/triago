/** Public base URL of this Triago instance, used in links sent to Slack, Teams, etc. */
export function appUrl(path = "") {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = (
    process.env.APP_URL ||
    process.env.AUTH_URL ||
    (vercel ? `https://${vercel}` : "http://localhost:3000")
  ).replace(/\/$/, "");
  return `${base}${path}`;
}
