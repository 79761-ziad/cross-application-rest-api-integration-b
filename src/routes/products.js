// Local CRUD on THIS application's products.
// GET /api/products is also the endpoint the partner's backend calls.
// It must only read our own database and never call the partner.

const express = require("express");
const { validateProductInput } = require("../validation");

function parseId(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function productsRouter(repo) {
  const router = express.Router();

  router.get("/", async (req, res, next) => {
    try {
      res.json(await repo.list());
    } catch (err) {
      next(err);
    }
  });

  router.get("/:id", async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const product = id && (await repo.get(id));
      if (!product) return res.status(404).json({ error: "Product not found" });
      res.json(product);
    } catch (err) {
      next(err);
    }
  });

  router.post("/", async (req, res, next) => {
    try {
      const check = validateProductInput(req.body);
      if (!check.ok) return res.status(400).json({ error: "Validation failed", details: check.errors });
      const created = await repo.create(check.value);
      res.status(201).location(`/api/products/${created.id}`).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.put("/:id", async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      if (!id) return res.status(404).json({ error: "Product not found" });
      const check = validateProductInput(req.body);
      if (!check.ok) return res.status(400).json({ error: "Validation failed", details: check.errors });
      const updated = await repo.update(id, check.value);
      if (!updated) return res.status(404).json({ error: "Product not found" });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id", async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const deleted = id && (await repo.remove(id));
      if (!deleted) return res.status(404).json({ error: "Product not found" });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { productsRouter };
