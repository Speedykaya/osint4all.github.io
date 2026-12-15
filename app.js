let state = {};
try {
  const savedState = JSON.parse(localStorage.getItem("profitpilot-state") || "{}");
  if (savedState && typeof savedState === "object" && !Array.isArray(savedState)) state = savedState;
} catch {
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
    campaigns: "Kampagnen auswerten",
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
  const targetCac = Math.max(0, contribution * 0.7);
  document.getElementById("cac-result").textContent = eur.format(Math.max(0, contribution));
  document.getElementById("target-cac-result").textContent = eur.format(targetCac);
  document.getElementById("metric-cac").textContent = eur.format(Math.max(0, contribution));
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
  renderCampaigns();
}

function renderProductOutput() {
  const product = state.product;
  if (!product) return;

  const output = document.getElementById("product-output");
  const calculation = state.calculation || {};
  const contribution = Number(calculation.contribution) || 0;
  const margin = Number(calculation.margin) || 0;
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
      <li>Break-even CAC: ${eur.format(Math.max(0, contribution))}</li>
      <li>Konservatives CAC-Ziel: ${eur.format(maxCac)}</li>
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

function renderCampaigns() {
  const campaigns = Array.isArray(state.campaigns) ? state.campaigns : [];
  const totals = campaigns.reduce((sum, campaign) => ({
    spend: sum.spend + campaign.spend,
    clicks: sum.clicks + campaign.clicks,
    orders: sum.orders + campaign.orders,
    revenue: sum.revenue + campaign.revenue,
  }), { spend: 0, clicks: 0, orders: 0, revenue: 0 });
  const calculation = state.calculation || {};
  const allHaveEconomics = campaigns.length > 0 && campaigns.every((campaign) => campaign.economics);
  const estimatedProfit = allHaveEconomics
    ? campaigns.reduce((sum, campaign) => sum + campaign.revenue
      - campaign.orders * (campaign.economics.productCost + campaign.economics.feePerOrder)
      - campaign.revenue * campaign.economics.taxRate / 100
      - campaign.spend, 0)
    : null;
  const totalBreakEvenSpend = allHaveEconomics
    ? campaigns.reduce((sum, campaign) => sum + campaign.orders * campaign.economics.breakEvenCac, 0)
    : 0;
  const totalTargetSpend = totalBreakEvenSpend * 0.7;
  const weightedBreakEvenCac = totals.orders > 0 ? totalBreakEvenSpend / totals.orders : 0;
  const weightedTargetCac = totals.orders > 0 ? totalTargetSpend / totals.orders : 0;

  document.getElementById("campaign-cac").textContent = totals.orders > 0 ? eur.format(totals.spend / totals.orders) : "--";
  document.getElementById("campaign-conversion").textContent = totals.clicks > 0 ? `${(totals.orders / totals.clicks * 100).toFixed(2)}%` : "--";
  document.getElementById("campaign-roas").textContent = totals.spend > 0 ? `${(totals.revenue / totals.spend).toFixed(2)}x` : "--";
  document.getElementById("campaign-profit").textContent = estimatedProfit === null ? "--" : eur.format(estimatedProfit);

  const body = document.getElementById("campaign-history-body");
  body.replaceChildren();
  campaigns.slice().sort((a, b) => b.date.localeCompare(a.date)).forEach((campaign) => {
    const row = document.createElement("tr");
    const values = [
      campaign.date,
      eur.format(campaign.spend),
      String(campaign.clicks),
      String(campaign.orders),
      eur.format(campaign.revenue),
      campaign.orders > 0 ? eur.format(campaign.spend / campaign.orders) : "--",
      campaign.spend > 0 ? `${(campaign.revenue / campaign.spend).toFixed(2)}x` : "--",
    ];
    values.forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    });
    const actionCell = document.createElement("td");
    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-campaign";
    deleteButton.type = "button";
    deleteButton.dataset.campaignId = campaign.id;
    deleteButton.textContent = "Loeschen";
    deleteButton.setAttribute("aria-label", `Kampagnendaten vom ${campaign.date} loeschen`);
    actionCell.append(deleteButton);
    row.append(actionCell);
    body.append(row);
  });

  document.getElementById("campaign-empty").hidden = campaigns.length > 0;
  const decision = document.getElementById("campaign-decision");
  if (!campaigns.length) {
    decision.textContent = "Erfasse Kampagnendaten fuer eine Auswertung.";
  } else if (!allHaveEconomics || campaigns.some((campaign) => campaign.economics.breakEvenCac <= 0)) {
    decision.textContent = "Lege zuerst ein Produkt mit positivem Deckungsbeitrag an. Der Gewinn kann sonst nicht sinnvoll geschaetzt werden.";
  } else if (!totals.orders) {
    decision.textContent = "Noch keine Bestellungen erfasst. Nicht automatisch weiter skalieren; pruefe Zielgruppe, Angebot und Checkout.";
  } else {
    const cac = totals.spend / totals.orders;
    if (cac > weightedBreakEvenCac) {
      decision.textContent = "CAC liegt ueber dem Break-even. Werbeausgaben pausieren und Angebot oder Kampagne pruefen.";
    } else if (cac <= weightedTargetCac) {
      decision.textContent = "CAC liegt im konservativen Zielbereich. Erst nach ausreichenden Daten vorsichtig weiter testen.";
    } else {
      decision.textContent = "CAC ist unter Break-even, aber ueber dem Zielwert. Daten weiter beobachten und nicht aggressiv skalieren.";
    }
  }
}

