# PROJECT ATLAS - Development Guide

## Tech Stack

### Frontend
- **Framework**: React 18 + TypeScript
- **Build Tool**: Vite
- **Styling**: Tailwind CSS
- **3D Mapping**: MapLibre GL JS + Three.js (3D buildings)
- **Visualizations**: Recharts
- **Animations**: Framer Motion
- **State Management**: React Query + Zustand

### Backend
- **Framework**: FastAPI (Python 3.9+)
- **Data Validation**: Pydantic
- **Database**: PostgreSQL 16+ with PostGIS
- **Caching**: Redis
- **AI Integration**: LLM API + structured tool calling

### Geospatial
- **Processing**: GeoPandas, Shapely, Rasterio
- **Routing**: OSRM (Open Source Routing Machine)
- **Data Sources**: OpenStreetMap, Overpass API, Open-Meteo, OpenAQ

## Project Structure

```
atlas/
├── frontend/           # React TypeScript application
│   ├── src/
│   │   ├── components/ # Reusable UI components
│   │   ├── hooks/      # Custom React hooks
│   │   ├── lib/        # Utility libraries (API clients, map config)
│   │   ├── types/      # TypeScript type definitions
│   │   └── assets/     # Static assets
│   └── public/         # Public assets
├── backend/            # FastAPI Python application
│   ├── src/
│   │   ├── api/        # REST API endpoints
│   │   ├── models/     # Data models and schemas
│   │   ├── services/   # Business logic services
│   │   ├── utils/      # Utility functions
│   │   └── data/       # Data acquisition and processing
│   └── tests/          # Backend tests
├── docs/               # Documentation
│   ├── PLAN.md         # Development roadmap
│   ├── DECISIONS.md    # Technical decisions log
│   └── HANDOFF.md      # Session handoff notes
├── data/               # Data storage (gitignored)
├── scripts/            # Utility scripts
└── docker/             # Docker configurations
```

## Commands

### Frontend
```bash
cd frontend
npm install           # Install dependencies
npm run dev           # Start development server
npm run build         # Production build
npm run lint          # Run ESLint
npm run preview       # Preview production build
```

### Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn src.main:app --reload  # Development server
pytest tests/                   # Run tests
```

### Database
```bash
# Start PostgreSQL with PostGIS (Docker)
docker run --name atlas-postgis \
  -e POSTGRES_PASSWORD=atlas \
  -p 5432:5432 \
  -v atlas_pgdata:/var/lib/postgresql/data \
  postgis/postgis

# Or connect to existing database
psql -h localhost -U postgres -d atlas
```

## Coding Conventions

### Frontend (TypeScript)
- Use functional components with hooks
- Prefer composition over inheritance
- Use absolute imports (`@/components/...`)
- Follow React Query patterns for data fetching
- Component files: `ComponentName.tsx`, `ComponentName.module.css`
- Types in `src/types/index.ts`

### Backend (Python)
- Follow PEP 8 with Black formatting
- Use type hints throughout
- Pydantic models for all data schemas
- Service layer pattern for business logic
- Async/await for I/O operations
- Environment variables for configuration

### Git
- Feature branches: `feature/description`
- Bug fixes: `fix/description`
- Commits: conventional messages
- PRs required for main branch changes

## Environment Variables

### Frontend (`.env`)
```
VITE_API_URL=http://localhost:8000/api
VITE_MAP_STYLE_URL=...
```

### Backend (`.env`)
```
DATABASE_URL=postgresql://user:pass@localhost:5432/atlas
REDIS_URL=redis://localhost:6379
OPENWEATHER_API_KEY=...
OPENAI_API_KEY=...
```

## Data Sources

| Source | Purpose | Update Frequency |
|--------|---------|------------------|
| OpenStreetMap | Buildings, roads, facilities | Continuous |
| Overpass API | Geospatial queries | On-demand |
| Open-Meteo | Weather, rainfall | Hourly |
| OpenAQ | Air quality | Hourly |
| OSRM | Routing | Static |

## References

- [Project Specification](docs/PROJECT_ATLAS.md)
- [Development Roadmap](docs/PLAN.md)
- [Technical Decisions](docs/DECISIONS.md)
- [Session Handoff](docs/HANDOFF.md)