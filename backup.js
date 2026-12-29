
/* S3 ServiceBook - moduł kopii zapasowych */

(() => {
  const DB_NAME = "S3ServiceBook";
  const DB_VERSION = 1;

  function openDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function readStore(db, name) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, "readonly");
      const request = tx.objectStore(name).getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function exportBackup() {
    const db = await openDB();

    try {
      const entries = await readStore(db, "entries");
      const settings = await readStore(db, "settings");

      const backup = {
        application: "S3 ServiceBook",
        formatVersion: 1,
        createdAt: new Date().toISOString(),
        entries,
        settings
      };

      const blob = new Blob(
        [JSON.stringify(backup, null, 2)],
        { type: "application/json" }
      );

      const file = new File(
        [blob],
        "S3-ServiceBook-backup-" +
          new Date().toISOString().slice(0, 10) + ".json",
        { type: "application/json" }
      );

      if (navigator.share && navigator.canShare &&
          navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "Kopia S3 ServiceBook"
        });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = file.name;
        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }

      showStatus("Przygotowano kopię zapasową.");
    } finally {
      db.close();
    }
  }

  function validateBackup(data) {
    if (
      !data ||
      data.application !== "S3 ServiceBook" ||
      data.formatVersion !== 1 ||
      !Array.isArray(data.entries) ||
      !Array.isArray(data.settings)
    ) {
      throw new Error("Nieprawidłowy plik kopii zapasowej.");
    }

    for (const entry of data.entries) {
      if (
        !entry ||
        !Number.isInteger(entry.id) ||
        entry.id < 1 ||
        typeof entry.date !== "string" ||
        typeof entry.category !== "string" ||
        typeof entry.mileage !== "number" ||
        !Number.isFinite(entry.mileage) ||
        entry.mileage < 0
      ) {
        throw new Error("Plik zawiera nieprawidłowy wpis.");
      }
    }

    for (const setting of data.settings) {
      if (
        !setting ||
        typeof setting.key !== "string" ||
        !("value" in setting)
      ) {
        throw new Error("Nieprawidłowe ustawienia w kopii.");
      }
    }

    const ids = data.entries.map(entry => entry.id);

    if (new Set(ids).size !== ids.length) {
      throw new Error("Kopia zawiera powtórzone identyfikatory.");
    }

    const keys = data.settings.map(item => item.key);

    if (new Set(keys).size !== keys.length) {
      throw new Error("Kopia zawiera powtórzone ustawienia.");
    }
  }

  async function importBackup(file) {
    const text = await file.text();
    const data = JSON.parse(text);

    validateBackup(data);

    const accepted = confirm(
      "UWAGA: import zastąpi wszystkie obecne wpisy i ustawienia. " +
      "Czy masz już kopię obecnych danych i chcesz kontynuować?"
    );

    if (!accepted) return;

    const db = await openDB();

    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(
          ["entries", "settings"],
          "readwrite"
        );

        const entries = tx.objectStore("entries");
        const settings = tx.objectStore("settings");

        entries.clear();
        settings.clear();

        data.entries.forEach(entry => entries.put(entry));
        data.settings.forEach(setting => settings.put(setting));

        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });

      showStatus("Kopia została odtworzona.");
      if (typeof loadHistory === "function") {
        await loadHistory();
      }
    } finally {
      db.close();
    }
  }

  function showStatus(message, error = false) {
    const status = document.getElementById("backupStatus");

    if (status) {
      status.textContent = message;
      status.style.color = error ? "#fca5a5" : "#86efac";
    }
  }

  function addBackupPanel() {
    const main = document.querySelector("main");
    if (!main) return;

    const section = document.createElement("section");
    section.className = "card";

    const heading = document.createElement("h2");
    heading.textContent = "Kopie zapasowe";

    const description = document.createElement("p");
    description.className = "muted";
    description.textContent =
      "Zapisz historię serwisową i ustawienia w pliku.";

    const exportButton = document.createElement("button");
    exportButton.className = "primary";
    exportButton.textContent = "Eksportuj kopię JSON";

    exportButton.addEventListener("click", async () => {
      try {
        await exportBackup();
      } catch (error) {
        showStatus("Błąd eksportu: " + error.message, true);
      }
    });

    const importLabel = document.createElement("label");
    importLabel.textContent = "Odtwórz kopię z pliku JSON";
    importLabel.htmlFor = "backupFile";

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.id = "backupFile";
    fileInput.accept = ".json,application/json";

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files[0];
      if (!file) return;

      try {
        await importBackup(file);
      } catch (error) {
        showStatus("Nie udało się odtworzyć kopii: " +
          error.message, true);
      }

      fileInput.value = "";
    });

    const status = document.createElement("div");
    status.id = "backupStatus";
    status.setAttribute("role", "status");
    status.style.marginTop = "14px";
    status.style.fontSize = "14px";

    section.append(
      heading,
      description,
      exportButton,
      importLabel,
      fileInput,
      status
    );

    main.appendChild(section);
  }

  addBackupPanel();
})();

