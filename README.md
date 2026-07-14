# Rent & Flatmate Finder

A platform where **owners** list rooms and **tenants** create "looking for room" profiles.
An AI compatibility engine (Claude, with a rule-based fallback) scores and ranks matches,
real-time chat unlocks once interest is mutually accepted, and email notifications fire on
key events (high-compatibility interest, accept/decline).

```
rent-flatmate-finder/
├── backend/    # Express API + Prisma + Socket.io + LLM/email services
├── frontend/   # React (Vite) SPA
├── README.md
└── SYSTEM_DESIGN.md
```

---

## 1. Quick Start (local)

### Prerequisites
- Node.js 18+
- npm

### Backend

```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate dev --name init   # creates dev.db (SQLite) and applies schema
npm run seed                          # creates admin/owner/tenant demo users + 3 listings
npm run dev                           # starts API on http://localhost:4000
```

> Note: `npx prisma migrate dev` needs internet access to download Prisma's query-engine
> binary the first time (from `binaries.prisma.sh`). This works on any normal machine, CI
> runner, or hosting provider — it only fails in network-restricted sandboxes.

Demo accounts created by the seed script:

| Role   | Email                  | Password    |
|--------|-------------------------|-------------|
| Admin  | admin@rentfinder.com    | Admin@123   |
| Owner  | owner@example.com       | Owner@123   |
| Tenant | tenant@example.com      | Tenant@123  |

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev     # starts on http://localhost:5173
```

Open `http://localhost:5173`, log in with one of the demo accounts above, or register a
new tenant/owner.

