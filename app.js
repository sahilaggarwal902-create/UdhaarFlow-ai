const DEFAULT_STATE = {
  ledger: [
    { id: 1, customer: "Suresh", details: "Rashan (Atta + Dal)", cash: 600, udhaar: 400, time: "10:15 AM" },
    { id: 2, customer: "Priya", details: "Tel + Chini", cash: 420, udhaar: 0, time: "11:30 AM" },
    { id: 3, customer: "Vikram", details: "Chawal 5kg", cash: 250, udhaar: 150, time: "12:10 PM" }
  ],
  inventory: [
    { key: "atta", name: "Atta (Flour)", qty: 12, unit: "kg", lowAt: 5, max: 25 },
    { key: "chawal", name: "Chawal (Rice)", qty: 4, unit: "kg", lowAt: 6, max: 30 },
    { key: "chini", name: "Chini (Sugar)", qty: 7, unit: "pkt", lowAt: 4, max: 20 },
    { key: "tel", name: "Cooking Oil (Tel)", qty: 3, unit: "L", lowAt: 4, max: 15 },
    { key: "dal", name: "Toor Dal", qty: 9, unit: "kg", lowAt: 4, max: 20 }
  ],
  lastWhatsApp: "Namaste! UdhaarFlow AI Dashboard mein aapka swagat hai. Koi bhi voice command boliye aur auto-receipt yahan tayar ho jayegi."
};

let state = loadState();
let salesChart = null;
let splitChart = null;

function loadState() {
  try {
    const saved = localStorage.getItem("udhaarflow_dashboard_v2");
    return saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(DEFAULT_STATE));
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }
}

function saveState() {
  localStorage.setItem("udhaarflow_dashboard_v2", JSON.stringify(state));
}

// --- Navigation Tabs ---
const tabTitles = {
  overview: "Business Overview",
  khata: "Smart Khata Ledger",
  inventory: "Inventory Manager",
  whatsapp: "WhatsApp Auto-Studio"
};

window.switchTab = function (tabName) {
  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-view").forEach(sec => {
    sec.classList.toggle("active", sec.id === `tab-${tabName}`);
  });
  document.getElementById("pageTitle").textContent = tabTitles[tabName] || "Dashboard";
};

document.querySelectorAll(".nav-item").forEach(btn => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

// Date display
document.getElementById("todayDate").textContent = new Date().toLocaleDateString("en-IN", {
  weekday: "long", day: "numeric", month: "short", year: "numeric"
});

// --- STT (Speech-to-Text) ---
const micBtn = document.getElementById("micBtn");
const quickMicBtn = document.getElementById("quickMicBtn");
const statusDot = document.getElementById("statusDot");
const voiceStatus = document.getElementById("voiceStatus");
const liveTranscript = document.getElementById("liveTranscript");
const langSelect = document.getElementById("langSelect");

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let isListening = false;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.interimResults = true;
  recognition.continuous = false;

  recognition.onstart = () => {
    isListening = true;
    micBtn.classList.add("listening");
    statusDot.classList.add("listening");
    voiceStatus.textContent = "Listening... Boliye (Hindi / English) ya neeche demo try karo";
  };

  recognition.onresult = (e) => {
    let text = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      text += e.results[i][0].transcript;
    }
    liveTranscript.textContent = `"${text}"`;
    if (e.results[e.results.length - 1].isFinal) processVoiceCommand(text);
  };

  recognition.onerror = (e) => {
    showToast(`Mic error: ${e.error}. Demo chips use kar sakte ho.`);
    stopMicUI();
  };
  recognition.onend = () => stopMicUI();
}

function stopMicUI() {
  isListening = false;
  micBtn.classList.remove("listening");
  statusDot.classList.remove("listening");
  voiceStatus.textContent = "Ready — Mic dabao ya neeche se demo try karo";
}

function toggleMic() {
  if (!recognition) return showToast("Chrome ya Edge browser mein mic best chalta hai.");
  if (isListening) recognition.stop();
  else {
    recognition.lang = langSelect.value;
    recognition.start();
  }
}

