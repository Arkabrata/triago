export type ZoomConfig = { accountId: string; clientId: string; clientSecret: string };

/**
 * Creates an instant Zoom meeting using a Server-to-Server OAuth app
 * (scope: meeting:write:meeting:admin or meeting:write:meeting).
 */
export async function createZoomMeeting(cfg: ZoomConfig, topic: string): Promise<string> {
  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
  const tokenRes = await fetch(
    `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(cfg.accountId)}`,
    { method: "POST", headers: { Authorization: `Basic ${basic}` }, signal: AbortSignal.timeout(8000) },
  );
  if (!tokenRes.ok) throw new Error(`Zoom authentication failed (${tokenRes.status}). Check the credentials.`);
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const meetingRes = await fetch("https://api.zoom.us/v2/users/me/meetings", {
    method: "POST",
    headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ topic: topic.slice(0, 200), type: 1 }),
    signal: AbortSignal.timeout(8000),
  });
  if (!meetingRes.ok) throw new Error(`Zoom could not create the meeting (${meetingRes.status}).`);
  const { join_url } = (await meetingRes.json()) as { join_url: string };
  return join_url;
}
