/**
 * Public demo mode (DEMO_MODE=true). Visitors can use tickets and the MCP
 * server, but can't configure outbound connectors, and the shared demo
 * workspace can't hold anyone's API key. Data is reset nightly.
 */
export const DEMO_MODE = process.env.DEMO_MODE === "true";
export const DEMO_WORKSPACE_SLUG = "demo";
export const DEMO_LOGIN = { email: "admin@triago.dev", password: "triago-demo" };

export const isSharedDemoWorkspace = (workspace: { slug: string }) =>
  DEMO_MODE && workspace.slug === DEMO_WORKSPACE_SLUG;
