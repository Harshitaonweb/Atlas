# Technical Decisions Log

## Architecture & Stack Decisions

| Date | Decision | Rationale |
|------|----------|-----------|
| 2024-12-28 | React + Vite + TypeScript for frontend | Fast HMR, excellent TypeScript support, mature ecosystem |
| 2024-12-28 | FastAPI + Python for backend | Strong geospatial libraries (GeoPandas, Shapely), easy AI integration |
| 2024-12-28 | PostgreSQL + PostGIS for database | Industry-standard spatial database, robust GIS support |
| 2024-12-28 | Tailwind CSS for styling | Rapid UI development, consistent design system, small bundle size |
| 2024-12-28 | MapLibre GL JS + Three.js for 3D map | Open-source, WebGL-powered, excellent 3D building support |
| 2024-12-28 | Zustand + React Query for state management | Lightweight, minimal boilerplate, great caching |
| 2024-12-28 | Recharts for data visualization | React-native, customizable, good performance |

## Data Source Decisions

| Date | Decision | Rationale |
|------|----------|-----------|
| 2024-12-28 | OpenStreetMap via Overpass API | Free, comprehensive, regularly updated, covers Patna well |
| 2024-12-28 | Open-Meteo for weather data | Free, no API key required, global coverage including India |
| 2024-12-28 | OpenAQ for air quality data | Free, good coverage, reliable data source |
| 2024-12-28 | OSRM for routing | Open-source, self-hostable, excellent performance |

## Design Decisions

| Date | Decision | Rationale |
|------|----------|-----------|
| 2024-12-28 | Dark theme with cyan accent (#19C5F0) | Futuristic command centre aesthetic, matches specification |
| 2024-12-28 | Service layer pattern in backend | Clear separation of concerns, testable, maintainable |
| 2024-12-28 | Absolute imports in frontend | Cleaner imports, easier refactoring |
| 2024-12-28 | Docker for database | Reproducible PostGIS setup, easy reset |

## Implementation Decisions

| Date | Decision | Rationale |
|------|----------|-----------|
| 2024-12-28 | City configuration system | Reusable across multiple cities, not hardcoded Patna |
| 2024-12-28 | Layer-based visualization modes | Clear separation of concerns, maintainable |
| 2024-12-28 | Tool-calling AI architecture | Reliable, debuggable, extensible |
| 2024-12-28 | Viewport-based geospatial loading | Performance optimization for large datasets |

## Deferred Decisions

| Item | Status | Notes |
|------|--------|-------|
| Real-time traffic data | Deferred | Investigate available sources; may need commercial API |
| Satellite imagery | Deferred | Evaluate cost/benefit after MVP |
| User authentication | Deferred | Add in later phase if needed |
| Multi-user support | Deferred | Not required for initial demonstration |
| Production deployment | Deferred | Focus on core functionality first |