micBtn.addEventListener("click", toggleMic);
quickMicBtn.addEventListener("click", toggleMic);

// --- TTS (Text-to-Speech) ---
function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = langSelect.value;
  utter.rate = 1.02;
  window.speechSynthesis.speak(utter);
}

// --- Voice-to-Action Parser ---
function processVoiceCommand(rawText) {
  const text = rawText.trim();
  if (!text) return;

  liveTranscript.textContent = `"${text}"`;
  const lower = text.toLowerCase();
  const numbers = (text.match(/\d+/g) || []).map(Number);

  let customer = "Walk-in Customer";
  const neMatch = text.match(/^([A-Za-z]+)\s+ne\b/i);
  if (neMatch) customer = capitalize(neMatch[1]);

  const isRestock = /\b(stock|add|restock|manga|aaya)\b/i.test(lower) && !/\budhaar\b/i.test(lower);
  const isUdhaarPayment = /\budhaar\b/i.test(lower) && /\b(jama|diya|paid|clear|wapas|chukta)\b/i.test(lower) && !/\bliya\b/i.test(lower);

  const tags = [];
  let summary = "";

  if (isRestock) {
    const qty = numbers[0] || 10;
    const item = state.inventory.find(i => lower.includes(i.key) || lower.includes(i.name.toLowerCase()));
    if (item) {
      item.qty += qty;
      summary = `Stock updated: +${qty} ${item.unit} ${item.name}`;
      tags.push("Intent: Restock", `${item.name}: ${item.qty} ${item.unit}`);
      state.lastWhatsApp = `📦 Stock Update: ${item.name} mein ${qty} ${item.unit} add hua. Total stock: ${item.qty} ${item.unit}.`;
      speak(`${item.name} mein ${qty} ${item.unit} stock add ho gaya hai.`);
    } else {
      summary = "Item match nahi hua (try atta, chawal, chini, tel, dal).";
      tags.push("Intent: Restock", "Not Found");
    }
  } else if (isUdhaarPayment) {
    const amount = numbers[0] || 0;
    const entry = state.ledger.find(e => e.customer.toLowerCase() === customer.toLowerCase() && e.udhaar > 0);
    if (entry && amount > 0) {
      const settled = Math.min(entry.udhaar, amount);
      entry.udhaar -= settled;
      entry.cash += settled;
      summary = `${customer} ka ₹${settled} udhaar jama hua!`;
      tags.push("Intent: Settlement", `Paid: ₹${settled}`, `Baki: ₹${entry.udhaar}`);
      state.lastWhatsApp = `Namaste ${customer} ji 🙏, aapke ₹${settled} jama ho gaye. Baki udhaar: ₹${entry.udhaar}. Dhanyavaad!`;
      speak(`${customer} ke ${settled} rupaye udhaar jama ho gaye.`);
    } else {
      state.ledger.unshift({ id: Date.now(), customer, details: "Udhaar Received", cash: amount, udhaar: 0, time: getTime() });
      summary = `${customer} se ₹${amount} jama record hua.`;
      tags.push("Intent: Payment", `Cash: ₹${amount}`);
      speak(`${customer} se ${amount} rupaye jama ho gaye.`);
    }
  } else {
    let cash = 0, udhaar = 0;
    const cashMatch = lower.match(/(\d+)\s*(rupaye|rs|₹)?\s*(cash|upi|diya|diye|online)/i);
    const udhaarMatch = lower.match(/(\d+)\s*(rupaye|rs|₹)?\s*(udhaar|udhar|baki|credit)/i);
    if (cashMatch) cash = Number(cashMatch[1]);
    if (udhaarMatch) udhaar = Number(udhaarMatch[1]);

    if (cash === 0 && udhaar === 0 && numbers.length > 0) {
      const amt = numbers[numbers.length - 1];
      if (lower.includes("udhaar") || lower.includes("udhar")) udhaar = amt;
      else cash = amt;
    }

    const deducted = [];
    state.inventory.forEach(item => {
      if (lower.includes(item.key)) {
        const qMatch = lower.match(new RegExp(`(\\d+)\\s*(kg|kilo|packet|pkt|l|litre)?\\s*${item.key}`, "i"));
        const used = qMatch ? Number(qMatch[1]) : 1;
        item.qty = Math.max(0, item.qty - used);
        deducted.push(`${used}${item.unit} ${item.name}`);
      }
    });

    const details = deducted.length ? deducted.join(", ") : "General Sale";
    state.ledger.unshift({ id: Date.now(), customer, details, cash, udhaar, time: getTime() });

    const total = cash + udhaar;
    summary = `${customer}: ₹${total} (Cash ₹${cash}, Udhaar ₹${udhaar})`;
    tags.push("Intent: Sale", `Customer: ${customer}`, `Total: ₹${total}`);
    if (deducted.length) tags.push(`Stock -: ${deducted.join(", ")}`);

    state.lastWhatsApp = udhaar > 0
      ? `Namaste ${customer} ji 🙏, aaj ka bill ₹${total} (${details}). Cash: ₹${cash}, Baki Udhaar: ₹${udhaar}. — UdhaarFlow`
      : `Namaste ${customer} ji 🙏, ₹${cash} (${details}) payment ke liye dhanyavaad! — UdhaarFlow`;

    speak(`${customer} ki ${total} rupaye ki entry ho gayi. ${cash} cash aur ${udhaar} udhaar.`);
  }

  document.getElementById("aiPipeline").classList.remove("hidden");
  document.getElementById("pipelineSummary").textContent = summary;
  document.getElementById("pipelineTags").innerHTML = tags.map(t => `<span class="tag">${t}</span>`).join("");

  saveState();
  renderAll();
  showToast("Dashboard live update ho gaya!");
}

