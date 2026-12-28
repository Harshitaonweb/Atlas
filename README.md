# PROJECT ATLAS

**The Intelligence Behind Tomorrow's Cities.**

An AI-powered urban digital twin and intelligence platform. The initial demonstration city is Patna, Bihar, India.

## Overview

ATLAS creates a virtual representation of real cities using geographical information, infrastructure datasets, environmental observations, and analytical models. It enables users to:

- **SEE** a real city in an interactive 3D environment
- **MONITOR** available real-world urban conditions
- **ANALYSE** geographical patterns and potential problems
- **PREDICT** possible future conditions
- **SIMULATE** hypothetical changes and observe consequences
- **DECIDE** using evidence-based analytical recommendations

## Tech Stack

### Frontend
- React 18 + TypeScript
- Vite for fast development
- Tailwind CSS with ATLAS design system
- MapLibre GL JS for 3D mapping
- Three.js for 3D building rendering
- Recharts for data visualization
- Framer Motion for animations
- Zustand for state management

### Backend
- FastAPI (Python 3.9+)
- PostgreSQL + PostGIS for spatial data
- Redis for caching
- GeoPandas/Shapely for geospatial processing

## Project Structure

```
atlas/
├── frontend/           # React TypeScript application
│   ├── src/
│   │   ├── components/ # UI components
│   │   ├── hooks/      # Custom React hooks
│   │   ├── lib/        # Utilities, store, API client
│   │   └── types/      # TypeScript types
│   └── public/         # Static assets
├── backend/            # FastAPI Python application
│   ├── src/            # API, services, models
│   └── tests/          # Backend tests
├── docs/               # Documentation
│   ├── PLAN.md         # Development roadmap
│   ├── DECISIONS.md    # Technical decisions
│   └── HANDOFF.md      # Session handoff notes
└── data/               # Data storage (gitignored)
```

## Quick Start

### Frontend

```bash
cd frontend
npm install
npm run dev     # Start development server at http://localhost:3000
npm run build   # Production build
```

### Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn src.main:app --reload  # Start at http://localhost:8000
```

### Database

```bash
# Using Docker for PostgreSQL + PostGIS
docker run --name atlas-postgis \
  -e POSTGRES_PASSWORD=atlas \
  -p 5432:5432 \
  -v atlas_pgdata:/var/lib/postgresql/data \
  postgis/postgis
```

## Features

### Digital Earth Module
- Interactive 3D representation of Patna
- Real geographical coordinates and data
- 3D buildings, roads, water bodies
- Smooth camera controls (zoom, rotate, pan)
- Multiple visualization modes

### Urban Intelligence
- Traffic intelligence with congestion visualization
- Environmental monitoring (AQI, weather)
- Flood vulnerability assessment
- Infrastructure mapping

### ATLAS AI
- Intelligent assistant for urban queries
- Tool-based analysis system
- Map highlighting integration
- Evidence-backed responses

### Simulation Lab
- Road closure impact analysis
- Extreme rainfall scenarios
- Population growth simulation
- Infrastructure placement planning

## Data Sources

| Source | Purpose | Update Frequency |
|--------|---------|------------------|
| OpenStreetMap | Buildings, roads, facilities | Continuous |
| Overpass API | Geospatial queries | On-demand |
| Open-Meteo | Weather, rainfall | Hourly |
| OpenAQ | Air quality | Hourly |
| OSRM | Routing | Static |

## Development Phases

1. **Phase 1**: Foundation - Frontend/backend setup, database
2. **Phase 2**: Digital Earth - 3D map, interactions
3. **Phase 3**: Data Acquisition - OSM, weather, air quality
4. **Phase 4**: Urban Intelligence - Dashboard, monitoring
5. **Phase 5**: ATLAS AI - Assistant integration
6. **Phase 6**: Predictive Intelligence - Models
7. **Phase 7**: Simulation Lab - Scenario testing
8. **Phase 8**: Time Machine - Historical/future views

## Brand Identity

- **Tagline**: "The Intelligence Behind Tomorrow's Cities."
- **Primary Colors**: Dark theme with electric cyan (#19C5F0)
- **Design**: Futuristic, sophisticated, professional

## License

This project is proprietary software.

---

Built with ❤️ for smarter cities