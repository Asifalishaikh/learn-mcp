import { describe, expect, it } from "vitest";
import { exports } from "cloudflare:workers";

const META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1.0.0" },
  "io.modelcontextprotocol/clientCapabilities": {},
};

function toolRequest(
  name: string,
  args: Record<string, unknown>,
  id: number,
): Request {
  return new Request("https://example.com/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": "tools/call",
      "Mcp-Name": name,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: {
        name,
        arguments: args,
        _meta: META,
      },
    }),
  });
}

type ToolResult = {
  result?: {
    isError?: boolean;
    content?: Array<{ type: string; text?: string }>;
    structuredContent?: Record<string, unknown>;
  };
};

type CallResult = {
  isError: boolean;
  text: string;
  structured: Record<string, unknown> | undefined;
};

async function callTool(
  name: string,
  args: Record<string, unknown>,
  id: number,
): Promise<CallResult> {
  const response = await exports.default.fetch(toolRequest(name, args, id));
  expect(response.status).toBe(200);
  const body = (await response.json()) as ToolResult;
  return {
    isError: body.result?.isError === true,
    text: body.result?.content?.[0]?.text ?? "",
    structured: body.result?.structuredContent,
  };
}

describe("notes over stateless /mcp", () => {
  it("stores each concurrent create_note in KV without cross-talk", async () => {
    const texts = Array.from(
      { length: 20 },
      (_, index) => `Concurrent note ${index + 1} for account ${index + 1}`,
    );

    const created = await Promise.all(
      texts.map((text, index) => callTool("create_note", { text }, index + 1)),
    );

    const ids = created.map((result, index) => {
      expect(result.isError).toBe(false);
      const note = result.structured as {
        id: string;
        text: string;
        createdAt: string;
      };
      expect(note.text).toBe(texts[index]);
      expect(result.text).toContain(note.id);
      return note.id;
    });
    expect(new Set(ids).size).toBe(texts.length);

    const fetched = await Promise.all(
      ids.map((id, index) => callTool("get_note", { id }, 100 + index)),
    );
    fetched.forEach((result, index) => {
      expect(result.isError).toBe(false);
      expect(result.structured).toEqual({
        id: ids[index],
        text: texts[index],
        createdAt: expect.any(String),
      });
      expect(result.text).toContain(texts[index]);
    });
  });

  it("returns structured summaries, pages with a cursor, and deletes a note", async () => {
    const first = await callTool(
      "create_note",
      { text: "Called Ali at Karachi Foods; wants a price list on Friday." },
      201,
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await callTool(
      "create_note",
      { text: "Second note for the page test." },
      202,
    );
    const firstId = (first.structured as { id: string }).id;
    const secondId = (second.structured as { id: string }).id;

    const listed = await callTool(
      "list_notes",
      { limit: 1, order: "newest" },
      203,
    );
    expect(listed.isError).toBe(false);
    expect(listed.text).toContain("Showing 1 note");
    const page = listed.structured as {
      notes: Array<{ id: string; preview: string; createdAt: string }>;
      nextCursor: string | null;
    };
    expect(page.notes).toHaveLength(1);
    expect(page.notes[0].id).toBe(secondId);
    expect(page.nextCursor).not.toBeNull();

    const listedNext = await callTool(
      "list_notes",
      { limit: 1, order: "newest", cursor: page.nextCursor! },
      204,
    );
    const nextPage = listedNext.structured as typeof page;
    expect(nextPage.notes).toHaveLength(1);
    expect(nextPage.notes[0].id).toBe(firstId);
    expect(nextPage.notes[0].preview).toContain("Called Ali");

    const got = await callTool("get_note", { id: firstId }, 205);
    expect(got.isError).toBe(false);
    expect(got.text).toContain("Called Ali at Karachi Foods");
    expect(got.structured).toEqual({
      id: firstId,
      text: "Called Ali at Karachi Foods; wants a price list on Friday.",
      createdAt: expect.any(String),
    });

    const deleted = await callTool("delete_note", { id: firstId }, 206);
    expect(deleted.isError).toBe(false);
    expect(deleted.text).toBe(`Deleted note ${firstId}.`);
    expect(deleted.structured).toEqual({ id: firstId, deleted: true });

    const missing = await callTool("get_note", { id: firstId }, 207);
    expect(missing.isError).toBe(true);
    expect(missing.text).toContain("list_notes");
  });
});

describe("recoverable tool errors", () => {
  it("returns clear isError results for invalid inputs", async () => {
    const cases: Array<{
      tool: string;
      args: Record<string, unknown>;
      expected: string[];
    }> = [
      {
        tool: "create_note",
        args: { text: "   " },
        expected: ["text", "must not be empty"],
      },
      {
        tool: "create_note",
        args: { text: "x".repeat(2001) },
        expected: ["2000", "shorten"],
      },
      {
        tool: "create_note",
        args: {},
        expected: ["text"],
      },
      {
        tool: "get_note",
        args: { id: "not-a-uuid" },
        expected: ["id", "list_notes"],
      },
      {
        tool: "delete_note",
        args: { id: "not-a-uuid" },
        expected: ["id", "list_notes"],
      },
      {
        tool: "list_notes",
        args: { limit: 0 },
        expected: ["limit", "at least 1"],
      },
      {
        tool: "list_notes",
        args: { limit: 51 },
        expected: ["limit", "at most 50"],
      },
      {
        tool: "list_notes",
        args: { order: "random" },
        expected: ["order", "newest"],
      },
      {
        tool: "list_notes",
        args: { cursor: "not-a-cursor" },
        expected: ["cursor", "nextCursor"],
      },
      {
        tool: "list_notes",
        args: { cursor: "9999999999" },
        expected: ["cursor", "without a cursor"],
      },
    ];

    let id = 300;
    for (const testCase of cases) {
      const result = await callTool(testCase.tool, testCase.args, id++);
      expect(result.isError).toBe(true);
      for (const phrase of testCase.expected) {
        expect(result.text.toLowerCase()).toContain(phrase.toLowerCase());
      }
    }
  });

  it("returns actionable errors for missing notes", async () => {
    const missingId = "00000000-0000-4000-8000-000000000000";

    const missingGet = await callTool("get_note", { id: missingId }, 350);
    expect(missingGet.isError).toBe(true);
    expect(missingGet.text).toContain("No note found");
    expect(missingGet.text).toContain("list_notes");

    const missingDelete = await callTool(
      "delete_note",
      { id: missingId },
      351,
    );
    expect(missingDelete.isError).toBe(true);
    expect(missingDelete.text).toContain("nothing was deleted");
    expect(missingDelete.text).toContain("list_notes");
  });
});
