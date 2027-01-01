/* S3 ServiceBook - bezpieczne dopisywanie historii z pliku */
(() => {
  const historyBox = document.getElementById("history");
  if (!historyBox || !window.S3DB) return;

  const style = document.createElement("style");
  style.textContent = `
    .history-import-tools {
      display:flex; flex-direction:column; gap:12px;
      padding:17px; margin:0 0 16px;
      border:1px solid #334155; border-radius:16px;
      background:#172337;
    }
    .history-import-heading { margin:0; color:#f8fafc; font-size:16px; line-height:1.35; font-weight:650; }
    .history-import-description { margin:-5px 0 2px; color:#94a3b8; font-size:13px; line-height:1.5; }
    .history-import-controls {
      display:flex; flex-direction:column; align-items:flex-start;
      gap:12px; width:100%;
    }
    .history-import-button {
      display:inline-flex; align-items:center; justify-content:center;
      width:auto; max-width:100%; min-height:46px; margin:0; padding:11px 14px;
      border:0; border-radius:11px;
      background:#334155; color:#f8fafc; text-align:center;
    }
    .history-import-file {
      display:block; width:100%; max-width:100%; min-width:0;
      margin:0; padding:12px;
      border:1px solid #475569; border-radius:11px;
      background:#0f172a; color:#f8fafc;
    }
    .history-import-status { margin:0; color:#94a3b8; font-size:13px; line-height:1.5; }
  `;
  document.head.appendChild(style);

  const tools = document.createElement("div");
  tools.className = "history-import-tools";

  const heading = document.createElement("h3");
  heading.className = "history-import-heading";
  heading.textContent = "Uzupełnij historię z pliku";

  const description = document.createElement("p");
  description.className = "history-import-description";
  description.textContent = "Dopisz brakujące wpisy bez usuwania obecnej historii.";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "history-import-button";
  button.textContent = "Wybierz plik";

  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.className = "history-import-file";
  input.setAttribute("aria-label", "Wybierz plik uzupełnienia historii");

  const status = document.createElement("p");
  status.className = "history-import-status";
  status.setAttribute("role", "status");
  status.textContent = "Obsługiwany format: plik JSON uzupełnienia historii.";

  const controls = document.createElement("div");
  controls.className = "history-import-controls";
  controls.append(button, input);
  tools.append(heading, description, controls, status);
  historyBox.parentNode.insertBefore(tools, historyBox);

  function setStatus(message, error = false) {
    status.textContent = message;
    status.style.color = error ? "#fca5a5" : "#94a3b8";
  }

  function canonicalCategory(value) {
    const text = String(value || "").toLocaleLowerCase("pl-PL");
    if (text.includes("olej silnik")) return "olej-silnikowy";
    if (text.includes("inspekcj")) return "inspekcja";
    if (text.includes("płyn hamulc")) return "płyn-hamulcowy";
    if (text.includes("filtr kabin")) return "filtr-kabinowy";
    if (text.includes("filtr powietr")) return "filtr-powietrza";
    if (text.includes("świece")) return "świece";
    if (text.includes("sprzęgła quattro") || text.includes("haldex")) return "haldex";
    return text.trim().replace(/\s+/g, " ");
  }

  function signature(entry) {
    return [
      entry.date,
      Number(entry.mileage),
      canonicalCategory(entry.category),
      String(entry.description || "").trim().toLocaleLowerCase("pl-PL"),
      String(entry.notes || "").trim().toLocaleLowerCase("pl-PL")
    ].join("|");
  }

  function validate(data) {
    if (!data || data.application !== "S3 ServiceBook History Import" ||
        data.formatVersion !== 1 || !Array.isArray(data.entries) ||
        data.entries.length === 0) {
      throw new Error("To nie jest prawidłowy plik uzupełnienia historii.");
    }
    for (const entry of data.entries) {
      if (!entry || typeof entry.date !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) ||
          !Number.isFinite(Number(entry.mileage)) || Number(entry.mileage) < 0 ||
          typeof entry.category !== "string" || !entry.category.trim()) {
        throw new Error("Plik zawiera wpis z nieprawidłową datą, przebiegiem lub kategorią.");
      }
    }
  }

  button.addEventListener("click", () => input.click());

  input.addEventListener("change", async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      validate(data);
      const existing = await S3DB.getAll();
      const known = new Set(existing.map(signature));
      const missing = data.entries.filter(entry => !known.has(signature(entry)));
      const duplicates = data.entries.length - missing.length;

      if (!missing.length) {
        setStatus("Wszystkie wpisy z tego pliku są już w historii. Niczego nie zmieniono.");
        return;
      }

      const accepted = confirm(
        "Zostanie dopisanych " + missing.length + " brakujących wpisów. " +
        (duplicates ? duplicates + " rozpoznanych duplikatów zostanie pominiętych. " : "") +
        "Obecna historia nie zostanie usunięta ani nadpisana. Kontynuować?"
      );
      if (!accepted) return;

      for (const entry of missing) {
        await S3DB.add({
          date: entry.date,
          mileage: Number(entry.mileage),
          category: entry.category,
          description: entry.description || "",
          producer: entry.producer || "",
          workshop: entry.workshop || "",
          cost: entry.cost === undefined ? "" : entry.cost,
          notes: entry.notes || ""
        });
      }

      if (typeof loadHistory === "function") await loadHistory();
      if (typeof loadDashboard === "function") await loadDashboard();

      setStatus("Dodano " + missing.length + " wpisów. Pominięto duplikaty: " + duplicates + ".");
    } catch (error) {
      setStatus("Nie udało się uzupełnić historii: " + error.message, true);
    } finally {
      input.value = "";
    }
  });
})();
