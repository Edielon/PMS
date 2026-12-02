# PMS — Project Monitoring System

**Plan. Monitor. Control.**

Web-based schedule, cost and procurement monitoring for small construction contractors. Master of Engineering research prototype — Hanny Creselle Gravino, University of Southeastern Philippines.

> This software contains fictionalized and anonymized demonstration data prepared for academic research. It must not be interpreted as an official record of the actual project.

## Run it

Requires Node.js 18 or later.

```bash
npm install
npm run dev
```

Open http://localhost:5173. Sign in with a demo role button, or email `pm@pms-demo.local` and password `demo`.

```bash
npm run build     # builds static files into dist/ (can be hosted anywhere)
```

## Using Claude Code

Open this folder in a terminal and run `claude`. `CLAUDE.md` gives Claude the architecture, status rules, demo scenarios and conventions, so you can ask for changes directly, for example:

- "Add an export to Excel button on the cost register."
- "Make the dashboard charts respect the Weekly/Monthly period selector."
- "Shrink the bundle by importing only the Lucide icons we use."

## What's in this folder

| Path | Contents |
|---|---|
| `src/` | The application source (React + JSX), split by module |
| `docs/SPEC.md` | The full original requirements (35 sections) |
| `docs/wireframe.png` | Original layout sketch |
| `docs/PMS_Research_Proposal_Gravino.pdf` | Research proposal describing the system |
| `standalone/pms-prototype.html` | The original single-file prototype; double-click to open (needs internet for libraries) |

Data is saved in the browser's localStorage. Use **Settings → Reset demo data** (Administrator) to restore the original demonstration data.
