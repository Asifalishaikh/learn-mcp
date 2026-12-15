import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// Deliberately badly designed version of create_note, kept in its own file
// for the bad-vs-good comparison in NOTES.md.
//
// It is NOT imported or registered by src/index.ts. Its flaws are the point:
// - vague name: "save" does not say what is saved
// - loose schema: one optional `data` field of any type, no limits
// - no description (and no title, annotations or output schema)
export function registerBadSaveTool(server: McpServer) {
  server.registerTool(
    "save",
    {
      inputSchema: z.object({
        data: z.any().optional(),
      }),
    },
    async ({ data }) => ({
      content: [{ type: "text", text: `ok: ${String(data)}` }],
    }),
  );
}
