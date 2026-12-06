 (ed25519) to my fork `Asifalishaikh/learn-mcp`

  ## What I learned
  - How to set up Claude Code in the repo and let it read `AGENTS.md` and the skills (`build-mcp-server`, `build-mcp-app`, `build-mcpb`).
  - How to stop Claude from committing: deny rules in `.claude/settings.local.json`, checked under `/permissions` → **Deny**. This is a permission boundary, not just a   request in a prompt.
  - How SSH login works without a password: `ssh -T git@github.com` → GitHub sends a challenge → my private key signs it → GitHub verifies with the public key I          uploaded. The private key never leaves my machine.
  - Where secrets live: `.dev.vars` locally (gitignored) and `wrangler secret put` in production. If a key leaks, rotate it first.
  - Shell basics: `>` writes, `cat` only reads; single quotes stop bash expanding `!`; a heredoc's `EOF` must start at column 1; `Ctrl+C` cancels; prompt `$` vs `>`      shows the state.
  - HTTP: status code, headers and JSON body are different parts; a 404 means "couldn't find it", not "the answer is no".

  ## The seven checks
  | Check | Passed? | What I read |
  |---|---|---|
  | 1. Git and GitHub | Yes | Fork is origin; commit and tag `step-00-done` pushed |
  | 2. The terminal | Yes | Versions OK; `export` lives in one shell only |
  | 3. Reading TypeScript | Yes | Read `checkStock`: `.int()` rejects 2.5; `await` is required or `res.ok` is undefined; 404 returns an error message, not "no stock" |   | 4. HTTP, JSON and APIs | Yes | 200 OK; `content-type: application/json`; body field `"default_branch": "main"`; missing repo → 404 |
  | 5. SQL basics | Yes | JOIN → WHERE (drops order 12) → GROUP BY: `Karachi Foods / 500`; `customers.id` primary key, `orders.customer_id` foreign key |
  | 6. Keeping secrets safe | Yes | `.dev.vars` locally, `wrangler secret put` deployed, rotate first on a leak |
  | 7. Working with Claude | Yes | Adapted to Claude Code on Ubuntu (README fallback): `AGENTS.md` read, skills found, deny rules verified |

## Self-check
  1. `quantity: 2.5` fails `.int()`, so `safeParse` returns `success: false`; the function returns `{ok:false, ...}` and never calls `fetch` (nothing is thrown).         2. A new terminal prints nothing for an exported variable because `export` lives only in that shell process; `.dev.vars` is a file Wrangler reads each run.
  3. Leaked key: rotate/revoke first (assume it is already copied), then clean history.

  ## What I would do differently
  - Use nano or a one-line `printf` for file writes — multi-line heredoc pastes get truncated in the terminal.
  - Use single quotes for `node -e`, because bash expands `!` inside double quotes.

