/* Saves the student's entries in this browser.
   Text and table values go in localStorage; photos go in IndexedDB (they are too big for localStorage). */
(function () {
  const DB_NAME = "microwave-labs";
  const STORE = "photos";
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const s = db.createObjectStore(STORE, { keyPath: "id" });
          s.createIndex("lab", "lab");
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function tx(mode) {
    return openDb().then(db => db.transaction(STORE, mode).objectStore(STORE));
  }
  function wrap(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  window.Store = {
    loadState(lab) {
      try { return JSON.parse(localStorage.getItem("ml:" + lab) || "{}"); }
      catch (e) { return {}; }
    },
    saveState(lab, state) {
      localStorage.setItem("ml:" + lab, JSON.stringify(state));
    },
    clearState(lab) {
      localStorage.removeItem("ml:" + lab);
    },
    // photo = {id, lab, section, caption, type, width, height, data(ArrayBuffer), added}
    putPhoto(photo) { return tx("readwrite").then(s => wrap(s.put(photo))); },
    deletePhoto(id) { return tx("readwrite").then(s => wrap(s.delete(id))); },
    photos(lab) {
      return tx("readonly").then(s => wrap(s.index("lab").getAll(lab)))
        .then(list => list.sort((a, b) => a.added - b.added));
    },
    clearPhotos(lab) {
      return this.photos(lab).then(list => Promise.all(list.map(p => this.deletePhoto(p.id))));
    }
  };
})();
