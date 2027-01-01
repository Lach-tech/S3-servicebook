/* S3 ServiceBook: obliczenia terminów z prywatnego planu i lokalnej historii. */
(() => {
  const box = document.getElementById("servicePlanContent");
  if (!box || !window.S3DB) return;
  const fmt = d => new Date(d + "T12:00:00").toLocaleDateString("pl-PL");
  const addMonths = (value, months) => {
    const d = new Date(value + "T12:00:00"), day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + months);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth()+1, 0).getDate()));
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  };
  const tracked = async () => {
    const setting = await S3DB.getSetting("servicePlan");
    const entries = await S3DB.getAll();
    const out = [];
    for (const section of (setting?.value?.sections || [])) for (const item of section.items) {
      const t = item.tracking;
      if (!t || !Array.isArray(t.historyCategories)) continue;
      const matches = entries.filter(e => t.historyCategories.includes(e.category))
        .sort((a,b) => a.date.localeCompare(b.date) || Number(a.mileage)-Number(b.mileage));
      if (!matches.length) continue;
      const last = matches[matches.length-1];
      out.push({name:item.name,last,dueKm:t.intervalKm ? Number(last.mileage)+t.intervalKm : null,
        dueDate:t.intervalMonths ? addMonths(last.date,t.intervalMonths) : null});
    }
    return out;
  };
  async function refresh() {
    try {
      const setting = await S3DB.getSetting("servicePlan");
      const entries = await S3DB.getAll();
      const cards = [...box.querySelectorAll(".plan-item")];
      let n=0;
      for (const section of (setting?.value?.sections || [])) for (const item of section.items) {
        const card=cards[n++], t=item.tracking;
        if (!card || !t) continue;
        const old=card.querySelector(".calculated-due"); if(old) old.remove();
        const matches=entries.filter(e=>t.historyCategories.includes(e.category))
          .sort((a,b)=>a.date.localeCompare(b.date)||Number(a.mileage)-Number(b.mileage));
        const panel=document.createElement("div"); panel.className="calculated-due";
        panel.style.cssText="margin-top:12px;padding:11px;border:1px solid #3b506b;border-radius:10px;background:#0f1b2d";
        const line=(value,warning=false)=>{const p=document.createElement("p");p.textContent=value;p.style.cssText="margin:4px 0;color:"+(warning?"#fbbf24":"#cbd5e1")+";font-size:13px;line-height:1.5";panel.appendChild(p)};
        if(!matches.length){line("Brak wpisu bazowego w historii.");line("Po zapisaniu lub zaimportowaniu wykonanej czynności zostanie wyliczony kolejny termin.");}
        else {
          const last=matches[matches.length-1];
          line("Ostatnie wykonanie: "+fmt(last.date)+" · "+Number(last.mileage).toLocaleString("pl-PL")+" km");
          if(t.intervalKm) line("Następny próg przebiegu: "+(Number(last.mileage)+t.intervalKm).toLocaleString("pl-PL")+" km");
          if(t.intervalMonths){const due=addMonths(last.date,t.intervalMonths);line("Następny termin kalendarzowy: "+fmt(due),due<new Date().toISOString().slice(0,10));}
          line("Przebieg nie jest automatycznie monitorowany — status kilometrowy wymaga nowego odczytu licznika.");
        }
        card.appendChild(panel);
      }
    } catch(e) { console.error("S3 ServiceBook: nie udało się obliczyć terminów",e); }
  }
  window.S3ServicePlan = { refresh, getUpcoming: async () => (await tracked())
    .filter(x => x.dueDate || x.dueKm)
    .sort((a,b) => {
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return (a.dueKm || Infinity) - (b.dueKm || Infinity);
    }) };
  window.addEventListener("s3-plan-rendered", refresh);
  window.addEventListener("s3-history-updated", refresh);
  refresh();
})();