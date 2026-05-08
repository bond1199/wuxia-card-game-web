# Hero Growth Cost Preview Design

## Goal

Show hero upgrade and star-up resource requirements before the player taps the action button.

## Decisions

- Upgrade costs are backend-owned. The frontend reads compatible backend fields such as `levelUpCost`, `level_up_cost`, `upgradeCost`, `upgrade_cost`, and nested `nextUpgrade.costs`. If no backend cost is present, the UI says `消耗待后端同步`.
- Star-up costs are backend-first. If the backend does not provide a cost, the frontend falls back to the documented hero fragment table: 30, 60, 120, 240, 480 fragments for 1 to 6 stars.
- Cost rows show readable resource names, required amount, and owned amount when the frontend can infer it from backend data, player currency, or hero fragments.
- Existing backend action calls remain authoritative. The frontend preview does not bypass backend validation.

## Files

- `src/ui/panels/heroGrowthCost.ts`: pure cost parsing and formatting helpers.
- `src/ui/panels/heroGrowthCost.test.ts`: cost parsing regression tests.
- `src/ui/panels/HeroPanel.tsx`: renders the cost preview and preserves returned cost fields.
- `src/ui/panels/HeroPanel.css`: responsive cost preview styles.
- `src/config/heroConfig.ts`: preserves backend cost fields when merging hero instances with config.
- `src/store/gameStore.ts`: declares optional backend cost fields on `Hero`.
