# Design & UX Review Screenshots

This folder holds automated, deterministic screenshots of the Resume Builder UI for design and UX review (e.g., sharing with an external reviewer before building the template system).

- **Generated images (`*.png`, `*.webp`)** are gitignored and overwritten on every run.
- **`manifest.json`** is regenerated on each run and maps every screenshot to its description, viewport, source component path, and capture timestamp.

## Commands

Refresh all screenshots:
```bash
npm run review:shots
```

Refresh only specific targets (comma-separated):
```bash
npm run review:shots -- --only=editor-experience,dashboard
```
