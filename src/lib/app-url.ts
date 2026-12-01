/** Public base URL of this Triago instance, used in links sent to Slack, Teams, etc. */
export function appUrl(path = "") {
  const base = (process.env.APP_URL ?? process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}
