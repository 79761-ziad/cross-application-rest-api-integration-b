// Run with: npm test
// Runs the whole API suite twice: once on SQLite and once on the Firestore
// driver (backed by an in-memory Firestore stand-in), each against a small
// fake "Application A" server. No internet or Firebase project needed.

const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createRepository } = require("../src/db");
const { createPartnerClient } = require("../src/services/partnerClient");
const { createApp } = require("../src/app");
const { createFakeFirestore } = require("./fakeFirestore");

// Exactly the JSON shape Application A (the partner's ASP.NET Core API) returns.
const PARTNER_PRODUCTS = [
  { id: 1, name: "Moroccan Leather Bag", description: "Handmade leather bag", price: 120.0, currency: "PLN", source: "Application A" },
];


for (const driver of ["sqlite", "firestore"]) {
 describe(driver, () => {
  let partnerServer, partnerUrl, appServer, baseUrl, downServer, downUrl, repo;

  function listen(handler) {
    return new Promise((resolve) => {
      const server = http.createServer(handler).listen(0, "127.0.0.1", () => {
        resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
      });
    });
  }

  before(async () => {
    ({ server: partnerServer, url: partnerUrl } = await listen((req, res) => {
      if (req.url === "/api/products") {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify(PARTNER_PRODUCTS));
      }
      res.writeHead(404).end();
    }));

    repo = await createRepository(
      driver === "firestore"
        ? { dbDriver: "firestore", firestoreDb: createFakeFirestore(), appName: "Application B", seed: true }
        : { dbDriver: "sqlite", sqlitePath: ":memory:", appName: "Application B", seed: true }
    );
    assert.equal(repo.driver, driver);
    const app = createApp({
      repo,
      appName: "Application B",
      partnerClient: createPartnerClient({ baseUrl: partnerUrl, timeoutMs: 2000 }),
    });
    ({ server: appServer, url: baseUrl } = await listen(app));

    // Same app, but the partner URL points at a port where nothing is listening.
    const down = createApp({
      repo,
      appName: "Application B",
      partnerClient: createPartnerClient({ baseUrl: "http://127.0.0.1:1", timeoutMs: 1000 }),
    });
    ({ server: downServer, url: downUrl } = await listen(down));
  });

  after(async () => {
    partnerServer.close();
    appServer.close();
    downServer.close();
    await repo.close();
  });

  const json = (method, body) => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });

  test(`[${driver}] GET /api/products returns seeded products in the shared contract`, async () => {
    const res = await fetch(`${baseUrl}/api/products`);
    assert.equal(res.status, 200);
    const products = await res.json();
    assert.equal(products.length, 3);
    assert.deepEqual(Object.keys(products[0]).sort(), ["currency", "description", "id", "name", "price", "source"]);
    assert.equal(typeof products[0].id, "number");
    assert.equal(typeof products[0].price, "number");
    assert.equal(products[0].source, "Application B");
  });

  test(`[${driver}] full CRUD cycle`, async () => {
    // create (client-supplied id/source are ignored)
    let res = await fetch(`${baseUrl}/api/products`,
      json("POST", { id: 999, name: "Mint Tea", description: "Gunpowder green tea", price: 24.5, currency: "pln", source: "Hacker" }));
    assert.equal(res.status, 201);
    const created = await res.json();
    assert.equal(created.name, "Mint Tea");
    assert.equal(created.currency, "PLN");
    assert.equal(created.source, "Application B");
    assert.notEqual(created.id, 999);

    // read one
    res = await fetch(`${baseUrl}/api/products/${created.id}`);
    assert.equal(res.status, 200);

    // update
    res = await fetch(`${baseUrl}/api/products/${created.id}`,
      json("PUT", { name: "Mint Tea (large)", description: "500 g", price: 39.99, currency: "PLN" }));
    assert.equal(res.status, 200);
    assert.equal((await res.json()).price, 39.99);

    // delete
    res = await fetch(`${baseUrl}/api/products/${created.id}`, { method: "DELETE" });
    assert.equal(res.status, 204);
    res = await fetch(`${baseUrl}/api/products/${created.id}`);
    assert.equal(res.status, 404);
  });

  test(`[${driver}] validation errors return 400`, async () => {
    const res = await fetch(`${baseUrl}/api/products`, json("POST", { name: "", price: -5, currency: "" }));
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.ok(body.details.name && body.details.price && body.details.currency);
  });

  test(`[${driver}] GET /api/partner-products returns the partner's products`, async () => {
    const res = await fetch(`${baseUrl}/api/partner-products`);
    const body = await res.json();
    assert.equal(body.available, true);
    assert.equal(body.error, null);
    assert.deepEqual(body.products, PARTNER_PRODUCTS);
  });

  test(`[${driver}] GET /api/catalog combines local and external data`, async () => {
    const body = await (await fetch(`${baseUrl}/api/catalog`)).json();
    assert.ok(body.local.every((p) => p.source === "Application B"));
    assert.equal(body.external.products[0].source, "Application A");
  });

  test(`[${driver}] partner down: HTTP 200 with available=false, local data still works`, async () => {
    let res = await fetch(`${downUrl}/api/partner-products`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.available, false);
    assert.ok(body.error);
    assert.deepEqual(body.products, []);

    res = await fetch(`${downUrl}/api/products`);
    assert.equal(res.status, 200);
    assert.ok((await res.json()).length > 0);
  });

  test(`[${driver}] partner not configured: graceful message`, async () => {
    const client = createPartnerClient({ baseUrl: "", timeoutMs: 1000 });
    const result = await client.getProducts();
    assert.equal(result.available, false);
    assert.match(result.error, /not configured/);
  });
 });
}
