# FE-TICKET-realtime-awareness: Dashboard does not reflect what is happening now

**Reported by:** Floor operators and plant manager

## Report
> "The floor changes every few seconds, but the screen feels frozen. I don't know if I'm looking at current data."

> "Live alerts don't always look like the ones already on the screen."

## Expected outcome
- New alerts and status changes appear without a manual reload.
- Live data is consistent with data loaded from the API (same fields, same labels, no duplicates).
- Operators can tell how fresh the data is.
- What the operator sees stays correct over a long-running session.

## Open questions (document your assumptions in PLAN.md)
- How do live events and REST data combine without showing conflicting information?
- What should the operator see when the connection drops?
- How do you avoid distracting operators with constant movement?
