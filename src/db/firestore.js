const fs = require("node:fs");
const path = require("node:path");

function loadServiceAccount({ serviceAccountPath, serviceAccountBase64 }) {
  if (serviceAccountBase64) {
    return JSON.parse(Buffer.from(serviceAccountBase64, "base64").toString("utf8"));
  }
  if (serviceAccountPath) {
    const file = path.resolve(serviceAccountPath);
    if (!fs.existsSync(file)) {
      throw new Error(`Firebase key file not found: ${file} (check FIREBASE_SERVICE_ACCOUNT_PATH)`);
    }
    return JSON.parse(fs.readFileSync(file, "utf8"));
  }
  return null;
}

function connectFirestore(options) {
  const { initializeApp, cert, applicationDefault, getApps } = require("firebase-admin/app");
  const { getFirestore } = require("firebase-admin/firestore");

  const serviceAccount = loadServiceAccount(options);
  if (!serviceAccount && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new Error(
      "Firestore selected but no credentials found. Set FIREBASE_SERVICE_ACCOUNT_PATH (local) " +
        "or FIREBASE_SERVICE_ACCOUNT_BASE64 (deployment). See README → Firebase setup."
    );
  }

  const app =
    getApps()[0] ||
    initializeApp({
      credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
      projectId: serviceAccount?.project_id,
    });
  return getFirestore(app);
}

function createFirestoreRepository(options, appName, toDto, db = connectFirestore(options)) {
  const products = db.collection(options.collection || "products");
  const counterRef = db.collection("counters").doc(options.collection || "products");

  return {
    driver: "firestore",

    async list() {
      const snap = await products.orderBy("id").get();
      return snap.docs.map((d) => toDto(d.data(), appName));
    },

    async get(id) {
      const doc = await products.doc(String(id)).get();
      return doc.exists ? toDto(doc.data(), appName) : null;
    },

    async create(p) {
      const data = await db.runTransaction(async (tx) => {
        const counter = await tx.get(counterRef);
        const id = (counter.exists ? counter.data().next : 0) + 1;
        const row = {
          id,
          name: p.name,
          description: p.description,
          price: p.price,
          currency: p.currency,
          source: appName,
          createdAt: new Date().toISOString(),
        };
        tx.set(counterRef, { next: id });
        tx.set(products.doc(String(id)), row);
        return row;
      });
      return toDto(data, appName);
    },

    async update(id, p) {
      const ref = products.doc(String(id));
      if (!(await ref.get()).exists) return null;
      await ref.update({ name: p.name, description: p.description, price: p.price, currency: p.currency });
      return this.get(id);
    },

    async remove(id) {
      const ref = products.doc(String(id));
      if (!(await ref.get()).exists) return false;
      await ref.delete();
      return true;
    },

    async count() {
      const snap = await products.count().get();
      return snap.data().count;
    },

    async close() {},
  };
}

module.exports = { createFirestoreRepository };