// --- Charts Setup & Update ---
function renderCharts(totalCash, totalUdhaar) {
  const totalToday = totalCash + totalUdhaar;

  const salesCtx = document.getElementById("salesChart").getContext("2d");
  const splitCtx = document.getElementById("splitChart").getContext("2d");

  const weekData = [1450, 1820, 1390, 2100, 1760, 2350, totalToday];

  if (!salesChart) {
    salesChart = new Chart(salesCtx, {
      type: "bar",
      data: {
        labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Today"],
        datasets: [{
          label: "Daily Sales (₹)",
          data: weekData,
          backgroundColor: ["rgba(99,102,241,0.45)", "rgba(99,102,241,0.45)", "rgba(99,102,241,0.45)", "rgba(99,102,241,0.45)", "rgba(99,102,241,0.45)", "rgba(99,102,241,0.45)", "#22d3ee"],
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#94a3b8" }, grid: { display: false } },
          y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.06)" } }
        }
      }
    });
  } else {
    salesChart.data.datasets[0].data[6] = totalToday;
    salesChart.update();
  }

  if (!splitChart) {
    splitChart = new Chart(splitCtx, {
      type: "doughnut",
      data: {
        labels: ["Cash / UPI", "Pending Udhaar"],
        datasets: [{
          data: [totalCash, totalUdhaar],
          backgroundColor: ["#10b981", "#f59e0b"],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "68%",
        plugins: { legend: { position: "bottom", labels: { color: "#e2e8f0" } } }
      }
    });
  } else {
    splitChart.data.datasets[0].data = [totalCash, totalUdhaar];
    splitChart.update();
  }
}

// --- Master Render ---
function renderAll() {
  const totalCash = state.ledger.reduce((s, r) => s + r.cash, 0);
  const totalUdhaar = state.ledger.reduce((s, r) => s + r.udhaar, 0);
  const totalSales = totalCash + totalUdhaar;
  const pendingRows = state.ledger.filter(r => r.udhaar > 0);
  const lowItems = state.inventory.filter(i => i.qty <= i.lowAt);

  // KPIs & Sidebar Badges
  document.getElementById("kpiSales").textContent = `₹${totalSales.toLocaleString("en-IN")}`;
  document.getElementById("kpiCash").textContent = `₹${totalCash.toLocaleString("en-IN")}`;
  document.getElementById("kpiUdhaar").textContent = `₹${totalUdhaar.toLocaleString("en-IN")}`;
  document.getElementById("kpiLowStock").textContent = lowItems.length;
  document.getElementById("navUdhaarBadge").textContent = pendingRows.length;
  document.getElementById("navLowBadge").textContent = lowItems.length;

  // Charts
  renderCharts(totalCash, totalUdhaar);

  // Overview: Recent Activity
  document.getElementById("recentActivity").innerHTML = state.ledger.slice(0, 4).map(r => `
    <div class="activity-item">
      <div><strong>${r.customer}</strong> <span style="color:var(--muted)">• ${r.details}</span></div>
      <div>
        <span class="positive">₹${r.cash}</span>
        ${r.udhaar > 0 ? `<span class="text-warning"> (+₹${r.udhaar} udhaar)</span>` : ""}
      </div>
    </div>
  `).join("");

  // Overview: Low Stock Radar
  document.getElementById("lowStockRadar").innerHTML = lowItems.length
    ? lowItems.map(i => `
        <div class="activity-item">
          <div><strong>${i.name}</strong> <span class="text-danger">(${i.qty} ${i.unit} left)</span></div>
          <button class="mini-btn green" onclick="quickRestock('${i.key}', 10)">+10 Restock</button>
        </div>
      `).join("")
    : `<div class="activity-item"><span class="positive">✓ Saara stock full hai!</span></div>`;

  // Khata Table (with Search & Filter)
  const search = document.getElementById("khataSearch").value.toLowerCase();
  const filter = document.getElementById("khataFilter").value;
  const filtered = state.ledger.filter(r => {
    const matchText = r.customer.toLowerCase().includes(search) || r.details.toLowerCase().includes(search);
    if (filter === "udhaar") return matchText && r.udhaar > 0;
    if (filter === "paid") return matchText && r.udhaar === 0;
    return matchText;
  });

  document.getElementById("ledgerCount").textContent = `${filtered.length} entries`;
  document.getElementById("ledgerBody").innerHTML = filtered.map(r => `
    <tr>
      <td><strong>${r.customer}</strong><br><small style="color:var(--muted)">${r.time}</small></td>
      <td>${r.details}</td>
      <td class="positive">₹${r.cash}</td>
      <td class="${r.udhaar > 0 ? "text-warning" : ""}">₹${r.udhaar}</td>
      <td style="display:flex;gap:6px;flex-wrap:wrap;">
        ${r.udhaar > 0 ? `
          <button class="mini-btn green" onclick="settleRow(${r.id})">✓ Paid</button>
          <button class="mini-btn" onclick="draftReminder('${r.customer}', ${r.udhaar})">💬 Remind</button>
        ` : `<span class="positive" style="font-size:0.78rem;">Settled</span>`}
      </td>
    </tr>
  `).join("");

  // Inventory Grid
  document.getElementById("inventoryGrid").innerHTML = state.inventory.map(item => {
    const isLow = item.qty <= item.lowAt;
    const pct = Math.min(100, Math.round((item.qty / (item.max || 25)) * 100));
    return `
      <div class="inv-card ${isLow ? "low" : ""}">
        <div class="inv-top">
          <strong>${item.name}</strong>
          <span class="${isLow ? "text-danger" : "positive"}" style="font-weight:700;font-size:0.85rem;">
            ${item.qty} ${item.unit}
          </span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${isLow ? "low" : ""}" style="width:${pct}%"></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <small style="color:var(--muted)">${isLow ? "⚠️ Low Stock" : "In Stock"}</small>
          <button class="mini-btn green" onclick="quickRestock('${item.key}', 5)">+5 Add</button>
        </div>
      </div>
    `;
  }).join("");

  // WhatsApp Studio
  document.getElementById("waPreview").value = state.lastWhatsApp;
  document.getElementById("pendingCustomersList").innerHTML = pendingRows.length
    ? pendingRows.map(r => `
        <div class="activity-item">
          <div><strong>${r.customer}</strong> <span class="text-warning">• ₹${r.udhaar} pending</span></div>
          <button class="mini-btn" onclick="draftReminder('${r.customer}', ${r.udhaar})">Draft Reminder</button>
        </div>
      `).join("")
    : `<div class="activity-item"><span class="positive">✓ Kisi ka udhaar pending nahi hai!</span></div>`;
}

// --- Interactive Actions ---
window.settleRow = function (id) {
  const row = state.ledger.find(r => r.id === id);
  if (!row) return;
  row.cash += row.udhaar;
  row.udhaar = 0;
  saveState();
  renderAll();
  showToast(`${row.customer} ka udhaar settle ho gaya!`);
};

window.quickRestock = function (key, qty) {
  const item = state.inventory.find(i => i.key === key);
  if (!item) return;
  item.qty += qty;
  saveState();
  renderAll();
  showToast(`${item.name} mein +${qty} ${item.unit} add ho gaya!`);
};

window.draftReminder = function (customer, amount) {
  state.lastWhatsApp = `Namaste ${customer} ji 🙏, friendly reminder: aapka ₹${amount} ka udhaar pending hai. Suvidha anusar UPI ya cash jama kar dijiyega. Dhanyavaad! — Gupta Kirana Store`;
  saveState();
  renderAll();
  switchTab("whatsapp");
  showToast(`${customer} ke liye WhatsApp reminder ready hai!`);
};

// --- Event Listeners ---
document.getElementById("processBtn").addEventListener("click", () => {
  const input = document.getElementById("manualInput");
  processVoiceCommand(input.value);
  input.value = "";
});

document.getElementById("manualInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    processVoiceCommand(e.target.value);
    e.target.value = "";
  }
});

