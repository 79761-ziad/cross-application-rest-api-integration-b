# Cross-Application REST API Integration — Application B (Marketplace)

Node.js / Express marketplace that shows **its own products** together with **external supplier products** fetched live from the partner's application (Application A) through its REST API.

---

## Student IDs

| | Student ID |
|---|---|
| **Me (owner of this repository)** | `TODO_MY_STUDENT_ID` |
| **Partner** | `79726` |

## Links

| | URL |
|---|---|
| **My deployed application (Application B)** | `TODO_MY_DEPLOYED_URL` |
| **Partner's deployed application (Application A)** — frontend | https://gentle-grass-006927410.8.azurestaticapps.net |
| **Partner's deployed application (Application A)** — REST API | https://marketplace-a-api.salmontree-30f1f226.polandcentral.azurecontainerapps.io |
| **Partner's GitHub repository** | https://github.com/79726-rida/cross-application-rest-api-integration |

---

## Description of the application

Application B is one half of a two-application marketplace. It is fully independent from Application A: it has its own code, its own database and its own deployment.

- **CRUD** on its own products (create, read, update, delete) through the web interface and the REST API.
- **Own database**: **Firebase Cloud Firestore** in its own Firebase project (`DB_DRIVER=firestore`). A local SQLite file (`DB_DRIVER=sqlite`) is available as a zero-setup fallback for quick local runs and tests.
- **Exposes its data** through `GET /api/products`, which is the endpoint Application A's backend calls.
- **Consumes the partner's data** from its **backend** (`GET /api/partner-products` → calls Application A's `GET /api/products`). The browser never talks to the partner directly.
- **Shows both sources clearly** in two sections:
  - **Our products** — green section, `Local` badge, source `Application B`
  - **External supplier products** — blue section, `External` badge, source `Application A`, read-only
- **Resilient**: if Application A is down, slow (5 s timeout) or returns bad data, the API still answers `HTTP 200` with `"available": false` and the UI shows a warning, while local products keep working.
- **No loops**: `GET /api/products` only reads our own database and never calls the partner, so the two applications can never call each other recursively.
- **No database sharing**: Application B never touches Application A's database (and vice versa). All communication is JSON over HTTP.

**Tech stack:** Node.js 22+, Express 4, Firebase Cloud Firestore (`firebase-admin`), SQLite (`node:sqlite`, local fallback), plain HTML + CSS + JavaScript frontend served by the same Express server.

---

## Architecture diagram

```mermaid
flowchart LR
    subgraph B["Application B (this repo) — Node.js"]
        UIB["Web UI<br/>(HTML/CSS/JS)"] -->|JSON / HTTP| APIB["Express REST API"]
        APIB -->|Firebase Admin SDK| DBB[("Firebase Cloud Firestore<br/>B's own database")]
    end

    subgraph A["Application A (partner) — ASP.NET Core"]
        UIA["React frontend"] -->|JSON / HTTP| APIA["ASP.NET Core REST API"]
        APIA -->|PostgREST| DBA[("Supabase Postgres<br/>A's own database")]
    end

    APIB -->|"GET /api/products<br/>(external supplier products)"| APIA
    APIA -->|"GET /api/products<br/>(external supplier products)"| APIB
```

Plain-text version:

```
 ┌──────────── Application B (this repo) ───────────┐        ┌──────────── Application A (partner) ─────────────┐
 │                                                   │        │                                                  │
 │  Browser UI ──► Express API ──► Firestore         │        │  React UI ──► ASP.NET Core API ──► Supabase PG   │
 │                     │                             │        │                     │                            │
 └─────────────────────┼─────────────────────────────┘        └─────────────────────┼────────────────────────────┘
                       │   GET /api/products (JSON over HTTPS)                      │
                       └───────────────────────────────►────────────────────────────┤
                       ◄────────────────────────────────────────────────────────────┘
                           GET /api/products (JSON over HTTPS)
       No direct database access between the applications — REST only.
```

---

## Shared API contract (agreed with Application A)

Both applications return products in exactly this JSON format:

```json
{
  "id": 1,
  "name": "Berber Carpet",
  "description": "Hand-woven wool carpet from the Atlas Mountains",
  "price": 450.00,
  "currency": "PLN",
  "source": "Application B"
}
```

| Field | Type | Notes |
|---|---|---|
| `id` | integer | assigned by the server |
| `name` | string | required, max 200 chars |
| `description` | string \| null | optional, max 2000 chars |
| `price` | number | required, ≥ 0 |
| `currency` | string | required, max 10 chars (stored upper-case) |
| `source` | string | always set by the server to the owning application's name |

Each application calls the other's `GET {partner-base-url}/api/products`, which returns a JSON **array** of these objects.

---

## REST API documentation

Base URL locally: `http://localhost:3000` · deployed: `TODO_MY_DEPLOYED_URL`

