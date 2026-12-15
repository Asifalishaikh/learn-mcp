import { describe, expect, it } from "vitest";
import { exports } from "cloudflare:workers";

const META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1.0.0" },
  "io.modelcontextprotocol/clientCapabilities": {},
};

function greetRequest(name: string, id: number): Request {
  return new Request("https://example.com/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": "tools/call",
      "Mcp-Name": "greet",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: {
        name: "greet",
        arguments: { name },
        _meta: META,
      },
    }),
  });
}

type CallResult = {
  result?: { content?: Array<{ type: string; text?: string }> };
};

describe("stateless /mcp", () => {
  it("returns each caller's own name across 20 concurrent greet calls", async () => {
    const names = Array.from(
      { length: 20 },
      (_, index) => `Person ${index + 1}`,
    );

    const responses = await Promise.all(
      names.map((name, index) =>
        exports.default.fetch(greetRequest(name, index + 1)),
      ),
    );

    const texts = await Promise.all(
      responses.map(async (response) => {
        expect(response.status).toBe(200);
        const body = (await response.json()) as CallResult;
        return body.result?.content?.[0]?.text ?? "";
      }),
    );

    // Each response must carry its own name, never a concurrent caller's.
    texts.forEach((text, index) => {
      expect(text).toBe(`Hello, ${names[index]}! Welcome to Stockroom.`);
    });
    expect(new Set(texts).size).toBe(names.length);
  });
});
