# PROJECT ATLAS — product brief (condensed)

Condensed from the original brief given in the first development session. The non-negotiable rules are verbatim.

**ATLAS — Advanced Territorial & Location Analytics System.** Tagline: *"The Intelligence Behind Tomorrow's Cities."*
An AI-powered urban digital twin. First city: Patna, Bihar, India; the platform must support more cities by configuration.

## Mission
Let a user SEE a real city in 3D, MONITOR available conditions, ANALYSE patterns and problems, PREDICT possible futures,
SIMULATE hypothetical changes, and DECIDE with evidence-backed recommendations — with uncertainty communicated clearly.

## Identity
Futuristic, intelligent, trustworthy, professional. Dark command-centre design: background #07111F, panels #10243A,
electric cyan #19C5F0, blue #568CFF, success #45D6A5, warning #FFB547, critical #FF5B68. Inter / Space Grotesk.
Restrained glass and glow; the 3D city is the hero; no generic admin dashboard.

## Modules
1. **Digital Earth** — real 3D city (buildings, roads, rivers, parks, landmarks), selection, search, layers, 2D/3D, fullscreen,
   modes: standard, dark digital twin, traffic, flood, environmental, infrastructure, population density.
2. **Urban Intelligence** — traffic (from suitable sources only), environment (AQI, PM, weather, rain, with timestamps),
   water and flood (rainfall, river proximity, elevation, slope, drainage; vulnerability ≠ forecast), infrastructure access.
3. **ATLAS AI** — one orchestrator over tools (geographic query, traffic, environment, flood, infrastructure, accessibility,
   simulation, report). It retrieves data, computes, highlights the map, shows evidence and uncertainty, never invents statistics.
4. **Predictive intelligence** — traffic estimate (clearly labelled synthetic if no history), flood-vulnerability assessment
   (documented weighted model, not a validated prediction), environmental analysis (label interpolation/estimates).
5. **Simulation Lab** (signature) — road closure (routing engine; route change ≠ traffic prediction), rainfall scenarios
   (no implied water propagation without a flow model), population growth, new infrastructure. Baseline vs simulated,
   numbers, affected areas, assumptions, limitations, saved scenarios.
6. **City Command Centre** — overview counts, risk monitoring, analytics, alerts with category/location/severity/time/source.
7. **Geographical intelligence** — select buildings/roads/regions, search, draw areas, compare neighbourhoods; selection is AI context.
8. **City Time Machine** — historical, current, predicted, hypothetical views on a timeline; futures are never presented as fact.

## Demonstration (7 acts)
Enter ATLAS (globe → Patna) · explore the city and inspect a building · switch traffic, environment, flood modes · ask
"Which areas of Patna should receive greater attention during extreme rainfall?" · close a road and change rainfall in the
Simulation Lab · show a hypothetical future in the Time Machine · ask "Based on this analysis, what infrastructure improvements
should the city prioritise?" and produce an evidence-backed report.

## Non-negotiable rules (verbatim)
1. Do not create a static mockup.
2. Do not create a generic dashboard.
3. Do not use random data and present it as live information.
4. Do not create fake AI responses.
5. Do not create simulations that only change map colours.
6. Do not hardcode every geographical feature.
7. Do not compromise geographical accuracy.
8. Do not expose API keys in frontend code.
9. Do not make buttons that perform no action.
10. Do not allow unavailable APIs to crash the entire application.
11. Do not sacrifice performance for unnecessary visual effects.
12. Do not build disconnected modules.
13. Do not present estimates as validated predictions.
14. Do not claim that the product has real-time capabilities unless the relevant data pipeline supports them.
15. Keep the application runnable throughout development.
16. Test every major feature.
17. Document important engineering decisions.
18. Maintain a consistent visual design system.

When a feature cannot be implemented accurately with available data, build the best technically honest alternative and document
the limitation. Ask permission before incurring costs, creating accounts, deploying paid services or handling credentials.

## Process rules for agents
AGENTS.md short and stable; docs/PLAN.md roadmap checklist with current milestone; docs/DECISIONS.md one or two lines per
decision; docs/HANDOFF.md overwritten at the end of every session.