document.querySelectorAll(".chip").forEach(chip => {
  chip.addEventListener("click", () => processVoiceCommand(chip.dataset.cmd));
});

document.getElementById("khataSearch").addEventListener("input", renderAll);
document.getElementById("khataFilter").addEventListener("change", renderAll);

document.getElementById("addItemBtn").addEventListener("click", () => {
  const nameEl = document.getElementById("newItemName");
  const qtyEl = document.getElementById("newItemQty");
  const name = nameEl.value.trim();
  const qty = Number(qtyEl.value) || 10;
  if (!name) return showToast("Item ka naam likho!");
  state.inventory.push({ key: name.toLowerCase().split(" ")[0], name, qty, unit: "pcs", lowAt: 4, max: 30 });
  nameEl.value = "";
  qtyEl.value = "";
  saveState();
  renderAll();
  showToast(`${name} inventory mein add ho gaya!`);
});

document.getElementById("briefingBtn").addEventListener("click", () => {
  const cash = state.ledger.reduce((s, r) => s + r.cash, 0);
  const udhaar = state.ledger.reduce((s, r) => s + r.udhaar, 0);
  const low = state.inventory.filter(i => i.qty <= i.lowAt).map(i => i.name).join(" aur ");
  speak(`Aaj ki total sale ${cash + udhaar} rupaye hai, jismein ${cash} cash aur ${udhaar} udhaar hai. ${low ? `Low stock alert: ${low}.` : "Saara stock theek hai."}`);
  showToast("🔊 Playing AI Voice Briefing...");
});

document.getElementById("copyWaBtn").addEventListener("click", () => {
  navigator.clipboard.writeText(document.getElementById("waPreview").value);
  showToast("WhatsApp message copied!");
});

document.getElementById("sendWaBtn").addEventListener("click", () => {
  const text = document.getElementById("waPreview").value;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
});

document.getElementById("resetBtn").addEventListener("click", () => {
  state = JSON.parse(JSON.stringify(DEFAULT_STATE));
  saveState();
  document.getElementById("aiPipeline").classList.add("hidden");
  renderAll();
  showToast("Dashboard demo data reset ho gaya!");
});

function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }
function getTime() { return new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }); }

function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2500);
}

renderAll();