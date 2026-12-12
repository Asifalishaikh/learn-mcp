# PROGRESS — panaversity/learn-mcp (CCDV-F Bootcamp Part I)

## Status
- Step 00: COMPLETE — commit 4956e4b, tag `step-00-done` pushed to fork. NOTES.md committed.
- Step 01: starting (planning phase).

## Environment
- Ubuntu 24.04 WSL, bash, Claude Code CLI from repo root.
- node v24.20.0 · npm 11.19.0 · git 2.43.0 · wrangler 4.170.0
- origin = git@github.com:Asifalishaikh/learn-mcp.git (SSH)

## Guardrails
- `.claude/settings.local.json` denies: git commit/push/tag, wrangler deploy/secret.
  Verified under /permissions -> Deny.
- Never commit or push. Never edit bootcamp-owned files (README.md, AGENTS.md,
  SUBMITTING.md, .claude/skills/, step READMEs). My notes go in NOTES.md.
- No secrets in this file or anywhere committed. `.dev.vars.example` only.

## How we work
- Learning mode: explain concepts before typing; small steps, one command at a time.
- I run every command, review diffs, commit, tag, push, deploy, and test in Claude/ChatGPT.
- Keep replies short (token budget).
