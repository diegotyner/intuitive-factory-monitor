# PLAN

### Dev Approach

Going to build out a frontend that serves the following. If time permits, build out a small demo backend to allow for history

### Views

Will explain reasoning below

##### Dash

Status, connections (API/socket)
Show alerts (need) /unack alerts (future)
Zones/reporting machines
HEALTH status, degredation? etc.

##### Alerts

Views/sorting:

- severity
- recency

Filters:

- zones
- machines?

Maybe even quick status on zone specific data

##### Zone Detail

ZONE specific. They work in one zone at a time.
Low clicks, machine health. maybe even poll for live data?

- user story was want data confidence, show a quick status on when/how data arrived

##### Topology

Lay out the floor visually

### User Profiles

##### Floor supervisor

Wants:

- Birds eye view (dash/topology)
- Quick monitor (dash)
- Triage/severity (Alerts)
- Delegate (delegation, future)

##### Operator

Wants:

- Confidence:
  - In their data, explain what they see
  - They are working correctly. (delegation, future)
- Telemetry, specific, LOW click (Zone Detail)

##### Developer

The application should be extensible
Application should have good dev/practices: unified codebase etc. etc.

### Story Summary

##### 1 - Factory Overview

Supervisors/Operators want to see what state the floor is in / where to get started

##### 2 - Active Problems

Operators want to see and manage what is going on, handle the "bad day" case
What/where/how severe
Handle 'clear everything, nothing left' case

##### 3 - Realtime awareness

Floor keeps changing, data should too.
Users should feel safe in data
Combine data

##### 4 - Topology

Operators would like to see the floor laid out visually.

### Future

Small backend solves a lot of data persistence issues and adds useful supervisor features:

History:

- Log searching (operators like)
- alert saving
- recurring issues / fault machines

Fallback info:

- have a consistent source of info, losing a route on serves historical data

Delegation/coordination:

- Supervisors can asign issues, etc.
- Easy to see what issues are not being tackled
