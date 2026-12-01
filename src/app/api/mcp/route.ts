import { bearerToken } from "@/lib/api-tokens";
import { handleMcp } from "@/lib/mcp/handler";

// MCP endpoint for clients that can send an Authorization header
// (Claude Code, Claude Desktop, Grok via the xAI API, MCP Inspector).
export const dynamic = "force-dynamic";

const handler = (req: Request) => handleMcp(req, bearerToken(req));
export { handler as GET, handler as POST, handler as DELETE };
