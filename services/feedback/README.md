# PCB TraceMill feedback receiver

A Cloudflare Worker (free plan) that receives, only when the user agreed or pressed Send:

- **anonymous usage data**: app version, operating system, built-in machine id (or "custom"), control
  program, machine kind, work area rounded to 10 mm, design program, units, and a random install id.
- **private problem reports** and "everything works" answers from the app, with pictures (PNG/JPEG)
  and plain-text files only, checked again here by content.

IP addresses are used only for rate limiting and never stored; request logging is off. Usage rows are
deleted after 400 days, reports after 365 days. See docs/DECISIONS.md D-048.

## Deploy (once)

```sh
cd services/feedback
npx wrangler login --device --scopes account:read user:read workers:write workers_scripts:write workers_kv:write d1:write
npx wrangler d1 create pcbtracemill-usage        # put the id into wrangler.toml
npx wrangler kv namespace create REPORTS         # put the id into wrangler.toml
npx wrangler d1 execute pcbtracemill-usage --remote --file schema.sql
npx wrangler secret put ADMIN_TOKEN              # a long random string, kept privately
npx wrangler deploy
```

Then put the worker address into `src/shared/feedback.ts` (`FEEDBACK_URL`). Live at
https://pcbtracemill-feedback.pcbtracemill.workers.dev. Run wrangler with `WRANGLER_SEND_METRICS=false`.

## Read

All admin calls need `Authorization: Bearer <ADMIN_TOKEN>`.

- `GET /v1/admin/usage?days=30`: installs per machine, control program, kind, OS, version
- `GET /v1/admin/reports`: list; `GET /v1/admin/reports/<id>`: one report
- `GET /v1/admin/files/<id>/<name>`: an attachment (always as a download)
- `DELETE /v1/admin/reports/<id>`: delete a report and its files
