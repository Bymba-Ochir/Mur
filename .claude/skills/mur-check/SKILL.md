---
name: mur-check
description: Check Mur's local repository, migration history, dependencies, tests and build. Use for a health report or a targeted local verification.
---

Read AGENTS.md, CLAUDE.md, PROJECT_STATUS.md and package.json from the Mur repository root. Report in Mongolian. Requested scope is $ARGUMENTS. Treat it as the feature or test scope, never as shell input.

1. Identify branch, HEAD, staged and local changes. Protect unrelated work. Verify Node against .nvmrc and check that tests use the project's local-only DB guard. Never print secrets.
2. For a focused request, run the relevant existing tests. Otherwise check npm run db:check, npm run audit:security, npm run typecheck, npm run lint, npm test and npm run build. For the history comparison run `npm run db:check -- --against <sha>` with the full 40-character base SHA. For uncommitted changes resolve it with `git rev-parse HEAD`. On Windows use npm.cmd. Stop the sequence at the first failed command. Do not infer a pass from skipped tests.
3. For DB or integration coverage use docs/LOCAL-DATABASE.md and docs/TESTING.md. Check npm run db:status first. If unavailable, distinguish untested flows from failures. Do not reset an existing DB or use hosted credentials. If a repeat run returns HTTP 429, check the shared quota and report the failing test. Keep the original assertion and rate limits.
4. Summarize the exact commands, revision, counts, first failure or blocker, and next useful action. Do not edit source, publish or stage files as part of a check.
