# Browser regressions

Install Chromium once, then run the suite from `frontend/`:

```bash
npx playwright install chromium
npm run test:e2e
```

The tests mock every API response and cover all dashboard routes at 320, 390,
768, 1024, and 1440px, every tab at the three smallest widths, target-card
containment, Restock log warning/error containment, internal table scrolling,
Colour of the Week populated/empty/error states and long-value containment, and
Skiper bulb theme-toggle state, keyboard navigation, and reduced-motion behavior.

`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` can point to an existing Chromium binary
when the bundled browser is unavailable.