| Method | Path | Description | Success |
|---|---|---|---|
| GET | `/api/products` | All our own products. **This is the endpoint Application A calls.** | 200 |
| GET | `/api/products/{id}` | One of our products | 200 / 404 |
| POST | `/api/products` | Create a product | 201 / 400 |
| PUT | `/api/products/{id}` | Update a product | 200 / 400 / 404 |
| DELETE | `/api/products/{id}` | Delete a product | 204 / 404 |
| GET | `/api/partner-products` | Our backend calls Application A's `/api/products` (with fallback) | 200 |
| GET | `/api/catalog` | Local + external products in one response | 200 |
| GET | `/api/health` | Status, database driver, whether the partner URL is configured | 200 |

### List our products

```bash
curl http://localhost:3000/api/products
```
```json
[
  { "id": 1, "name": "Berber Carpet", "description": "Hand-woven wool carpet from the Atlas Mountains", "price": 450, "currency": "PLN", "source": "Application B" },
  { "id": 2, "name": "Argan Oil", "description": "Cold-pressed organic argan oil, 250 ml", "price": 89.9, "currency": "PLN", "source": "Application B" },
  { "id": 3, "name": "Ceramic Tagine Pot", "description": "Hand-painted clay tagine for slow cooking", "price": 135.5, "currency": "PLN", "source": "Application B" }
]
```

### Get one product

```bash
curl http://localhost:3000/api/products/1
```
```json
{ "id": 1, "name": "Berber Carpet", "description": "Hand-woven wool carpet from the Atlas Mountains", "price": 450, "currency": "PLN", "source": "Application B" }
```

### Create a product

```bash
curl -X POST http://localhost:3000/api/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Mint Tea","description":"Gunpowder green tea","price":24.50,"currency":"PLN"}'
```
`201 Created`, header `Location: /api/products/4`
```json
{ "id": 4, "name": "Mint Tea", "description": "Gunpowder green tea", "price": 24.5, "currency": "PLN", "source": "Application B" }
```

`id` and `source` sent by a client are ignored — the server always sets them.

### Update a product

```bash
curl -X PUT http://localhost:3000/api/products/4 \
  -H "Content-Type: application/json" \
  -d '{"name":"Mint Tea (500 g)","description":"Gunpowder green tea","price":39.99,"currency":"PLN"}'
```
```json
{ "id": 4, "name": "Mint Tea (500 g)", "description": "Gunpowder green tea", "price": 39.99, "currency": "PLN", "source": "Application B" }
```

### Delete a product

```bash
curl -X DELETE http://localhost:3000/api/products/4
# -> 204 No Content
```

### Validation error

```bash
curl -X POST http://localhost:3000/api/products \
  -H "Content-Type: application/json" -d '{"name":"","price":-5}'
```
`400 Bad Request`
```json
{
  "error": "Validation failed",
  "details": {
    "name": "Name is required.",
    "price": "Price cannot be negative.",
    "currency": "Currency is required."
  }
}
```

### External supplier products (partner online)

```bash
curl http://localhost:3000/api/partner-products
```
```json
{
  "available": true,
  "error": null,
  "products": [
    { "id": 1, "name": "Moroccan Leather Bag", "description": "Handmade leather bag", "price": 120, "currency": "PLN", "source": "Application A" }
  ]
}
```

### External supplier products (partner unavailable)

Still `HTTP 200` — the application does not crash:
```json
{
  "available": false,
  "error": "fetch failed (ECONNREFUSED)",
  "products": []
}
```

### Combined catalog

```bash
curl http://localhost:3000/api/catalog
```
```json
{
  "local": [
    { "id": 1, "name": "Berber Carpet", "description": "Hand-woven wool carpet from the Atlas Mountains", "price": 450, "currency": "PLN", "source": "Application B" }
  ],
  "external": {
    "available": true,
    "error": null,
    "products": [
      { "id": 1, "name": "Moroccan Leather Bag", "description": "Handmade leather bag", "price": 120, "currency": "PLN", "source": "Application A" }
    ]
  }
}
```

### Health

```bash
curl http://localhost:3000/api/health
```
```json
{ "status": "ok", "app": "Application B", "database": "firestore", "partnerConfigured": true }
```

---

## Running locally

### Prerequisites

