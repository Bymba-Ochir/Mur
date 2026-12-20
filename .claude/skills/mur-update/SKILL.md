---
name: mur-update
description: Refresh Mur's handoff, project status, roadmap, changelog and design documentation using actual changes and verified results.
---

Read AGENTS.md, CLAUDE.md, PROJECT_STATUS.md, ROADMAP.md, DESIGN_SYSTEM.md and CHANGELOG.md. Scope is $ARGUMENTS. Use the repository, test outputs and user decisions as evidence. Write in Mongolian.

1. Compare local work with HEAD. Separate earlier edits, new changes and published revisions. Record the Ulaanbaatar date, branch, commit, checks run, evidence source, skipped work and next action. Never add subset test counts to a full run.
2. Update PROJECT_STATUS.md. Add user-visible changes to the unreleased section of CHANGELOG.md without duplicating existing entries. Adjust ROADMAP.md only for actual priority or completion changes, DESIGN_SYSTEM.md only for UI decisions, and CLAUDE.md only for durable workflow changes.
3. If the separate OneDrive handoff is in scope and available, synchronize the current summary while keeping useful history. Keep private paths, account identifiers, credentials, contact details and raw logs out of tracked files. Never present proposed pilot targets as measured outcomes.
4. Verify relative links, file references and command names. Report the changed documents and remaining uncertainties. Do not modify app code, skill files, dependencies or deployment settings.
