
/* S3 ServiceBook - lokalna baza danych */

const S3DB = (() => {
  const DB_NAME = "S3ServiceBook";
  const DB_VERSION = 1;

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains("entries")) {
          db.createObjectStore("entries", {
            keyPath: "id",
            autoIncrement: true
          });
        }

        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings", {
            keyPath: "key"
          });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function runTransaction(storeName, mode, action) {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = action(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);

      transaction.oncomplete = () => db.close();
      transaction.onerror = () => {
        db.close();
        reject(transaction.error);
      };
    });
  }

  function getAll() {
    return runTransaction(
      "entries",
      "readonly",
      store => store.getAll()
    );
  }

  function add(entry) {
    return runTransaction(
      "entries",
      "readwrite",
      store => store.add({
        ...entry,
        createdAt: new Date().toISOString()
      })
    );
  }

  function update(entry) {
    return runTransaction(
      "entries",
      "readwrite",
      store => store.put(entry)
    );
  }

  function remove(id) {
    return runTransaction(
      "entries",
      "readwrite",
      store => store.delete(id)
    );
  }

  function getSetting(key) {
    return runTransaction(
      "settings",
      "readonly",
      store => store.get(key)
    );
  }

  async function saveSetting(key, value) {
    return runTransaction(
      "settings",
      "readwrite",
      store => store.put({ key, value })
    );
  }

  return {
    getAll,
    add,
    update,
    remove,
    getSetting,
    saveSetting
  };
})();

window.S3DB = S3DB;
