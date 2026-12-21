// Product repository for THIS application's own database.
// The partner application never touches this database; it only sees our data
// through GET /api/products.
//
// Two interchangeable drivers with the same interface (list/get/create/update/remove):
//   - firestore : Firebase Cloud Firestore (used in deployment)
//   - sqlite    : a local file, built into Node.js (zero-setup local runs and tests)

const fs = require("node:fs");
const path = require("node:path");
const { createFirestoreRepository } = require("./firestore");

const SEED_PRODUCTS = [
  { name: "Berber Carpet", description: "Hand-woven wool carpet from the Atlas Mountains", price: 450.0, currency: "PLN" },
  { name: "Argan Oil", description: "Cold-pressed organic argan oil, 250 ml", price: 89.9, currency: "PLN" },
  { name: "Ceramic Tagine Pot", description: "Hand-painted clay tagine for slow cooking", price: 135.5, currency: "PLN" },
];

// Converts a stored record into the shared JSON contract.
// Numbers are forced to real numbers because the partner's C# client expects them.
function toDto(row, appName) {
  return {
    id: Number(row.id),
    name: row.name,
    description: row.description ?? null,
    price: Number(row.price),
    currency: row.currency,
    source: row.source || appName,
  };
}

function createSqliteRepository(filePath, appName) {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require("node:sqlite"));
  } catch {
    throw new Error(
      `SQLite needs Node.js 22.13+, but this process runs Node ${process.version} (${process.execPath}). ` +
        "Upgrade Node, or set DB_DRIVER=firestore."
    );
  }
  if (filePath !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
  }
  const db = new DatabaseSync(filePath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT    NOT NULL,
      description TEXT,
      price       REAL    NOT NULL,
      currency    TEXT    NOT NULL,
      source      TEXT    NOT NULL,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);

  return {
    driver: "sqlite",
    async list() {
      return db.prepare("SELECT * FROM products ORDER BY id").all().map((r) => toDto(r, appName));
    },
    async get(id) {
      const row = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
      return row ? toDto(row, appName) : null;
    },
    async create(p) {
      const info = db
        .prepare("INSERT INTO products (name, description, price, currency, source) VALUES (?, ?, ?, ?, ?)")
        .run(p.name, p.description, p.price, p.currency, appName);
      return this.get(Number(info.lastInsertRowid));
    },
    async update(id, p) {
      const info = db
        .prepare("UPDATE products SET name = ?, description = ?, price = ?, currency = ? WHERE id = ?")
        .run(p.name, p.description, p.price, p.currency, id);
      return info.changes ? this.get(id) : null;
    },
    async remove(id) {
      return db.prepare("DELETE FROM products WHERE id = ?").run(id).changes > 0;
    },
    async count() {
      return db.prepare("SELECT COUNT(*) AS n FROM products").get().n;
    },
    async close() {
      db.close();
    },
  };
}

async function createRepository(config) {
  const { dbDriver, sqlitePath, appName, seed, firestore, firestoreDb } = config;
  let repo;
  if (dbDriver === "firestore") {
    repo = createFirestoreRepository(firestore || {}, appName, toDto, firestoreDb);
  } else if (dbDriver === "sqlite" || !dbDriver) {
    repo = createSqliteRepository(sqlitePath, appName);
  } else {
    throw new Error(`Unknown DB_DRIVER "${dbDriver}". Use "firestore" or "sqlite".`);
  }

  if (seed && (await repo.count()) === 0) {
    for (const p of SEED_PRODUCTS) await repo.create(p);
  }
  return repo;
}

module.exports = { createRepository };