document.getElementById("campaign-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;

  const data = new FormData(form);
  const campaign = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    date: String(data.get("date")),
    spend: Number(data.get("spend")),
    clicks: Number(data.get("clicks")),
    orders: Number(data.get("orders")),
    revenue: Number(data.get("revenue")),
    economics: state.product && state.calculation ? {
      productCost: Number(state.calculation.productCost),
      feePerOrder: Number(state.calculation.fees),
      taxRate: Number(state.calculation.taxRate),
      breakEvenCac: Number(state.calculation.contribution),
    } : null,
  };
  const error = document.getElementById("campaign-error");
  if (!Array.isArray(state.campaigns)) state.campaigns = [];
  if (![campaign.spend, campaign.clicks, campaign.orders, campaign.revenue].every(Number.isFinite)) {
    error.textContent = "Bitte pruefe Datum, Ausgaben, Klicks, Bestellungen und Umsatz.";
    error.hidden = false;
    return;
  }
  if (campaign.orders > 0 && campaign.revenue <= 0) {
    error.textContent = "Bei erfassten Bestellungen muss der Umsatz groesser als 0 sein.";
    error.hidden = false;
    return;
  }
  error.hidden = true;
  state.campaigns ||= [];
  state.campaigns.push(campaign);
  save();
  renderCampaigns();
  toast("Kampagnentag gespeichert");
});

document.getElementById("campaign-history-body").addEventListener("click", (event) => {
  const button = event.target.closest("[data-campaign-id]");
  if (!button) return;
  state.campaigns = (state.campaigns || []).filter((campaign) => campaign.id !== button.dataset.campaignId);
  save();
  renderCampaigns();
});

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
  if (![product.budget, product.price, product.cost, product.targetMargin].every(Number.isFinite)) {
    toast("Bitte pruefe alle Zahlenfelder.");
    return;
  }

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
  if (!state.product) return;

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
    campaigns: state.campaigns || [],
  };
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "profitpilot-brief.json";
  link.click();
  URL.revokeObjectURL(url);
  toast("Brief exportiert");
});

if (state.product) {
  const form = document.getElementById("product-form");
  for (const [key, value] of Object.entries(state.product)) {
    if (form.elements[key]) form.elements[key].value = value;
  }
  document.getElementById("calc-price").value = state.calculation?.price ?? state.product.price;
  document.getElementById("calc-cost").value = state.calculation?.productCost ?? state.product.cost;
  document.getElementById("metric-budget").textContent = eur.format(state.product.budget);
  document.getElementById("metric-margin").textContent = `${state.product.targetMargin}%`;
}

if (state.calculation) {
  document.getElementById("calc-price").value = state.calculation.price;
  document.getElementById("calc-cost").value = state.calculation.productCost;
  document.getElementById("calc-fees").value = state.calculation.fees;
  document.getElementById("calc-taxes").value = state.calculation.taxRate;
}

const today = new Date();
today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
document.getElementById("campaign-date").value = today.toISOString().slice(0, 10);
calculate();
renderCampaigns();
