# <App name> (Angular / React frontend)

## Commands
- `npm start` — dev server · `npm test` — unit tests · `npm run e2e` — Playwright · `npm run lint`

## Architecture
- `src/app/features/<feature>/` — feature folders (components, state, services)
- `src/app/shared/` — design-system components; reuse before creating new ones
- API access only through generated clients in `src/app/api/` (never hand-written fetch calls)

## Conventions
- Components: small, presentational vs container split; strict typing for inputs/outputs
- State: <signals / NgRx / Zustand> — follow existing patterns in the feature
- Accessibility: every interactive element keyboard-reachable with an accessible name
- Styling: design tokens only; no hard-coded colours

## Workflow
- For UI changes, describe the visual change and verify in the browser (or Playwright screenshot) before finishing.
- Add or update a component test for behaviour changes.
