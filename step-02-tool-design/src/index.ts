import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

// The handler is created once, when the Worker starts, and holds no request
// data. For every request it calls the factory below, which builds a fresh
// McpServer, registers the tools, answers that one request, then discards the
// instance. That is what stops concurrent callers from sharing state.
const handler = createMcpHandler(() => {
  const server = new McpServer({
    name: "learn-mcp-step-02",
    version: "0.1.0",
  });

  server.registerTool(
    "greet",
    {
      title: "Greet",
      description:
        "Return a short, friendly greeting for one person. Use this when the user asks you to greet, welcome, or say hello to someone by name.",
      inputSchema: z.object({
        name: z
          .string()
          .min(1)
          .describe("The name of the person to greet, for example 'Hoorain'."),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ name }) => ({
      content: [
        { type: "text", text: `Hello, ${name}! Welcome to Stockroom.` },
      ],
    }),
  );

  server.registerTool(
    "get_time",
    {
      title: "Get time",
      description:
        "Return the current date and time. Use this when the user asks what time or date it is. Pass an IANA timezone name such as 'Asia/Karachi' when the user names a place; it defaults to UTC.",
      inputSchema: z.object({
        timezone: z
          .string()
          .optional()
          .describe(
            "IANA timezone name like 'Asia/Karachi' or 'America/New_York'. Defaults to UTC when omitted.",
          ),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ timezone }) => {
      const zone = timezone ?? "UTC";
      try {
        const formatted = new Intl.DateTimeFormat("en-GB", {
          timeZone: zone,
          dateStyle: "full",
          timeStyle: "long",
        }).format(new Date());
        return {
          content: [{ type: "text", text: `${formatted} (${zone})` }],
        };
      } catch {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Unknown timezone "${zone}". Use an IANA name like "Asia/Karachi", or omit it for UTC.`,
            },
          ],
        };
      }
    },
  );

  return server;
});

// The agents wrapper serves only /mcp (its default route) and returns 404 for
// every other path, so the Worker needs no routing of its own.
export default {
  fetch: handler,
};
