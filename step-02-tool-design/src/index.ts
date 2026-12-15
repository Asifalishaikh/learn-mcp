import { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

const NOTE_PREFIX = "note:";

type Note = {
  id: string;
  text: string;
  createdAt: string;
};

type NoteSummary = {
  id: string;
  preview: string;
  createdAt: string;
};

type ToolError = {
  isError: true;
  content: [{ type: "text"; text: string }];
};

const noteSchema = z.object({
  id: z.uuid(),
  text: z.string(),
  createdAt: z.string(),
});

const noteSummarySchema = z.object({
  id: z.uuid(),
  preview: z.string(),
  createdAt: z.string(),
});

const listNotesOutputSchema = z.object({
  notes: z.array(noteSummarySchema),
  nextCursor: z.string().nullable(),
});

const deleteNoteOutputSchema = z.object({
  id: z.uuid(),
  deleted: z.literal(true),
});

const ID_ERROR =
  "id must be a note UUID returned by list_notes or create_note. Call list_notes to get valid IDs.";

function toolError(text: string): ToolError {
  return { isError: true, content: [{ type: "text", text }] };
}

function noteKey(id: string): string {
  return `${NOTE_PREFIX}${id}`;
}

function summarize(note: Note): NoteSummary {
  const preview =
    note.text.length > 80 ? `${note.text.slice(0, 79)}…` : note.text;
  return { id: note.id, preview, createdAt: note.createdAt };
}

async function readAllNotes(): Promise<Note[]> {
  const names: string[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await env.NOTES.list({
      prefix: NOTE_PREFIX,
      cursor,
      limit: 1000,
    });
    for (const key of page.keys) names.push(key.name);
    if (page.list_complete) break;
    cursor = page.cursor;
  }
  const notes = await Promise.all(
    names.map((name) => env.NOTES.get<Note>(name, "json")),
  );
  return notes.filter((note): note is Note => note !== null);
}

// The handler is created once, when the Worker starts, and holds no request
// data. For every request it calls the factory below, which builds a fresh
// McpServer, registers the tools, answers that one request, then discards the
// instance. Notes live in the NOTES KV namespace, never in Worker memory, so
// any copy of the Worker can serve the next call.
const handler = createMcpHandler(() => {
  const server = new McpServer({
    name: "learn-mcp-step-02",
    version: "0.1.0",
  });

  server.registerTool(
    "list_notes",
    {
      title: "List notes",
      description:
        "List saved account notes as short summaries (ID, preview and creation time). Use this when the user asks what notes exist or wants to find a note; call get_note with a returned ID to read one in full. Returns a page of at most `limit` notes and a `nextCursor` when more are available.",
      inputSchema: z.object({
        limit: z
          .number("limit must be a number between 1 and 50.")
          .int("limit must be a whole number between 1 and 50.")
          .min(1, "limit must be at least 1. Use a number between 1 and 50.")
          .max(
            50,
            "limit must be at most 50. Return a page of 50 or fewer notes.",
          )
          .default(20)
          .describe(
            "Maximum number of note summaries to return (1-50). Defaults to 20.",
          ),
        order: z
          .enum(
            ["newest", "oldest"],
            "order must be either 'newest' or 'oldest'.",
          )
          .default("newest")
          .describe(
            "Sort notes by creation time. Use 'newest' for recent notes, or 'oldest' to start from the beginning.",
          ),
        cursor: z
          .string(
            "cursor must be the nextCursor string returned by a previous list_notes call.",
          )
          .regex(
            /^\d+$/,
            "cursor must be the nextCursor string returned by a previous list_notes call.",
          )
          .max(
            10,
            "cursor is too long. Use the nextCursor from list_notes unchanged.",
          )
          .optional()
          .describe(
            "Cursor returned as `nextCursor` by a previous list_notes call. Omit it to fetch the first page.",
          ),
      }),
      outputSchema: listNotesOutputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ limit, order, cursor }) => {
      let notes: Note[];
      try {
        notes = await readAllNotes();
      } catch {
        return toolError(
          "Could not read notes from storage right now. Try again in a moment.",
        );
      }

      notes.sort((a, b) =>
        order === "oldest"
          ? a.createdAt.localeCompare(b.createdAt)
          : b.createdAt.localeCompare(a.createdAt),
      );

      const start = cursor === undefined ? 0 : Number(cursor);
      if (cursor !== undefined && start >= notes.length) {
        return toolError(
          "That cursor is no longer valid. Call list_notes without a cursor to start from the first page.",
        );
      }

      const page = notes.slice(start, start + limit);
      const nextCursor =
        start + limit < notes.length ? String(start + limit) : undefined;
      const summaries = page.map(summarize);
      const structured = { notes: summaries, nextCursor: nextCursor ?? null };

      const lines = summaries.map(
        (note) => `- ${note.id}: ${note.preview} (created ${note.createdAt})`,
      );
      const header =
        summaries.length === 0
          ? "No notes found."
          : `Showing ${summaries.length} note${summaries.length === 1 ? "" : "s"} (${order}${nextCursor !== undefined ? ", more available" : ""}):`;
      const text = [
        header,
        ...lines,
        ...(nextCursor !== undefined ? [`Next cursor: ${nextCursor}`] : []),
      ].join("\n");

      return {
        content: [{ type: "text", text }],
        structuredContent: structured,
      };
    },
  );

  server.registerTool(
    "get_note",
    {
      title: "Get note",
      description:
        "Return one saved note in full by its ID. Use this when the user asks to read or show a specific note and you already have its ID from list_notes or create_note; do not guess IDs. Returns a clear error if the note does not exist.",
      inputSchema: z.object({
        id: z
          .uuid(ID_ERROR)
          .describe(
            "The note's ID (UUID), as returned by list_notes or create_note.",
          ),
      }),
      outputSchema: noteSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      let note: Note | null;
      try {
        note = await env.NOTES.get<Note>(noteKey(id), "json");
      } catch {
        return toolError(
          "Could not read the note from storage right now. Try again in a moment.",
        );
      }
      if (!note) {
        return toolError(
          `No note found with ID "${id}". It may have been deleted or the ID may be wrong. Call list_notes to see the available note IDs.`,
        );
      }
      return {
        content: [
          {
            type: "text",
            text: `Note ${note.id} (created ${note.createdAt}): ${note.text}`,
          },
        ],
        structuredContent: note,
      };
    },
  );

  server.registerTool(
    "create_note",
    {
      title: "Create note",
      description:
        "Save a new account note and return its ID. Use this when the user asks to add, save or write down a note about a customer or account. Pass the full note as `text`; do not use this to read or change an existing note.",
      inputSchema: z.object({
        text: z
          .string("text must be a string containing the note's content.")
          .trim()
          .min(
            1,
            "text must not be empty. Include the note's content and try again.",
          )
          .max(
            2000,
            "text must be 2000 characters or fewer. Shorten the note and try again.",
          )
          .describe(
            "The note's text, 1 to 2000 characters. Include names, companies and dates the user gave you, for example 'Called Ali at Karachi Foods; wants a price list on Friday.'",
          ),
      }),
      outputSchema: noteSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ text }) => {
      const note: Note = {
        id: crypto.randomUUID(),
        text,
        createdAt: new Date().toISOString(),
      };
      try {
        await env.NOTES.put(noteKey(note.id), JSON.stringify(note));
      } catch {
        return toolError(
          "Could not save the note because storage is temporarily unavailable. Try again in a moment.",
        );
      }
      return {
        content: [
          { type: "text", text: `Created note ${note.id}: ${note.text}` },
        ],
        structuredContent: note,
      };
    },
  );

  server.registerTool(
    "delete_note",
    {
      title: "Delete note",
      description:
        "Permanently delete one saved note by its ID. Use this only when the user explicitly asks to delete or remove a specific note, after finding its ID with list_notes. Deletion cannot be undone.",
      inputSchema: z.object({
        id: z
          .uuid(ID_ERROR)
          .describe(
            "The ID (UUID) of the note to delete, as returned by list_notes or create_note.",
          ),
      }),
      outputSchema: deleteNoteOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ id }) => {
      let existing: string | null;
      try {
        existing = await env.NOTES.get(noteKey(id));
      } catch {
        return toolError(
          "Could not check the note before deleting it because storage is temporarily unavailable. Try again in a moment.",
        );
      }
      if (existing === null) {
        return toolError(
          `No note found with ID "${id}", so nothing was deleted. It may already be deleted or the ID may be wrong. Call list_notes to see the available note IDs.`,
        );
      }
      try {
        await env.NOTES.delete(noteKey(id));
      } catch {
        return toolError(
          "Could not delete the note because storage is temporarily unavailable. Try again in a moment.",
        );
      }
      return {
        content: [{ type: "text", text: `Deleted note ${id}.` }],
        structuredContent: { id, deleted: true },
      };
    },
  );

  return server;
});

// The agents wrapper serves only /mcp (its default route) and returns 404 for
// every other path, so the Worker needs no routing of its own.
export default {
  fetch: handler,
};
