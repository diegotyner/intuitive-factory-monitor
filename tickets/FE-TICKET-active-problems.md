# FE-TICKET-active-problems: Operators cannot see or manage active problems

**Reported by:** Floor operators, night shift

## Report
> "Operators need a way to see and manage active problems across the factory floor. They should be able to quickly understand what's going wrong, where, and how severe it is. They also need to be able to acknowledge problems they're working on."

> "During a bad night we had 50+ alerts and couldn't find the critical ones. After the team cleared everything we were left looking at a blank page."

> "Some alerts looked wrong: missing information, odd dates, or a machine in the wrong area."

## Expected outcome
- Operators see what is wrong, where, and how severe, with the worst problems first.
- Operators can acknowledge a problem; acknowledged problems remain visible and distinguishable from unhandled ones.
- The view works with 0, ~6, and 50+ alerts.
- Loading, error, and empty states tell the operator what happened and what to do next.
- Bad or inconsistent alert data is handled deliberately rather than shown as-is.

## Open questions (document your assumptions in PLAN.md)
- What does "manage" mean here? Is acknowledge enough?
- How should filtering, grouping, or sorting work as volume grows?
- What should happen to the UI if an acknowledge request fails?
