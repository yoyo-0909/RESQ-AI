# RESQ AI — The Intelligence Behind Every Rescue

**Competition:** PromptWars × TechSpark  
**Problem Statement:** Agentic AI-Powered Disaster Assessment and Emergency Response System

RESQ AI transforms multi-source satellite imagery, UAV drone feeds, NavIC/Multi-GNSS positioning, geospatial road/bridge graphs, and live field reports into prioritized, explainable, human-authorized emergency rescue operations.

## Core Capabilities

- **9-Agent Rescue Intelligence Brain (`src/lib/agents.ts`)**: Specialized collaborating agents (Vision, Damage Assessment, Geospatial, Population Impact, Risk Assessment, Route Intelligence, Resource Allocation, Verification, Commander) executing deterministic geospatial, graph, and optimization engines alongside optional server-side Gemini (`gemini-4-hydrogen`) synthesis.
- **NavIC (IRNSS) & Multi-GNSS Georeferencing (`src/lib/gnss.ts`, `src/lib/georeferencing.ts`)**: Pinhole camera + UAV Euler attitude + WGS84 projection with independent Ground Control Point (GCP) Haversine error evaluation against the official `<= 10.0m` positional accuracy target. Strictly separates `SIMULATED GNSS / NAVIC TELEMETRY` from live NMEA-0183 (`$GIGGA`/`$GNGGA`/`$GPGGA`) receiver ingestion.
- **Dynamic Rescue Opportunity Score (`src/lib/ros.ts`)**: Configurable formula `ROS = 0.30H + 0.20U + 0.15D + 0.15T + 0.10I + 0.10C` with explainable factor drivers.
- **Isolated What-If Disaster Simulator (`src/lib/simulator.ts`)**: Perturb water level, bridge closure, hospital power outage, boat availability, stranded groups, road clearance, or shelter capacity and compare Baseline vs Simulated plans side by side without mutating genuine incident records.
- **Evidence-to-Action Mission Control & Resource Scarcity Optimizer (`src/lib/optimizer.ts`)**: Non-duplicate resource assignments requiring explicit human Commander authorization prior to dispatch.
- **Next Best Drone Mission (`src/lib/droneMission.ts`)**: Value-of-Information (VoI) advisory ranking targeting low-confidence zones and conflicting field reports.
- **Bilingual Field Operations (English & Tamil / தமிழ்)**: Live ground-truth updates with offline queueing and sync.
- **Exports**: Downloadable RFC 7946 GeoJSON, RFC 4180 CSV, Mission Report, Georeferencing Accuracy Report, and annotated UAV PNG frames.

## Quick Start

```bash
npm install
npm run test        # Runs automated unit & security test suite (node:test)
npm run dev         # Starts Express API + Vite frontend on http://localhost:3000
npm run build       # Production frontend bundle
```

## Demonstration Story: Mission Save the Village

1. Open **Command Centre** to inspect the interactive WGS84 flood map, Kaveri Central Bridge constraints, and click **W4-EAST (Ward 4 East Terrace Cluster)** for full location intelligence.
2. Open **Satellite Intelligence** to scrub the Before / During / After Dynamic Disaster Time Machine slider.
3. Open **Drone Operations** to view live canvas-annotated UAV detections and export an annotated frame.
4. Open **NavIC Tracking** to inspect measured GCP positional error (`<= 10m`) and test live NMEA ingestion (`$GIGGA` vs `$GPGGA`).
5. Open **What-If Simulator** to block Kaveri Central Bridge and raise water levels `+1.0m` to inspect side-by-side route and priority recalculations.
6. Open **Field Operations** (toggle `தமிழ்` / `EN`) and submit a **People rescued** report to watch live ROS and mission timelines update.
7. Open **Mission Control** to authorize a rescue mission with human sign-off, then download **GeoJSON** and **CSV** from **Analytics & Reports**.
"# RESQ-AI" 
