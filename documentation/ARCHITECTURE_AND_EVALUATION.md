# RESQ AI — Architecture & Six-Criteria Competition Evaluation Mapping

## System Architecture

```
[ React 19 + TypeScript + Tailwind v4 + Leaflet GIS + Recharts ]
                             │  REST API (/api/*) + In-Memory Bearer RBAC
                             ▼
[ Express Full-Stack Server (server.ts) + Multer Magic-Byte Guard ]
   ├── Deterministic Core Engines (src/lib/)
   │     ├── georeferencing.ts   (Pinhole + Euler Attitude + WGS84 + GCP <=10m Eval)
   │     ├── gnss.ts             (NavIC/IRNSS $GIGGA & Multi-GNSS NMEA Parser + Sim)
   │     ├── ros.ts              (Dynamic Rescue Opportunity Score 0.30H+0.20U+...)
   │     ├── routing.ts          (Multi-Modal Dijkstra Graph & Detour Generator)
   │     ├── optimizer.ts        (Resource Scarcity Optimizer, Zero Duplicates)
   │     ├── droneMission.ts     (Next Best Drone Mission VoI Recommender)
   │     ├── agents.ts           (9-Agent Structured Pipeline + Evidence Chains)
   │     ├── simulator.ts        (Deep-Cloned Isolated What-If Sandbox)
   │     └── exports.ts          (RFC 7946 GeoJSON & RFC 4180 CSV Exporters)
   ├── Server-Side AI Service (src/server/geminiService.ts)
   │     └── @google/genai (gemini-4-hydrogen) — Grounded Briefing & Image Vision
   └── Security & Quality Telemetry (src/server/security.ts, stateStore.ts)
         └── RBAC Roles, scrypt Passcode, Upload Confinement, Rate Limit, Real Metrics
```

## Official Evaluation Criteria Mapping

| Parameter | Concrete Implementation Evidence |
| :--- | :--- |
| **01. Code Quality** | Strict TypeScript schemas (`src/types/resq.ts`), pure logic decoupled under `src/lib/`, modular UI views under `src/modules/`, zero duplicated scoring/routing code. |
| **02. Security** | Server-only `GEMINI_API_KEY`; in-memory Bearer RBAC (`Commander` required for approval/dispatch); `scrypt` salted Commander passcode; binary magic-byte + MIME + extension + 25MB upload filter; `path.resolve` confinement in `/tmp/resq-uploads`; rate limiting; audit event trail. |
| **03. Efficiency** | Configurable UAV frame sampling rate (`1–6 FPS`), fast deterministic Dijkstra & ROS math (<10ms), explicit CPU fallback visibility, genuine `process.memoryUsage()` and API latency tracking. |
| **04. Testing** | 10 automated unit & security tests (`src/lib/resq-engine.test.ts`) executed via `npm test` (`tsx --test`) covering georeferencing <=10m evaluation, ROS, routing, scarcity optimization, NavIC vs GPS parsing, 9-agent pipeline, simulator isolation, exports, and upload/RBAC security. |
| **05. Accessibility** | Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<aside>`), keyboard Escape modal handling, ARIA labels, non-hue-only symbols (`▲ ◆ ■ ●`), dual Graphite/Ivory themes, English & Tamil (`தமிழ்`) operational support. |
| **06. Problem Alignment** | End-to-end flood rescue lifecycle covering multisource/multi-temporal imagery, annotated UAV frames, 6-class damage assessment, NavIC georeferencing with measured GCP error <=10m, 9 collaborating agents, What-If sandbox, Field Operations feedback, and GeoJSON/CSV exports. |