- **Node.js 22.13 or newer** (`node -v`)
- A **Firebase project** with Cloud Firestore and a service-account key — see [Firebase setup](#firebase-setup) below.
  (To just try the app without Firebase, set `DB_DRIVER=sqlite` instead.)

### Firebase setup

1. Go to https://console.firebase.google.com → **Create a project** (e.g. `marketplace-b`). Google Analytics is not needed.
2. Left menu → **Build → Firestore Database** → **Create database** → location `eur3 (europe-west)` → **Start in production mode**.
   Production mode blocks all direct client access; only this backend (through the Admin SDK) can read and write — which is exactly the rule of this assignment.
3. ⚙️ **Project settings → Service accounts → Generate new private key** → a `.json` file downloads.
4. Move it into the project root and rename it `firebase-service-account.json`. It is already in `.gitignore` — **never commit it**.
5. In `.env`: `DB_DRIVER=firestore` and `FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json`.

Data layout in Firestore:

```
products/{id}       { id, name, description, price, currency, source, createdAt }
counters/products   { next }   ← gives products numeric ids 1, 2, 3… as required by the shared contract
```

### 1. Install

```bash
git clone TODO_MY_REPO_URL
cd marketplace-b
npm install
```

### 2. Configure

```bash
cp .env.example .env
```

Then edit `.env`:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `APP_NAME` | `Application B` | Name stamped in `source` of our products |
| `DB_DRIVER` | `sqlite` | `firestore` (Firebase) or `sqlite` (local file) |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | *(empty)* | Local: path to the Firebase service-account JSON key |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | *(empty)* | Deployment: the same key, base64-encoded |
| `FIRESTORE_COLLECTION` | `products` | Firestore collection name |
| `SQLITE_PATH` | `./data/marketplace-b.db` | SQLite file (only when `DB_DRIVER=sqlite`) |
| `PARTNER_API_BASE_URL` | *(empty)* | Base URL of Application A, **without** `/api/products` |
| `PARTNER_TIMEOUT_MS` | `5000` | Max wait for the partner |
| `CORS_ORIGINS` | `*` | Browser origins allowed to call this API (comma-separated) |
| `SEED_DATA` | `true` | Insert 3 example products when the database is empty |

With `DB_DRIVER=firestore`, the `products` collection is created automatically when the first product is written (the 3 example products are added on the first start). With SQLite, the table is created automatically.

### 3. Run

```bash
npm start          # or: npm run dev   (auto-restart on changes)
```

Open http://localhost:3000.

### 4. Test the integration locally

**Against the partner's real deployed API:**
```bash
PARTNER_API_BASE_URL=https://marketplace-a-api.salmontree-30f1f226.polandcentral.azurecontainerapps.io npm start
```

**Without internet / without the partner** — a small mock of Application A (same JSON format) is included:
```bash
node scripts/mock-partner-a.js                                  # terminal 1 -> http://localhost:5106
PARTNER_API_BASE_URL=http://localhost:5106 npm start            # terminal 2
```
Stop the mock with Ctrl+C and click **Refresh**: the external section shows a warning and local CRUD keeps working.

### 5. Automated tests

```bash
npm test
```

14 tests — the same 7 checks run on both database drivers (SQLite, and Firestore through an in-memory Firestore stand-in, so no Firebase project or internet is needed): contract shape, full CRUD, validation, partner online, combined catalog, partner down (HTTP 200 + local data still works), partner not configured.

---

## Connecting the two applications (deployment checklist)

1. Deploy this app and set its environment variables:
   - `DB_DRIVER` = `firestore`
   - `FIREBASE_SERVICE_ACCOUNT_BASE64` = your key file as one base64 line, made with
     `base64 -i firebase-service-account.json | tr -d '\n'` (macOS) or `base64 -w0 firebase-service-account.json` (Linux)
   - `PARTNER_API_BASE_URL` = `https://marketplace-a-api.salmontree-30f1f226.polandcentral.azurecontainerapps.io`
2. Send your deployed URL to your partner. They set it in **their** config as `PartnerApi__BaseUrl` (e.g. `https://your-app.onrender.com`). Their backend will call `https://your-app.onrender.com/api/products`.
3. Check both directions:
   - `https://YOUR-URL/api/partner-products` → `"available": true` with `"source": "Application A"`
   - Partner's `.../api/partner-products` → `"available": true` with `"source": "Application B"`
4. Fill in the `TODO_…` placeholders at the top of this README and replace the screenshots below with ones from the deployed apps.

---

## Screenshots

**Local and external data side by side** — *Our products* (green, `Local`, source `Application B`) and *External supplier products* (blue, `External`, source `Application A`):

![Local and external products](docs/screenshots/app-local-and-external.png)

**Partner API unavailable** — a warning in the external section, local products and CRUD still work:

![Partner unavailable](docs/screenshots/partner-unavailable.png)

> These were taken locally against a mock of Application A that returns the same JSON. Replace them with screenshots of the deployed applications before submitting.

---

## Project structure

```
marketplace-b/
├── src/
│   ├── server.js                 # entry point
│   ├── app.js                    # Express app: routes, CORS, static UI, errors
│   ├── config.js                 # environment variables
│   ├── validation.js             # input validation for POST/PUT
│   ├── db/index.js               # repository: picks Firestore or SQLite
│   ├── db/firestore.js           # Firestore driver (Firebase Admin SDK)
│   ├── routes/products.js        # local CRUD  (/api/products)
│   └── services/partnerClient.js # calls Application A, with timeout + fallback
├── public/                       # web interface (index.html, styles.css, app.js)
├── scripts/mock-partner-a.js     # local stand-in for Application A
├── test/api.test.js              # automated tests (node:test)
├── test/fakeFirestore.js         # in-memory Firestore stand-in for tests
├── docs/screenshots/
├── .env.example
├── Dockerfile
└── package.json
```
