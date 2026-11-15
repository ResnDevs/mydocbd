# Client presentation: walkthrough video and slide deck

Two deliverables for clients, doctors, and hospital and diagnostic-centre
owners, both built from the **demo database** (`cc_demo`) with invented data:

| File (gitignored, in `presentation/`) | What it is |
|---|---|
| `MyDocBD-Walkthrough.mp4` | 16½-minute screen recording of every portal and module, narrated in English, captions in English and Bangla, 1440×900 |
| `MyDocBD-Presentation.pptx` | 30-slide deck with screenshots from the same recording, speaker notes on every slide |

Neither is committed: the video alone is ~56 MB. The scripts here regenerate
both.

## Demo logins

Password for every account: **`demo1234`**. Clinic: *Popular Diagnostics*.
These accounts exist only on `cc_demo`, never in production.

| Role | Phone | Portal |
|---|---|---|
| Platform owner | 01701077793 | `/backend` |
| Hospital owner | 01710000001 | `/org` |
| Clinic administrator | 01710000003 | `/admin` |
| Doctor (Dr. Rezaul Ahmed) | 01711042309 | `/app` |
| Solo-chamber doctor | 01710000007 | `/app/solo` |
| Front desk (linked to the doctor's chamber) | 01816552091 | `/desk` |
| Receptionist / registration | 01720000001 | `/desk` |
| Cashier & billing | 01720000002 | `/desk/billing` |
| Staff nurse (ICU) | 01720000003 | `/desk/critical-care` |
| Pharmacist & stores | 01720000004 | `/desk/pharmacy` |
| Lab technologist | 01720000005 | `/lab` |
| Pathologist | 01720000006 | `/lab` |
| Radiology technician | 01720000007 | `/desk/imaging` |
| Accountant / CFO | 01720000008 | `/admin/ledger` |
| HR manager | 01720000009 | `/admin/hr` |
| Biomedical engineer | 01720000010 | `/desk/equipment` |
| Blood bank officer | 01720000011 | `/desk/blood-bank` |
| Procurement | 01720000012 | `/desk/procurement` |
| Quality & infection control | 01720000013 | `/admin/incidents` |
| OT nurse | 01720000014 | `/desk/theatre` |
| Patient | 01710000005 | `/patient` |

The receptionist at 01720000001 is not linked to a doctor's chamber, so her
reception queue has nothing to show; the front-desk scenes use 01816552091.

## Video chapters

```
00:00  Introduction: website, portals, blood service, sign-in
00:54  Platform owner
02:19  Hospital owner
03:24  Clinic administrator
04:53  Doctor
07:06  Solo chamber
07:21  Front desk
08:20  Billing, cash and credit
09:01  Pharmacy and inventory
09:36  Diagnostic laboratory
10:13  Radiology
10:29  Wards and critical care
11:10  Operation theatre
11:53  Blood bank
12:29  Purchasing
13:00  Accounts and finance
13:42  HR and payroll
14:24  Equipment and facilities
14:56  Quality and patient safety
15:11  Staff self-service
15:23  Patient app (desktop)
15:45  Patient app (phone)
16:00  Security and close
```

## Regenerating

Needs Docker's `backend-postgres-1`, `ffmpeg` (Homebrew), macOS `say`,
Playwright with a Chromium, and `pptxgenjs`.

1. Rebuild the demo database (it is dropped and recreated):
   ```bash
   docker exec backend-postgres-1 psql -U connectedcare -d postgres -c "DROP DATABASE IF EXISTS cc_demo WITH (FORCE)" -c "CREATE DATABASE cc_demo"
   cd backend/packages/db && DATABASE_URL=postgresql://connectedcare:connectedcare@localhost:5433/cc_demo npx prisma migrate deploy
   DATABASE_URL=postgresql://connectedcare:connectedcare@localhost:5433/cc_demo SEED_OWNER_PASSWORD=<12+ chars> npx tsx prisma/seed.ts
   cd ../.. && DATABASE_URL=postgresql://connectedcare:connectedcare@localhost:5433/cc_demo npx tsx scripts/demo-seed.ts
   ```
   The 2026-11-15 recording also added, through the API, two controlled drugs
   with an approved count, a received and an issued purchase order, and moved
   the four operations onto the recording day; see `CHANGE_HISTORY.md`.
2. Start `api-demo` and `web-demo` from `.claude/launch.json` (ports 3009, 5175).
3. In `presentation/work/`: `node ../../docs/presentation/mint.mjs`, then
   `node ../../docs/presentation/record.mjs` (all scenes, ~20 minutes) or
   `record.mjs 04-doctor 06-desk` for some. `LAB_ORDER` in `storyboard.mjs`
   is a lab order id from the seeded data and changes on every reseed.
4. Join the clips:
   ```bash
   ls clips/*.mp4 | sort | sed "s|^|file '$PWD/|; s|$|'|" > concat.txt
   ffmpeg -f concat -safe 0 -i concat.txt -c copy -movflags +faststart ../MyDocBD-Walkthrough.mp4
   ```
5. Deck: `node docs/presentation/build.js` (set `APPLY_THEME` to the pptx
   skill's `apply_theme.js` to write the theme colours). `render.py` draws a
   rough preview of each slide and flags text that overflows its box.

The storyboard is the single source of the narration, captions and the pages
shown: edit it after a new phase and re-record only the scenes that changed.
