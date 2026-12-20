---
name: mur-review
description: Review Mur user flows, accessibility, responsive layouts and design tokens on local desktop and mobile browsers. Use for UI or UX reviews.
---

Review $ARGUMENTS as a route or flow. If none is supplied, cover home, listings, both report forms, pet detail, guest sightings and clinics. Read DESIGN_SYSTEM.md, PROJECT_STATUS.md and the related components first.

- Use a loopback build with local test data or existing Playwright fixtures. Confirm the server belongs to Mur. Run relevant specs from tests/e2e, including feedback-contrast.spec.ts, audit-responsive.spec.ts and sticky-sidebar.spec.ts when applicable. Do not submit real reports, contact people or change production.
- Check MN and EN, light and dark, 320×568, 390×844, 844×390, tablet and desktop. Exercise keyboard order, Escape and focus return. At 1100 px a clinic map opens on request. At 1101 px verify a single sidebar map. Check a second page of results and return navigation.
- For affected controls verify readable text, borders, loading, errors, empty states and privacy. Check that the lost-pet flow preserves manual district corrections and the guest flow does not expose hidden contacts.
- Report in Mongolian, most consequential findings first. For each include route, viewport, steps, expected vs observed behavior, source reference and a small fix. Separate fixtures and emulation from real devices and live data. Mark any untested route. A review alone does not request source edits.
