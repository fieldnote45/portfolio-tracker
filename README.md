# Fieldnote

Live site: https://fieldnote45.github.io/portfolio-tracker/

Fieldnote keeps your portfolio tracker and your company research workspace together. The holdings view tracks quantities, average cost, current quotes, profit/loss, and a rolling 90-day total-value history. The Research workspace lets you study companies without owning them, save thesis notes and company metrics, create dated snapshots, and record later reviews.

## Enable private research sync

The research workspace stores data with the same per-user access rules as the existing portfolio row. Run [supabase-research-migration.sql](./supabase-research-migration.sql) once in the Supabase SQL Editor to add the research data field. Until then, sign-in and holdings continue working, while research is saved in the current browser and the app will show that cloud sync is not enabled.

## Data notes

Company metrics in research are user-entered; include a reporting period and source URL when available. Ticker search and market quotes use Yahoo Finance through a public CORS proxy. Quotes can be delayed or unavailable. Fieldnote is a personal research journal, not a broker or trading service.

Your account data is not stored in this GitHub repository. Use Backup to export your data as JSON.
