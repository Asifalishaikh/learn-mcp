Live MCP URL: https://learn-mcp-step-01.agentic-dev.workers.dev/mcp

# Step 01 — Hello World: minimal remote Stockroom MCP server

Cloudflare Worker `learn-mcp-step-01` in TypeScript, served over Streamable HTTP at `/mcp`, no auth. The server is stateless: `createMcpHandler` is created once at module level, and its factory builds a fresh `McpServer` for every request. Tools: `greet` (required `name`) and `get_time` (optional IANA `timezone`, defaults to UTC).

## Run locally

```bash
cd ~/learn-mcp/step-01-hello-world
npm install
npm run dev        # http://localhost:8787/mcp
```

The endpoint is stateless (2026-07-28), so a call is a POST with these headers: `Content-Type: application/json`, `Accept: application/json, text/event-stream`, `MCP-Protocol-Version: 2026-07-28`, `Mcp-Method: tools/call` (or `tools/list`), and `Mcp-Name: greet` for tool calls.

## Test

```bash
npm run typecheck  # wrangler types && tsc
npm test           # vitest run
```

The Vitest test (Cloudflare's `@cloudflare/vitest-plugin`) sends 20 concurrent `greet` calls with different names and checks that every response carries its own name. That is the evidence the factory isolates requests; a module-level `McpServer` would share one transport/state across concurrent callers.

## Deploy

```bash
npx wrangler login   # once
npm run deploy       # bundles and uploads the Worker
```

Then the live endpoint is `https://learn-mcp-step-01.agentic-dev.workers.dev/mcp`.

## Connect clients

- Claude: **Customize → Connectors → + Add → Add custom connector**, paste the MCP URL, choose **No sign-in**, then enable it in a chat via **+ → Connectors**.
- ChatGPT: open `chatgpt.com/plugins`, **+ → Add custom MCP server**, paste the URL, choose **No authentication**, then **Create as a plugin** and install it. Invoke it in a chat with **@**.
- Test prompt: `Use the greet tool to welcome Ayesha.` Expected: `Hello, Ayesha! Welcome to Stockroom.`

## Reflection

**What I learned:** how to build a Stockroom MCP server on Cloudflare.

- Zero local setup for users: clients like Claude and ChatGPT connect by URL instead of installing dependencies.
- Native Streamable HTTP and MCP SDK support: under the 2026-07-28 spec there is no session or `initialize` handshake, so the handler is created once and a fresh `McpServer` is built for every request.
- Cloudflare provides an OAuth provider for adding authorization (not used in step 01).
- Serverless and zero idle cost: Workers scale automatically to handle concurrent tool calls and cost nothing when idle, unlike a VPS or EC2 instance that charges continuously while waiting for requests.
- MCP is JSON over HTTP.

**What was hard and how I got past it:** creating, running and deploying a Worker. Calling a tool was the tricky part — the Inspector kept sending GET and returning `405`, so I learned that the stateless endpoint needs POST plus the `Content-Type`, `Accept`, `MCP-Protocol-Version`, `Mcp-Method`, and `Mcp-Name` headers.

**What I will learn next on my own:** how a tool's name, description and input schema change which tool the model picks, and how to design better tools in step 02.

## Practice

Practice: 1 C, 2 D, 3 A, 4 C, 5 A, 6 C, 7 B, 8 A, 9 D, 10 C

Marked: 7/10. Missed Q1 (correct B), Q8 (correct D), Q9 (correct B).