### Email notifications (zero-config)
By default `USE_ETHEREAL=true` in `backend/.env`, which auto-creates a disposable
[Ethereal](https://ethereal.email) test inbox at startup. Every sent email logs a
**preview URL** to the backend console — open it to see the rendered email. To use real
Gmail delivery instead, set `SMTP_USER` / `SMTP_PASS` (a Gmail **App Password**, not your
real password) and `USE_ETHEREAL=false`.

### LLM compatibility scoring
Set `ANTHROPIC_API_KEY` in `backend/.env` to enable live LLM scoring. If the key is unset,
or any API call fails/times out/returns malformed JSON, the system **automatically and
silently falls back** to a deterministic rule-based scorer — see `SYSTEM_DESIGN.md` and
`backend/src/services/llmService.js`.

---

## 2. Deploying (Render / Railway / similar)

**Backend (Web Service):**
1. Root directory: `backend`
2. Build command: `npm install && npx prisma generate && npx prisma migrate deploy`
3. Start command: `npm start`
4. Set env vars from `.env.example` — for production use a managed Postgres add-on
   (Render/Railway both offer one) and set `DATABASE_URL` to its connection string; change
   `provider = "sqlite"` to `provider = "postgresql"` in `backend/prisma/schema.prisma`
   before deploying.
5. Set `FRONTEND_URL` to your deployed frontend's URL (for CORS).

**Frontend (Static Site):**
1. Root directory: `frontend`
2. Build command: `npm install && npm run build`
3. Publish directory: `dist`
4. Set `VITE_API_URL` to your deployed backend's URL.

> A hosted demo URL should be added here once deployed: `https://<your-app>.onrender.com`

---

## 3. Database Schema

See `backend/prisma/schema.prisma` for the full source of truth. Summary:

| Model            | Purpose                                                                 |
|-------------------|--------------------------------------------------------------------------|
| `User`            | email/password auth, `role` = TENANT / OWNER / ADMIN                    |
| `TenantProfile`   | 1:1 with a TENANT user — preferredLocation, budgetMin/Max, moveInDate    |
| `Listing`         | owned by an OWNER — location, rent, availableFrom, roomType, furnishing, photos (JSON), status (ACTIVE/FILLED) |
| `Match`           | **cached** AI/rule-based compatibility score for a (tenantProfile, listing) pair — unique constraint prevents recomputation |
| `Interest`        | a tenant's request to an owner's listing — status PENDING/ACCEPTED/DECLINED, snapshots `compatScore` |
| `Message`         | chat message, scoped to an `Interest` (i.e. an accepted conversation), persisted on send |

Entity relationships:
```
User (OWNER) 1───* Listing
User (TENANT) 1───1 TenantProfile
TenantProfile 1───* Match *───1 Listing
User (TENANT) 1───* Interest *───1 Listing
Interest 1───* Message  (senderId → User)
```

---

## 4. API Documentation

Base URL: `http://localhost:4000/api`. All routes except `/auth/register` and
`/auth/login` require header `Authorization: Bearer <JWT>`.

### Auth
| Method | Path | Role | Body | Notes |
|---|---|---|---|---|
| POST | `/auth/register` | public | `{ email, password, name, role: TENANT\|OWNER }` | returns `{ token, user }` |
| POST | `/auth/login` | public | `{ email, password }` | returns `{ token, user }` |
| GET  | `/auth/me` | any | — | current user + tenant profile if any |

### Tenant profile
| Method | Path | Role | Body |
|---|---|---|---|
| PUT | `/tenant-profile/me` | TENANT | `{ preferredLocation, budgetMin, budgetMax, moveInDate, notes? }` |
| GET | `/tenant-profile/me` | TENANT | — |

### Listings
| Method | Path | Role | Notes |
|---|---|---|---|
| POST | `/listings` | OWNER | create listing: `{ title, location, rent, availableFrom, roomType, furnishing, description?, photos? }` |
| GET | `/listings/mine` | OWNER | owner's own listings + interest counts |
| PUT | `/listings/:id` | OWNER | update; invalidates cached `Match` rows for that listing |
| PATCH | `/listings/:id/fill` | OWNER | marks listing FILLED (hidden from tenant search) |
| GET | `/listings?location=&minRent=&maxRent=` | TENANT | **ranked by compatibility score**, descending |
| GET | `/listings/:id` | any | single listing; includes compatibility if requester is a tenant |

### Interests
| Method | Path | Role | Notes |
|---|---|---|---|
| POST | `/interests` `{ listingId }` | TENANT | expresses interest; computes/reuses cached score; emails owner if score ≥ `HIGH_MATCH_THRESHOLD` (default 80) |
| GET | `/interests/mine` | TENANT | tenant's sent interests |
| GET | `/interests/received` | OWNER | interests received on owner's listings, sorted by score desc |
| PATCH | `/interests/:id` `{ status: ACCEPTED\|DECLINED }` | OWNER | emails tenant of the outcome |

### Chat (REST for history, WebSocket for live messages)
| Method | Path | Notes |
|---|---|---|
| GET | `/chat/conversations` | list accepted conversations for the current user |
| GET | `/chat/:interestId/messages` | full message history (participant-only) |

**WebSocket** (`socket.io`, connect with `auth: { token }`):
- emit `join_conversation` `{ interestId }` → joins room `interest:<id>` (validates participant + ACCEPTED status)
- emit `send_message` `{ interestId, content }` → persists to DB, broadcasts `new_message` to the room
- listen `new_message` `{ message }`
- listen `error` `{ error }`

### Admin
| Method | Path | Notes |
|---|---|---|
| GET | `/admin/users` | list all users |
| PATCH | `/admin/users/:id/status` `{ isActive }` | suspend/reactivate a user |
| GET | `/admin/listings` | all listings (any status) |
| DELETE | `/admin/listings/:id` | remove a listing |
| GET | `/admin/activity` | platform counts: users, listings, interests, messages, matches, etc. |

---

## 5. LLM Prompt & Example I/O

Prompt template (`backend/src/services/llmService.js::buildPrompt`), matching the spec:

```
Given this room listing:
{ "title": "...", "location": "...", "rent": ..., "availableFrom": "...", "roomType": "...", "furnishing": "...", "description": "..." }

and this tenant profile:
{ "preferredLocation": "...", "budgetMin": ..., "budgetMax": ..., "moveInDate": "...", "notes": "..." }

Compute a compatibility score from 0 to 100 based on budget and location match (also
consider move-in date alignment and any notes/preferences if relevant). Respond with ONLY
valid JSON in this exact shape, no markdown, no commentary:
{ "score": number, "explanation": string }
```

**Example input:**
```json
// Listing
{ "title": "Sunny private room near Koramangala metro", "location": "Koramangala, Bangalore",
  "rent": 15000, "availableFrom": "2026-08-05", "roomType": "PRIVATE_ROOM",
  "furnishing": "FURNISHED", "description": "2BHK shared flat, 5 min walk to metro." }

// Tenant profile
{ "preferredLocation": "Koramangala, Bangalore", "budgetMin": 12000, "budgetMax": 18000,
  "moveInDate": "2026-08-01", "notes": "Working professional, non-smoker, quiet locality." }
```

**Example LLM output (stored verbatim in `Match.score` / `Match.explanation`):**
```json
{ "score": 92,
  "explanation": "Excellent match: rent (₹15,000) comfortably fits the ₹12,000–18,000 budget, the location is an exact match, and the move-in date aligns within days." }
```

**Example rule-based fallback output** (used automatically if the LLM call fails, e.g. no
API key configured or a timeout/network error) for the same pair, from
`ruleBasedScore()`:
```json
{ "score": 100,
  "explanation": "Rule-based estimate: rent falls within the tenant's budget range; location is an exact match.",
  "source": "RULE_BASED" }
```

---

## 6. Design Decisions Worth Knowing

- **SQLite by default** for zero-config local setup; swap to Postgres for production by
  changing one line in `schema.prisma` and `DATABASE_URL` — no application code changes
  needed since Prisma abstracts the SQL dialect.
- **Score caching**: a unique constraint on `(tenantProfileId, listingId)` in `Match`
  guarantees the LLM (or fallback) is invoked once per pair; listing edits invalidate
  the cache so stale scores are never shown.
- **Graceful LLM degradation**: `computeCompatibility()` never throws — any failure path
  resolves to the rule-based scorer, so the user-facing feature never breaks.
- **Chat only unlocks after acceptance**: both the REST history endpoint and the socket
  handlers independently re-validate `interest.status === 'ACCEPTED'` and participant
  membership before allowing reads/writes.

See `SYSTEM_DESIGN.md` for the full write-up.
