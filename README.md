# Cross-Application REST API Integration — Application B (Marketplace)

Node.js / Express marketplace that shows **its own products** together with **external supplier products** fetched live from the partner's application (Application A) through its REST API.

Runs on an **AWS EC2** server (Node.js managed by **PM2**, behind **nginx**), stores data in **Firebase Cloud Firestore**, and is tested and deployed automatically by a **GitHub Actions CI/CD pipeline**.

![CI/CD](https://github.com/79761-ziad/cross-application-rest-api-integration-b/actions/workflows/ci-cd.yml/badge.svg)

---

## Student IDs

| | Student ID |
|---|---|
| **Me (owner of this repository)** | `79761` |
| **Partner** | `79726` |

## Links

| | URL |
|---|---|
| **My deployed application (Application B)** | https://marketplace-b-ziad.duckdns.org |
| **My GitHub repository** | https://github.com/79761-ziad/cross-application-rest-api-integration-b |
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

**Tech stack:** Node.js 24, Express 4, Firebase Cloud Firestore (`firebase-admin`), AWS EC2 (Amazon Linux 2023) + PM2 + nginx, GitHub Actions, SQLite (`node:sqlite`, local fallback), plain HTML + CSS + JavaScript frontend served by the same Express app.

---

## Architecture diagram

```mermaid
flowchart LR
    subgraph B["Application B (this repo) — AWS EC2"]
        UIB["Web UI<br/>(HTML/CSS/JS)"] -->|JSON / HTTP| NGX["nginx :80"]
        NGX --> APIB["Express REST API<br/>Node.js + PM2 :3000"]
        APIB -->|Firebase Admin SDK| DBB[("Firebase Cloud Firestore<br/>B's own database")]
    end

    subgraph A["Application A (partner) — ASP.NET Core"]
        UIA["React frontend"] -->|JSON / HTTP| APIA["ASP.NET Core REST API"]
        APIA -->|PostgREST| DBA[("Supabase Postgres<br/>A's own database")]
    end

    APIB -->|"GET /api/products<br/>(external supplier products)"| APIA
    APIA -->|"GET /api/products<br/>(external supplier products)"| APIB

    GH["GitHub Actions<br/>CI/CD"] -.->|"test → SSH deploy"| APIB
```

Plain-text version:

```
 ┌──────────── Application B (this repo) ───────────┐        ┌──────────── Application A (partner) ─────────────┐
 │                                                   │        │                                                  │
 │  Browser ──► nginx ──► Express+PM2 (EC2) ──► Firestore        │  React UI ──► ASP.NET Core API ──► Supabase PG   │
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

Base URL locally: `http://localhost:3000` · deployed: `https://marketplace-b-ziad.duckdns.org`

Try it live: [https://marketplace-b-ziad.duckdns.org/api/products](https://marketplace-b-ziad.duckdns.org/api/products) · [/api/partner-products](https://marketplace-b-ziad.duckdns.org/api/partner-products) · [/api/catalog](https://marketplace-b-ziad.duckdns.org/api/catalog) · [/api/health](https://marketplace-b-ziad.duckdns.org/api/health)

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
git clone https://github.com/79761-ziad/cross-application-rest-api-integration-b.git
cd cross-application-rest-api-integration-b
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
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | *(empty)* | Alternative to the key file: the whole key, base64-encoded |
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

14 tests, no Firebase project or internet needed — the same 7 checks on both database drivers (SQLite, and Firestore through an in-memory Firestore stand-in): contract shape, full CRUD, validation, partner online, combined catalog, partner down (HTTP 200 + local data still works), partner not configured.

---

## Deployment on AWS EC2 with CI/CD

### How it works

```
git push (main) ──► GitHub Actions
                     ├─ job "Test":   npm ci → npm test (14 tests)
                     └─ job "Deploy": (only if tests pass)
                          SSH into EC2 → scripts/deploy.sh:
                            git reset to origin/main → npm ci --omit=dev
                            → pm2 startOrReload (zero downtime) → health check
                          → smoke test http://SERVER/api/health from outside
                                    │
                                    ▼
      EC2 t3.micro, Amazon Linux 2023 (eu-central-1)
      nginx :443 (HTTPS, Let's Encrypt) ──► Node.js 24 app on :3000, kept alive by PM2 ──► Firebase Firestore
      public address: https://marketplace-b-ziad.duckdns.org
```

- **Pull requests** only run the tests.
- **Secrets stay on the server**: `.env` and `firebase-service-account.json` are git-ignored, copied to the server once, and survive every deploy.
- **PM2** restarts the app if it crashes and starts it again after a server reboot.
- Files: [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml), [`scripts/setup-ec2.sh`](scripts/setup-ec2.sh) (one-time server setup), [`scripts/deploy.sh`](scripts/deploy.sh) (each deploy), [`ecosystem.config.js`](ecosystem.config.js) (PM2), [`deploy/nginx.conf`](deploy/nginx.conf).

### One-time setup

**1. Launch the server** — EC2 → Launch instance (region eu-central-1):
- Name `marketplace-b`, AMI **Amazon Linux 2023**, instance type **t3.micro**.
- Key pair → Create new → `marketplace-b-key`, RSA, `.pem` (downloads once — keep it safe).
- Network: allow **SSH (22) from Anywhere** (GitHub Actions connects from changing IPs; login is by key only) and **HTTP (80) from the internet**.
- Storage 20 GiB gp3. Launch.
- Optional but recommended: Elastic IPs → Allocate → Associate with the instance, so the address never changes.

**2. Prepare the server** (from the Mac):

```bash
chmod 400 ~/Downloads/marketplace-b-key.pem
ssh -i ~/Downloads/marketplace-b-key.pem ec2-user@ELASTIC_IP \
  'curl -fsSL https://raw.githubusercontent.com/79761-ziad/cross-application-rest-api-integration-b/main/scripts/setup-ec2.sh | bash'
```

**3. Copy the secrets** (from the project folder on the Mac), then deploy once by hand:

```bash
scp -i ~/Downloads/marketplace-b-key.pem .env firebase-service-account.json ec2-user@ELASTIC_IP:~/cross-application-rest-api-integration-b/
ssh -i ~/Downloads/marketplace-b-key.pem ec2-user@ELASTIC_IP 'bash ~/cross-application-rest-api-integration-b/scripts/deploy.sh'
```

The server's `.env` needs `DB_DRIVER=firestore`, `FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json` and `PARTNER_API_BASE_URL` — the same as the local `.env`.

**4. Connect GitHub** — repo → Settings → Secrets and variables → Actions → New repository secret:

| Secret | Value |
|---|---|
| `EC2_HOST` | the server's public IP (or Elastic IP) |
| `EC2_USER` | `ec2-user` |
| `EC2_SSH_KEY` | the whole content of `marketplace-b-key.pem` (`cat ~/Downloads/marketplace-b-key.pem \| pbcopy`) |

From then on every push to `main` tests and deploys automatically (Actions → CI/CD).

### Useful commands on the server

```bash
pm2 status                 # is the app online?
pm2 logs marketplace-b     # live logs (Ctrl+C to exit)
pm2 restart marketplace-b  # restart by hand
sudo systemctl status nginx
```

### Domain and HTTPS

The app is served at **https://marketplace-b-ziad.duckdns.org** — a free DuckDNS subdomain pointing at the server's Elastic IP, with a free Let's Encrypt certificate:

1. EC2 → Elastic IPs → Allocate → Associate with the instance (fixed public address).
2. https://www.duckdns.org → add subdomain `marketplace-b-ziad` → set its IP to the Elastic IP.
3. Security group inbound rules: SSH (22), HTTP (80), HTTPS (443) from anywhere.
4. On the server:
   ```bash
   sudo sed -i 's/server_name _;/server_name marketplace-b-ziad.duckdns.org;/' /etc/nginx/conf.d/marketplace-b.conf
   sudo nginx -t && sudo systemctl reload nginx
   sudo dnf install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d marketplace-b-ziad.duckdns.org
   sudo systemctl enable --now certbot-renew.timer   # automatic renewal
   ```

### Connecting the two applications

1. The partner sets **their** `PartnerApi__BaseUrl` to `https://marketplace-b-ziad.duckdns.org` (no trailing `/`). Their backend then calls `https://marketplace-b-ziad.duckdns.org/api/products`.
2. This app calls the partner at `PARTNER_API_BASE_URL` (in the server's `.env`).
3. Check both directions:
   - [https://marketplace-b-ziad.duckdns.org/api/partner-products](https://marketplace-b-ziad.duckdns.org/api/partner-products) → `"available": true` with `"source": "Application A"`
   - Partner's `.../api/partner-products` → `"available": true` with `"source": "Application B"`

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
│   ├── server.js                 # entry point (npm start locally, PM2 on EC2)
│   ├── app.js                    # Express app: routes, CORS, static UI, errors
│   ├── config.js                 # environment variables
│   ├── validation.js             # input validation for POST/PUT
│   ├── db/index.js               # repository: picks Firestore or SQLite
│   ├── db/firestore.js           # Firestore driver (Firebase Admin SDK)
│   ├── routes/products.js        # local CRUD  (/api/products)
│   └── services/partnerClient.js # calls Application A, with timeout + fallback
├── public/                       # web interface (index.html, styles.css, app.js)
├── .github/workflows/ci-cd.yml   # CI/CD: test → SSH deploy to EC2
├── ecosystem.config.js           # PM2 process config
├── deploy/nginx.conf             # nginx reverse proxy (80 → 3000)
├── scripts/setup-ec2.sh          # one-time EC2 server setup
├── scripts/deploy.sh             # deploy: pull → npm ci → pm2 reload → health check
├── scripts/mock-partner-a.js     # local stand-in for Application A
├── test/api.test.js              # API tests on SQLite and Firestore
├── test/fakeFirestore.js         # in-memory Firestore stand-in for tests
├── docs/screenshots/
├── .env.example
└── package.json
```
