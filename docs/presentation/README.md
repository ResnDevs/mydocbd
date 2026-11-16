# Client presentation: walkthrough video and slide deck

Two deliverables for clients, doctors, and hospital and diagnostic-centre
owners, both built from the **demo database** (`cc_demo`) with invented data:

| File (gitignored, in `presentation/`) | What it is |
|---|---|
| `MyDocBD-Walkthrough.mp4` | Screen recording of every portal and module, narrated in English by a neural voice (Kokoro, `am_michael`), captions in English and Bangla, 1440×900 |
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

## Video chapters (18 min 45 s)

```
00:00  Introduction: website, portals, blood service, sign-in
01:02  Platform owner
02:35  Hospital owner
03:44  Clinic administrator
05:21  Doctor
08:01  Solo chamber
08:21  Front desk
09:32  Billing, cash and credit
10:19  Pharmacy and inventory
11:01  Diagnostic laboratory
11:46  Radiology
12:04  Wards and critical care
12:49  Operation theatre
13:36  Blood bank
14:15  Purchasing
14:53  Accounts and finance
15:36  HR and payroll
16:21  Equipment and facilities
16:55  Quality and patient safety
17:10  Staff self-service
17:25  Patient app (desktop)
17:49  Patient app (phone)
18:06  Security and close
```

## Regenerating

Needs Docker's `backend-postgres-1`, `ffmpeg` (Homebrew), Playwright with a
Chromium, `pptxgenjs`, and for the narration the Kokoro neural voice:

```bash
brew install espeak-ng
uv venv -p 3.12 kvenv && VIRTUAL_ENV=$PWD/kvenv uv pip install kokoro soundfile
export VIRTUAL_ENV=$PWD/kvenv TTS_PY=$PWD/kvenv/bin/python TTS_SCRIPT=$PWD/../../docs/presentation/tts.py \
  ESPEAK_DATA_PATH=/opt/homebrew/share/espeak-ng-data PHONEMIZER_ESPEAK_LIBRARY=/opt/homebrew/lib/libespeak-ng.dylib
```

The model (~330 MB) downloads from HuggingFace on first use. `VOICE` and
`SPEED` change the voice (default `am_michael`, 0.95); spoken text passes a
pronunciation list in `record.mjs` first ("MyDocBD" is said "My Doc B D").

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
5. Deck: `node docs/presentation/brand.js` once (logo, halo and the
   "Product of ResnDevs" chip into `brand/`, needs `sharp`), then
   `node docs/presentation/build.js` (set `APPLY_THEME` to the pptx
   skill's `apply_theme.js` to write the theme colours). `render.py` draws a
   rough preview of each slide and flags text that overflows its box.

The storyboard is the single source of the narration, captions and the pages
shown: edit it after a new phase and re-record only the scenes that changed.
