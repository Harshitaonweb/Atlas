# Demonstration guide (about 8 minutes)

Before the audience arrives: start the backend and frontend, open http://localhost:3000 in Chrome, open the app once and
hit Settings → Replay intro so the intro plays fresh. A machine with a GPU keeps the 3D city smooth.

| Act | Do | Say / point at |
|-----|----|----------------|
| 1. Enter ATLAS | Click **ENTER ATLAS** | The globe is real map data; the camera flies to the Patna study area (114 km²). |
| 2. Explore | Digital Earth → *Gandhi Maidan*; click a building | 174,140 real footprints. The inspector shows the footprint source (e.g. Google Open Buildings), the height and where it came from (2.5D estimate, tag, or assumed 2 floors), the zone's flood class and the nearest hospitals by drive time. |
| 3. Understand | Traffic → drag the hour to 18:00 · Environment · Flood | Traffic is labelled **synthetic** (no feed exists). Weather and air are Open-Meteo/CAMS **model** values with timestamps. Flood is a **relative** vulnerability ranking with river vs rainfall indices, not a forecast. |
| 4. Question | ATLAS AI → *"Which areas of Patna should receive greater attention during extreme rainfall?"* | The answer lists areas with residents in high-susceptibility zones, runs a 250 mm scenario, highlights the map, and the evidence panel shows sources, assumptions and limitations. |
| 5. Change | Simulation Lab → Road closure: click a busy road, **Run** · toggle Baseline/Simulated · Extreme rainfall: **Sweep 25–300 mm** | Detour, affected sampled trips, slower hospital access; then ponding potential rising with rainfall. Every frame is a separate scenario. Save one. |
| 6. Future | City Time Machine → 2000 … 2020 → 2035 | 1 km columns: WorldPop estimates through 2020, then a hypothetical projection; people per hospital rises from 4,068 to about 5,200 if nothing is built. |
| 7. Decide | ATLAS AI → *"Based on this analysis, what infrastructure improvements should the city prioritise?"* → Reports | The report lists observations, problem areas, interventions (drainage survey areas, a candidate health-facility site, fire-station data gap), assumptions and limitations; download or print it. |

Good follow-ups: "Compare Mithapur and Rajendra Nagar", "Where should a new hospital be built?", "What happens if the
population of Mithapur increases by 20%?".

If the network drops during the demo, weather/air panels show cached data marked as cached; the city, flood, access and
simulations run entirely locally.
