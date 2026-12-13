// Product repository for THIS application's own database.
// The partner application never touches this database; it only sees our data
// through GET /api/products.
//
// Two interchangeable drivers with the same interface:
//   - PostgreSQL, when DATABASE_URL is set (use this when deployed)
//   - SQLite (built into Node.js 22), otherwise (zero setup for local runs)

const fs = require("node:fs");
const path = require("node:path");

const SEED_PRODUCTS = [
  { name: "Berber Carpet", description: "Hand-woven wool carpet from the Atlas Mountains", price: 450.0, currency: "PLN" },
  { name: "Argan Oil", description: "Cold-pressed organic argan oil, 250 ml", price: 89.9, currency: "PLN" },
  { name: "Ceramic Tagine Pot", description: "Hand-painted clay tagine for slow cooking", price: 135.5, currency: "PLN" },
];

// Converts a database row into the shared JSON contract.
// Numbers are forced to real numbers: Postgres returns NUMERIC as strings,
// and the partner's C# client expects a number.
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
  const { DatabaseSync } = require("node:sqlite");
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

function createPostgresRepository(connectionString, appName) {
  const { Pool } = require("pg");
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const pool = new Pool({
    connectionString,
    // Most hosted Postgres providers (Neon, Supabase, Render...) require SSL.
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  const ready = pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id          SERIAL PRIMARY KEY,
      name        VARCHAR(200)  NOT NULL,
      description VARCHAR(2000),
      price       NUMERIC(12,2) NOT NULL,
      currency    VARCHAR(10)   NOT NULL,
      source      VARCHAR(100)  NOT NULL,
      created_at  TIMESTAMPTZ   NOT NULL DEFAULT now()
    )
  `);

  async function q(sql, params) {
    await ready;
    return pool.query(sql, params);
  }

  return {
    driver: "postgres",
    async list() {
      const { rows } = await q("SELECT * FROM products ORDER BY id");
      return rows.map((r) => toDto(r, appName));
    },
    async get(id) {
      const { rows } = await q("SELECT * FROM products WHERE id = $1", [id]);
      return rows[0] ? toDto(rows[0], appName) : null;
    },
    async create(p) {
      const { rows } = await q(
        "INSERT INTO products (name, description, price, currency, source) VALUES ($1, $2, $3, $4, $5) RETURNING *",
        [p.name, p.description, p.price, p.currency, appName]
      );
      return toDto(rows[0], appName);
    },
    async update(id, p) {
      const { rows } = await q(
        "UPDATE products SET name = $1, description = $2, price = $3, currency = $4 WHERE id = $5 RETURNING *",
        [p.name, p.description, p.price, p.currency, id]
      );
      return rows[0] ? toDto(rows[0], appName) : null;
    },
    async remove(id) {
      const { rowCount } = await q("DELETE FROM products WHERE id = $1", [id]);
      return rowCount > 0;
    },
    async count() {
      const { rows } = await q("SELECT COUNT(*)::int AS n FROM products");
      return rows[0].n;
    },
    async close() {
      await pool.end();
    },
  };
}

async function createRepository({ databaseUrl, sqlitePath, appName, seed }) {
  const repo = databaseUrl
    ? createPostgresRepository(databaseUrl, appName)
    : createSqliteRepository(sqlitePath, appName);

  if (seed && (await repo.count()) === 0) {
    for (const p of SEED_PRODUCTS) await repo.create(p);
  }
  return repo;
}

module.exports = { createRepository };
