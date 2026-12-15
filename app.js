let state = {};
try {
  state = JSON.parse(localStorage.getItem("profitpilot-state") || "{}");
} catch {
  state = {};
  localStorage.removeItem("profitpilot-state");
}

const eur = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 2,
});

function save() {
  localStorage.setItem("profitpilot-state", JSON.stringify(state));
}

function toast(message) {
  const element = document.getElementById("toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 2200);
}

function showView(viewName) {
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.remove("active"));
  document.getElementById(`${viewName}-view`).classList.add("active");
  document.querySelector(`[data-view="${viewName}"]`).classList.add("active");

  const titles = {
    brief: "Dein Tagesauftrag",
    products: "Produkte finden",
    calculator: "Gewinnrechner",
    playbook: "Startplan",
  };
  document.getElementById("page-title").textContent = titles[viewName];
}

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});

document.querySelectorAll("[data-task]").forEach((checkbox) => {
  const key = checkbox.dataset.task;
  checkbox.checked = Boolean(state.tasks?.[key]);
  checkbox.closest("li").classList.toggle("done", checkbox.checked);
  checkbox.addEventListener("change", () => {
    state.tasks ||= {};
    state.tasks[key] = checkbox.checked;
    checkbox.closest("li").classList.toggle("done", checkbox.checked);
    save();
  });
});

document.querySelectorAll(".timeline-item").forEach((item) => {
  const key = `day-${item.dataset.day}`;
  item.classList.toggle("done", Boolean(state.tasks?.[key]));
  item.addEventListener("click", () => {
    state.tasks ||= {};
    state.tasks[key] = !state.tasks[key];
    if (item.dataset.day === "2" && state.tasks[key]) state.supplierVerified = true;
    if (item.dataset.day === "7" && state.tasks[key]) state.returnsDefined = true;
    if (!state.tasks[key]) {
      if (item.dataset.day === "2") state.supplierVerified = false;
      if (item.dataset.day === "7") state.returnsDefined = false;
    }
    item.classList.toggle("done", state.tasks[key]);
    save();
    calculate();
  });
});

const complianceInputs = [
  ["check-supplier", "supplierVerified"],
  ["check-returns", "returnsDefined"],
  ["check-claims", "claimsVerified"],
];

complianceInputs.forEach(([id, key]) => {
  const input = document.getElementById(id);
  input.checked = Boolean(state[key]);
  input.addEventListener("change", () => {
    state[key] = input.checked;
    save();
    calculate();
  });
});

function calculate() {
  const price = Number(document.getElementById("calc-price").value) || 0;
  const productCost = Number(document.getElementById("calc-cost").value) || 0;
  const fees = Number(document.getElementById("calc-fees").value) || 0;
  const taxRate = Number(document.getElementById("calc-taxes").value) || 0;
  const taxReserve = price * (taxRate / 100);
  const contribution = price - productCost - fees - taxReserve;
  const margin = price > 0 ? (contribution / price) * 100 : 0;

  document.getElementById("contribution").textContent = eur.format(contribution);
  document.getElementById("margin-result").textContent = `${margin.toFixed(1)}%`;
  document.getElementById("cac-result").textContent = eur.format(Math.max(0, contribution * 0.7));
  document.getElementById("metric-cac").textContent = eur.format(Math.max(0, contribution * 0.7));
  document.getElementById("breakeven-result").textContent = contribution > 0 ? Math.ceil(Number(state.product?.budget || 500) / contribution) : "--";

  document.getElementById("metric-margin").textContent = `${Number(state.product?.targetMargin || 30).toFixed(0)}%`;
  document.getElementById("metric-budget").textContent = eur.format(Number(state.product?.budget || 500));

  document.querySelector('[data-check="margin"]').classList.toggle("pass", margin >= Number(state.product?.targetMargin || 30));
  document.querySelector('[data-check="breakeven"]').classList.toggle("pass", contribution > 0);
  document.querySelector('[data-check="supplier"]').classList.toggle("pass", Boolean(state.supplierVerified));
  document.querySelector('[data-check="returns"]').classList.toggle("pass", Boolean(state.returnsDefined));
  document.querySelector('[data-check="claims"]').classList.toggle("pass", Boolean(state.claimsVerified));

  document.getElementById("check-supplier").checked = Boolean(state.supplierVerified);
  document.getElementById("check-returns").checked = Boolean(state.returnsDefined);
  document.getElementById("check-claims").checked = Boolean(state.claimsVerified);

  state.calculation = { price, productCost, fees, taxRate, contribution, margin };
  save();
  if (state.product) renderProductOutput();
}

