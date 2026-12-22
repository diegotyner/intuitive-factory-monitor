# Factory Monitor — Problem Statement

**Duration:** 120 minutes
**Format:** Live coding session followed by a panel presentation

You are joining the team that maintains **Factory Monitor**, a real-time dashboard that helps factory operators watch the production floor and respond when something goes wrong. The floor is organized into **zones** (Assembly, Welding, Painting, Packaging). Each zone contains **machines** that report telemetry and raise **alerts**.

Operator feedback has been collected in the support queue and documented in the `tickets/` folder. Your task is to investigate the tickets, decide what the right experience should be, build it, and verify your work. The README documents the technical setup.

> **The starter project is a sample template, not a prescribed design.** It gives you a working dev server, mock data, data hooks, and empty pages so you can start quickly. The layout, components, and visual design are entirely yours to decide. We are interested in how you think through this *visually*: what an operator should see, in what order, and why. Feel free to sketch, restructure, or replace anything in the template.

The tickets cover:

- **Factory overview (`FE-TICKET-factory-overview`):** Operators have no quick way to tell what state the floor is in or where to look first.
- **Active problems (`FE-TICKET-active-problems`):** Operators need to see and manage what is going wrong on the floor, on a calm day and a bad one.
- **Real-time awareness (`FE-TICKET-realtime-awareness`):** The floor keeps changing, and operators need to know what they are looking at is current.
- **Factory topology *(stretch)* (`FE-TICKET-topology`):** Operators would like to see the floor laid out visually.

## Workflow

1. Read the tickets and explore the code and data in the repo.
2. Write a short plan in `PLAN.md` before you start building.
3. Build and verify your changes. Leave the application in a runnable state.
4. Keep `NOTES.md` as you go: decisions, assumptions, anything surprising you ran into, how you dealt with it, and what you would do next.

## Submission

- Create a **public GitHub repository** and commit as you go.
- AI assistance is allowed, and you are responsible for the final result. You will be asked to explain your code, your decisions, and your tradeoffs in detail afterward.
- After this session you will present your work to a panel of developers and a product manager, who will review your repository and ask questions about your implementation.
