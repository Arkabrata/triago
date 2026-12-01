import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateApiToken } from "../api-tokens";
import { appUrl } from "../app-url";
import { createMcpServer } from "./server";

function unauthorized() {
  return new Response(
    JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message: "Missing or invalid Triago API token." }, id: null }),
    {
      status: 401,
      headers: {
        "Content-Type": "application/json",
        "WWW-Authenticate": `Bearer realm="triago", error="invalid_token", error_uri="${appUrl("/settings")}"`,
      },
    },
  );
}

/** Stateless Streamable HTTP MCP endpoint: a fresh server per request, scoped to the token's workspace. */
export async function handleMcp(req: Request, token: string | null) {
  const ctx = await authenticateApiToken(token);
  if (!ctx) return unauthorized();

  const server = createMcpServer(ctx);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(req);
}
