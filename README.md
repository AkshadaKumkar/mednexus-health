# MedNexus Health

AI-powered unified patient health record and cross-hospital intelligence platform.
One QR health card per patient, one consented record across every hospital.

**Data store: MongoDB** (Mongoose). Atlas/local Mongo holds all records; encrypted document files and the auto-generated JWT/data keys stay on this machine under `server/data/`.

## Demo

[Watch the demo video — Marathi walkthrough, 2 min 41 s](demo/mednexus-demo.mp4)

[![MedNexus patient dashboard](demo/preview.png)](demo/mednexus-demo.mp4)

## Features

- **Digital Health ID + QR card**: Luhn-checked ID (`MNX-XXXX-XXXX-XXXC`) with the patient's photo. The card can be downloaded or printed and scanned at any hospital.
- **Unified cross-hospital record**: visits, prescriptions, labs, conditions, allergies, immunizations, procedures and documents. Every entry shows provenance (who added it, at which hospital, verified or self-reported).
- **Patient-controlled consent**: request → approve with a chosen duration → revoke at any time. A 6-digit in-person share code expires after 10 minutes.
- **Emergency break-glass**: 24-hour access that requires a written reason. It notifies the patient and admins in real time and is flagged in the ledger.
- **Public emergency card** (opt-in): blood group, allergies, conditions and emergency contact, available to first responders via the QR code.
- **AI clinical summary and chat copilot**: risk flags, trends and detection of repeated tests within the last 90 days. Runs on a local rule engine by default; an optional LLM can be added.
- **AI doctor recommendation**: maps symptoms or the patient's active conditions to the right specialty and ranks network doctors by verified rating and experience.
- **Verified doctor reviews**: patients can rate a doctor only after a completed appointment; ratings aggregate on every doctor card and the public hospital directory.
- **Prescription safety**: checks allergies, drug–drug interactions, renal (CKD) issues and pregnancy before a prescription is saved. Overriding an alert requires a reason.
- **Encrypted documents**: AES-256-GCM at rest, with a SHA-256 integrity check on every read.
- **Tamper-evident audit ledger**: hash-chained entries with one-click integrity verification.
- **HL7 FHIR R4 export** of the full patient record.
- **Real-time notifications** via Server-Sent Events.
- **Role portals**:
  - Patient
  - Doctor
  - Hospital admin: doctor verification, walk-in registration, appointment desk
  - Super admin: network analytics, hospital approval

## Tech stack

- **Server**: Node.js 20+, Express 5, Mongoose (MongoDB), Zod, JWT, bcrypt, Multer
- **Client**: React 19, Vite, Tailwind CSS v4, Recharts, html5-qrcode

## Run

1. Clone the repo (skip if you already have the folder):

   ```bash
   git clone https://github.com/sushant-0611/mednexus-health.git
   cd mednexus-health
   ```

2. Create `server/.env` from the example and paste your MongoDB connection string:

   ```bash
   cp server/.env.example server/.env
   ```

   Set one line (Atlas → Connect → Drivers):

   ```
   MONGODB_URI=mongodb+srv://user:password@cluster.mongodb.net/mednexus?retryWrites=true&w=majority
   ```

   If you use Atlas, add your IP under **Network Access** (or `0.0.0.0/0` for a quick test).
   For a local server, `MONGODB_URI=mongodb://127.0.0.1:27017/mednexus` works instead.

3. Install and run:

   ```bash
   npm run install:all     # first time only
   npm run dev             # API :5000 + web :5173
   ```

Open http://localhost:5173.

Demo data seeds automatically the first time the API connects to an empty database.
To wipe and reseed: `npm run seed`.

Production: `npm run build && npm start` (served on http://localhost:5000).

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Super admin | admin@mednexus.health | Admin@123 |
| Hospital admin | admin@lifeline.in | Hospital@123 |
| Doctor | dr.ananya@lifeline.in | Doctor@123 |
| Doctor (other hospital) | dr.rohan@sanjeevani.in | Doctor@123 |
| Patient | rahul@mednexus.health | Patient@123 |

The login page also has one-click demo buttons.

## Configuration

All settings live in `server/.env`:

- `MONGODB_URI` — required (Atlas string or local mongod).
- `PORT`, `APP_URL`, `JWT_SECRET`, `DATA_KEY`, `JWT_EXPIRY` — optional; secrets auto-generate into `server/data/secrets.json` if omitted.
- `LLM_API_KEY` — optional; any OpenAI-compatible endpoint works through `LLM_BASE_URL` and `LLM_MODEL`.

> MedNexus AI output is decision support only and is not a substitute for clinical judgement.
