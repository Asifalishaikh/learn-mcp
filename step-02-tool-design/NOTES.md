Live MCP URL: https://learn-mcp-step-02.agentic-dev.workers.dev/mcp

# Step 02 notes

## Bad vs. good tool design

The deliberately bad tool is `save` in `src/bad-save-tool.ts`; the good
version is `create_note` in `src/index.ts`. The bad file is not imported or
registered by the server, so it does not affect the running Worker.

| Aspect | Bad: `save` | Good: `create_note` |
| --- | --- | --- |
| Name | Vague verb with no object: what does it save? | Verb + resource: clearly creates a note |
| Description | None | Says what it does, when to use it, what to pass, and what not to use it for |
| Input schema | `{ data?: any }`, optional, unlimited | Required `text`, trimmed, 1–2000 characters, with an example in `.describe()` |
| Output | Bare `"ok: ..."` text | Structured `{ id, text, createdAt }` matching an `outputSchema`, plus a short text summary |
| Annotations | None | Explicitly non-read-only, non-destructive, non-idempotent, closed-world |
| Errors | None; anything is accepted | Clear validation errors and recoverable missing-note messages |

### Why the good version gets called correctly more often

1. **The model only sees the name, description and schema.** `create_note`'s
   description says it adds or saves a note about a customer or account, so
   prompts like "write down that Ali wants a price list" map to it directly.
   `save` has no description, so the model has to guess what it saves and when
   it is appropriate.
2. **Names are search keys.** Clients such as claude.ai search tools for words
   from the user's request. `create_note` contains "note" and its description
   uses "add", "save" and "write down"; `save` shares no words with a note
   request, so it can be missed entirely.
3. **A tight schema guides the arguments.** `create_note` tells the model the
   one required field is `text`, with length limits, and rejects invalid calls
   with an actionable message. `data?: any` accepts any shape — the model may
   send `{ name }`, `{ note }`, or omit it — and there is no error to recover
   from.
4. **Clear results and annotations help the host and the next call.** The good
   tool returns the new ID and structured content the model can reuse, and its
   non-destructive annotation tells the host it is safe to run. `save` returns
   an opaque `ok` and no ID, and leaves the host to assume the worst.

In short, the good tool removes ambiguity at every step the model touches
(name, description, schema, result), so it is selected for the right request
and called with the right arguments more often.


## Reflection

- **What I learned:** How to design MCP tools so the model chooses and calls
  them correctly: clear names and descriptions, tight Zod input schemas,
  structured output with a short text summary, and annotations
  (`readOnlyHint: true` for read tools, `destructiveHint: true` and
  `readOnlyHint: false` for `delete_note` so the host can ask before calling it).
  I also learned why notes must live in an external shared store such as
  Cloudflare Workers KV (or D1/Durable Objects): every copy of the Worker reads
  and writes the same data in one central place instead of keeping state in
  Worker memory.
- **What was hard and how I got past it:** Understanding Worker statelessness
  and making the tool names, descriptions and schemas clear enough that the
  model picks the right notes tool. I got past it by testing the deployed
  server in Claude and ChatGPT and reading the tool errors carefully.
- **What I will learn next on my own:** How to expose the notes as MCP
  resources and prompts in step 03.


## Answer
1:A  
2:B  
3:C  
4:D  
5:A
6:B  
7:A  
8:A  
9:C  
10:A; Ans:D  
11:c  
12:b  
13: d  
14:A  
15:A  ans B