import { handleMcp } from "@/lib/mcp/handler";

// Same MCP endpoint with the token in the URL, for clients whose connector
// settings can't send custom headers (e.g. ChatGPT, claude.ai custom connectors).
// Treat this URL like a password.
export const dynamic = "force-dynamic";

async function handler(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handleMcp(req, (await params).token);
}
export { handler as GET, handler as POST, handler as DELETE };
