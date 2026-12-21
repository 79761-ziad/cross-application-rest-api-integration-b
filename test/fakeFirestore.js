// Minimal in-memory stand-in for the Firebase Admin Firestore API, covering
// exactly the calls src/db/firestore.js makes. Lets the tests run the
// Firestore driver without internet access or a Firebase project.

function snapshot(id, data) {
  return { id, exists: data !== undefined, data: () => (data === undefined ? undefined : structuredClone(data)) };
}

function createFakeFirestore() {
  const store = new Map(); // "collection/docId" -> data

  function docRef(col, id) {
    const key = `${col}/${id}`;
    return {
      _key: key,
      async get() {
        return snapshot(id, store.get(key));
      },
      async set(data) {
        store.set(key, structuredClone(data));
      },
      async update(data) {
        if (!store.has(key)) throw new Error(`NOT_FOUND: ${key}`);
        store.set(key, { ...store.get(key), ...structuredClone(data) });
      },
      async delete() {
        store.delete(key);
      },
    };
  }

  function docsOf(col) {
    return [...store.entries()]
      .filter(([k]) => k.startsWith(`${col}/`))
      .map(([k, v]) => snapshot(k.slice(col.length + 1), v));
  }

  return {
    collection(col) {
      return {
        doc: (id) => docRef(col, id),
        orderBy(field) {
          return {
            async get() {
              const docs = docsOf(col).sort((a, b) => (a.data()[field] > b.data()[field] ? 1 : -1));
              return { docs };
            },
          };
        },
        count() {
          return { async get() { const n = docsOf(col).length; return { data: () => ({ count: n }) }; } };
        },
      };
    },
    async runTransaction(fn) {
      const writes = [];
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, data) => writes.push(() => ref.set(data)),
      };
      const result = await fn(tx);
      for (const w of writes) await w();
      return result;
    },
  };
}

module.exports = { createFakeFirestore };
