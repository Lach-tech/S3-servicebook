/* S3 ServiceBook - lokalny plan serwisowy
   Ten plik zawiera wyłącznie mechanizm. Dane planu są importowane
   przez użytkownika i zapisywane w IndexedDB na jego urządzeniu. */
(() => {
  const toolsBox = document.getElementById("servicePlanTools");
  const contentBox = document.getElementById("servicePlanContent");
  if (!toolsBox || !contentBox || !window.S3DB) return;

  const style = document.createElement("style");
  style.textContent = `
    .plan-tools-row { display:flex; flex-wrap:wrap; gap:9px; align-items:center; }
    .plan-import-button { width:auto; margin:0; padding:11px 14px; background:#334155; color:#f8fafc; }
    .plan-status { margin:10px 0 0; color:#94a3b8; font-size:13px; }
    .plan-section-title { margin:25px 0 10px; font-size:18px; }
    .plan-item { padding:15px 16px; margin:9px 0; border:1px solid #334155; border-radius:14px; background:#172337; }
    .plan-item h3 { margin:0 0 7px; font-size:15px; line-height:1.4; }
    .plan-item p { margin:5px 0 0; color:#cbd5e1; font-size:13px; line-height:1.5; }
    .plan-item .plan-meta { color:#94a3b8; font-size:12px; }
    .plan-empty { padding:16px; border:1px dashed #475569; border-radius:14px; color:#94a3b8; font-size:14px; }
  `;
  document.head.appendChild(style);

  const row = document.createElement("div");
  row.className = "plan-tools-row";

  const importButton = document.createElement("button");
  importButton.type = "button";
  importButton.className = "plan-import-button";
  importButton.textContent = "Wczytaj plan z pliku";

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = ".json,application/json";
  fileInput.hidden = true;
  fileInput.setAttribute("aria-label", "Wybierz plik planu serwisowego");

  const status = document.createElement("p");
  status.className = "plan-status";
  status.setAttribute("role", "status");
  status.textContent = "Plan nie został jeszcze wczytany.";

  row.append(importButton, fileInput);
  toolsBox.replaceChildren(row, status);
  importButton.addEventListener("click", () => fileInput.click());

  function setStatus(message, error = false) {
    status.textContent = message;
    status.style.color = error ? "#fca5a5" : "#94a3b8";
  }

  function validatePlan(data) {
    if (!data || data.application !== "S3 ServiceBook Plan" ||
        data.formatVersion !== 1 || !Array.isArray(data.sections) ||
        data.sections.length === 0) {
      throw new Error("To nie jest prawidłowy plik planu S3 ServiceBook.");
    }
    for (const section of data.sections) {
      if (!section || typeof section.title !== "string" ||
          !Array.isArray(section.items)) {
        throw new Error("Plik zawiera nieprawidłową sekcję planu.");
      }
      for (const item of section.items) {
        if (!item || typeof item.name !== "string" ||
            typeof item.interval !== "string" ||
            typeof item.details !== "string") {
          throw new Error("Plik zawiera nieprawidłową pozycję planu.");
        }
      }
    }
  }

  function addText(parent, tag, value, className) {
    const node = document.createElement(tag);
    node.textContent = value || "";
    if (className) node.className = className;
    parent.appendChild(node);
    return node;
  }

  function renderPlan(plan) {
    contentBox.replaceChildren();
    if (!plan || !Array.isArray(plan.sections) || !plan.sections.length) {
      addText(contentBox, "p", "Plan nie został jeszcze wczytany.", "plan-empty");
      return;
    }

    let total = 0;
    plan.sections.forEach(section => {
      addText(contentBox, "h2", section.title, "plan-section-title");
      section.items.forEach(item => {
        total += 1;
        const card = document.createElement("article");
        card.className = "plan-item";
        addText(card, "h3", item.name);
        addText(card, "p", item.interval, "plan-meta");
        addText(card, "p", item.details);
        if (item.type) addText(card, "p", item.type, "plan-meta");
        contentBox.appendChild(card);
      });
    });
    setStatus("Wczytano lokalnie " + total + " pozycji planu.");
    window.dispatchEvent(new Event("s3-plan-rendered"));
  }

  async function loadPlan() {
    try {
      const setting = await S3DB.getSetting("servicePlan");
      if (setting && setting.value) renderPlan(setting.value);
      else {
        contentBox.replaceChildren();
        addText(contentBox, "p",
          "Tutaj pojawi się zatwierdzony plan Audi i profilaktyki po jego wczytaniu.",
          "plan-empty");
      }
    } catch (error) {
      setStatus("Nie udało się odczytać lokalnego planu.", true);
    }
  }

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      validatePlan(data);
      const existing = await S3DB.getSetting("servicePlan");
      if (existing && !confirm("Wczytanie nowego planu zastąpi dotychczasowy plan. Historia serwisowa i pozostałe ustawienia pozostaną bez zmian. Kontynuować?")) return;
      await S3DB.saveSetting("servicePlan", data);
      renderPlan(data);
      setStatus("Plan zapisano na tym urządzeniu. Nie został wysłany do GitHuba.");
    } catch (error) {
      setStatus("Nie udało się wczytać planu: " + error.message, true);
    } finally {
      fileInput.value = "";
    }
  });

  loadPlan();
})();