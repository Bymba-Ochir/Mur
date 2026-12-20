---
name: mur-release
description: Assess Mur release readiness against CI, database compatibility, privacy checks and rollback evidence. Produces a preflight report without publishing.
---

Use $ARGUMENTS as the candidate revision or scope. Default to the current working tree. Read AGENTS.md, CLAUDE.md, docs/DEPLOYMENT.md, docs/TESTING.md and .github/workflows/ci.yml. Keep unrelated local work separate.

1. Identify HEAD and the exact changed files, including untracked files. Distinguish local, GitHub and deployed revisions. Never assume a green build means CI or production is healthy.
2. Check the local DB target and Node version. Run npm run audit:security, npm run db:check, npm run typecheck, npm run lint, npm test and npm run build. Use npm.cmd on Windows. Stop on a failure. For migrations, compare with `npm run db:check -- --against <sha>` using a verified 40-character base SHA and verify migrations on a fresh disposable DB. Never reset an existing database. Identify manual pre-deploy and post-deploy steps.
3. Check `npm run db:status` first. Use a disposable local stack for `npm run db:test` and one full `npm run test:e2e`. Shared limits persist between runs. Follow docs/TESTING.md if a repeat run returns 429. Verify auth, privacy, duplicate publication, guest photo consent and resolution. Check CI for the exact revision if available. Distinguish missing evidence from a failing test.
4. Return a Mongolian readiness decision with blockers, test counts, skipped items, migration dependencies, rollback candidate and checks for the deployed version. Never stage, commit, push, deploy, roll back or execute production SQL through this preflight.
