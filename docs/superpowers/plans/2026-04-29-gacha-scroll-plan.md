# Gacha Scroll Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the gacha page as a mobile-first scroll ceremony with forced first animation, optional skip afterward, and animated result reveal.

**Architecture:** Keep the feature inside the existing `GachaPanel` boundary. Add small pure helpers for first-animation persistence and result ordering so they can be tested without rendering React.

**Tech Stack:** React, TypeScript, CSS animations, existing Zustand store and `gachaApi`.

---

### Task 1: Animation State Helpers

**Files:**
- Create: `src/ui/panels/gachaPanelState.ts`
- Create: `src/ui/panels/gachaPanelState.test.ts`

- [ ] Add helpers for localStorage-backed first-animation state, skip preference, and high-quality-last result ordering.
- [ ] Run the helper test bundled through esbuild, confirm it fails before implementation and passes after.

### Task 2: Gacha Panel Interaction

**Files:**
- Modify: `src/ui/panels/GachaPanel.tsx`

- [ ] Replace loading-only behavior with `ceremony` and `result` phases.
- [ ] Make first pull always play animation.
- [ ] Show skip toggle only after first animation has completed.
- [ ] Add result close and replay-safe cleanup.

### Task 3: Mobile-First Scroll UI

**Files:**
- Replace: `src/ui/panels/GachaPanel.css`

- [ ] Rebuild the page as header, pool switch, scroll stage, pity panel, bottom actions.
- [ ] Add ceremony overlay with scroll, flying slips, ink bloom, skip button.
- [ ] Add result overlay with staggered cards and quality-specific effects.
- [ ] Add responsive rules for small mobile and desktop.

### Task 4: Verification

**Commands:**
- `npx esbuild src/ui/panels/gachaPanelState.test.ts --bundle --platform=node --format=esm --outfile=/private/tmp/gachaPanelState.test.mjs`
- `node /private/tmp/gachaPanelState.test.mjs`
- `npm run build`

**Expected:** Helper test passes and production build completes.