function renderProductOutput() {
  const product = state.product;
  if (!product) return;

  const output = document.getElementById("product-output");
  const fees = product.price * 0.029 + 0.35;
  const taxReserve = product.price * 0.19;
  const contribution = product.price - product.cost - fees - taxReserve;
  const margin = product.price > 0 ? (contribution / product.price) * 100 : 0;
  const maxCac = contribution * 0.7;
  const estimatedOrders = maxCac > 0 ? Math.floor(product.budget / maxCac) : 0;
  const targetMet = margin >= product.targetMargin;
  const complianceMet = Boolean(state.supplierVerified && state.returnsDefined && state.claimsVerified);
  const readyToStart = targetMet && contribution > 0 && complianceMet;

  output.className = "output";
  output.innerHTML = `
    <strong>${escapeHtml(product.niche)}</strong>
    <span>Konkretes Problem: ${escapeHtml(product.problem)}</span>
    <ul>
      <li>Geschaetzte Deckungsspanne: ${margin.toFixed(1)}%</li>
      <li>Empfohlene CAC-Grenze: ${eur.format(maxCac)}</li>
      <li>Mit dem Testbudget moeglich: ca. ${estimatedOrders} Bestellungen</li>
      <li>Entscheidung: ${readyToStart ? "Klar zum begrenzten Test" : "Noch nicht starten - Go/No-Go-Kriterien erfuellen"}</li>
    </ul>
    <strong>Naechster Schritt</strong>
    <span>Zwei Angebote einholen, Muster bestellen und vor dem Ad-Test Versandzeit, Qualitaet und Rueckgabe schriftlich bestaetigen.</span>
  `;

  const exportButton = document.getElementById("export-report");
  exportButton.hidden = false;
  exportButton.classList.toggle("ready", readyToStart);
  document.getElementById("readiness-status").textContent = readyToStart ? "Go" : "No-Go";
  document.getElementById("readiness-status").classList.toggle("go", readyToStart);
}

["calc-price", "calc-cost", "calc-fees", "calc-taxes"].forEach((id) => {
  document.getElementById(id).addEventListener("input", calculate);
});

document.getElementById("product-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const product = Object.fromEntries(data.entries());
  product.budget = Number(product.budget);
  product.price = Number(product.price);
  product.cost = Number(product.cost);
  product.targetMargin = Number(product.targetMargin);

  state.product = product;
  save();

  const fees = product.price * 0.029 + 0.35;
  document.getElementById("calc-price").value = product.price;
  document.getElementById("calc-cost").value = product.cost;
  document.getElementById("calc-fees").value = fees.toFixed(2);
  document.getElementById("calc-taxes").value = "19";
  calculate();

  renderProductOutput();
  toast("Testplan erzeugt");
});

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

document.getElementById("reset-data").addEventListener("click", () => {
  if (window.confirm("Alle lokalen ProfitPilot-Daten zuruecksetzen?")) {
    localStorage.removeItem("profitpilot-state");
    location.reload();
  }
});

document.getElementById("export-report").addEventListener("click", () => {
  if (!state.product) {
    toast("Zuerst einen Produktbrief erzeugen");
    return;
  }

  try {
    const report = {
      exportedAt: new Date().toISOString(),
      product: state.product,
      calculation: state.calculation,
      compliance: {
        supplierVerified: Boolean(state.supplierVerified),
        returnsDefined: Boolean(state.returnsDefined),
        claimsVerified: Boolean(state.claimsVerified),
      },
      tasks: state.tasks || {},
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "profitpilot-brief.json";
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    toast("Brief exportiert");
  } catch (error) {
    console.error("ProfitPilot export failed", error);
    toast("Export fehlgeschlagen");
  }
});

if (state.product) {
  const form = document.getElementById("product-form");
  for (const [key, value] of Object.entries(state.product)) {
    if (form.elements[key]) form.elements[key].value = value;
  }
  document.getElementById("calc-price").value = state.product.price;
  document.getElementById("calc-cost").value = state.product.cost;
  document.getElementById("metric-budget").textContent = eur.format(state.product.budget);
  document.getElementById("metric-margin").textContent = `${state.product.targetMargin}%`;
}

calculate();
