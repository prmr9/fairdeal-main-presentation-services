# Changelog

## Unreleased
- KIRA-88: Overview page: make the top cards clickable and show what needs attention (DevAgent)
- KIRA-52: Admin console: make list search match what is on screen, and show "No matches" and "Couldn't load" instead of "No orders yet" (DevAgent)
- KIRA-51: Customer app: every cart line has Remove, shows why it is unavailable, and − at the minimum removes the line; a message above Place order names what blocks checkout. Quantity rules live in `mobile/src/cartQuantity.ts` with unit tests run by root `npm test` (DevAgent)
- KIRA-27: Console foundation: design tokens, focus and motion rules, shared skeleton and status styles, with no visual change (DevAgent)
- KIRA-24: Add a 7 days / Monthly / Yearly range switch to the Overview "Order value" chart — one chart, three client-side views over a single dashboard payload (DevAgent)
- KIRA-15: Rebuild the Business Console Settings page as a sectioned enterprise settings console, with no change to Settings behaviour (DevAgent)
- KIRA-2: Add a notification bell with unread indicator and recent-activity panel to the Business Console header (DevAgent)