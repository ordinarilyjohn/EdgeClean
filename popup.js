import { PRESET_CATEGORIES } from "./presets.js";
import {
  normalizeDomain,
  getEffectiveWhitelist,
  isKeptDomain,
  loadState,
  saveCustomWhitelist,
  saveEnabledPresets,
  saveSettings,
  inspectUnlistedDomains,
  runCleanup
} from "./cleaner.js";

let state = {
  customWhitelist: [],
  enabledPresets: {},
  settings: {},
  lastRun: null,
  stats: { totalCookiesDeleted: 0, totalHistoryDeleted: 0, totalRuns: 0 }
};
let currentTabDomain = "";
let lastInspectResult = null;
let saveTimer = null;

// DOM refs
const whitelistBadge = document.getElementById("whitelistBadge");
const inspectBadge = document.getElementById("inspectBadge");
const currentDomainEl = document.getElementById("currentDomain");
const toggleCurrentSiteBtn = document.getElementById("toggleCurrentSite");

const timeRangeEl = document.getElementById("timeRange");
const optCookies = document.getElementById("optCookies");
const optStorage = document.getElementById("optStorage");
const optHistory = document.getElementById("optHistory");
const optCache = document.getElementById("optCache");
const optDownloads = document.getElementById("optDownloads");
const optFormData = document.getElementById("optFormData");

const btnPreview = document.getElementById("btnPreview");
const btnClean = document.getElementById("btnClean");
const statusCard = document.getElementById("statusCard");
const statsFooter = document.getElementById("statsFooter");

const inspectSearch = document.getElementById("inspectSearch");
const inspectSummary = document.getElementById("inspectSummary");
const inspectList = document.getElementById("inspectList");
const btnRefreshInspect = document.getElementById("btnRefreshInspect");

const presetGrid = document.getElementById("presetGrid");
const presetCount = document.getElementById("presetCount");
const btnAddOpenTabs = document.getElementById("btnAddOpenTabs");
const quickAddInput = document.getElementById("quickAddInput");
const btnQuickAdd = document.getElementById("btnQuickAdd");
const whitelistEditor = document.getElementById("whitelistEditor");
const btnImport = document.getElementById("btnImport");
const btnExport = document.getElementById("btnExport");
const btnClearCustom = document.getElementById("btnClearCustom");
const importFile = document.getElementById("importFile");

const autoScheduleEl = document.getElementById("autoSchedule");
const autoSuboptions = document.getElementById("autoSuboptions");
const optAutoCache = document.getElementById("optAutoCache");
const optAutoHistory = document.getElementById("optAutoHistory");

// Tab Switching
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById("panel-" + btn.dataset.tab).classList.add("active");
    if (btn.dataset.tab === "inspect") refreshInspector();
  });
});

function effectiveList() {
  return getEffectiveWhitelist(state.customWhitelist, state.enabledPresets);
}

function renderPresets() {
  presetGrid.innerHTML = "";
  let activePresetDomains = 0;

  for (const [key, cat] of Object.entries(PRESET_CATEGORIES)) {
    const isOn = Boolean(state.enabledPresets[key]);
    if (isOn) activePresetDomains += cat.domains.length;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-chip" + (isOn ? " active" : "");
    btn.innerHTML = `
      <span style="display:flex;align-items:center;gap:6px;min-width:0;">
        <span class="chip-check">${isOn ? "✓" : "○"}</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${cat.label}</span>
      </span>
      <span class="chip-meta">${cat.domains.length}</span>
    `;
    btn.addEventListener("click", async () => {
      state.enabledPresets[key] = !state.enabledPresets[key];
      state.enabledPresets = await saveEnabledPresets(state.enabledPresets);
      renderWhitelistUI();
      refreshInspector();
    });
    presetGrid.appendChild(btn);
  }
  presetCount.textContent = `${activePresetDomains} sites`;
}

function renderWhitelistUI() {
  renderPresets();
  const total = effectiveList().length;
  whitelistBadge.textContent = `${total} protected`;
  whitelistEditor.value = state.customWhitelist.join("\n");
  updateCurrentSiteButton();
}

function renderSettingsUI() {
  const s = state.settings;
  timeRangeEl.value = s.timeRange;
  optCookies.checked = s.cleanCookies;
  optStorage.checked = s.cleanStorage;
  optHistory.checked = s.cleanHistory;
  optCache.checked = s.cleanCache;
  optDownloads.checked = s.cleanDownloads;
  optFormData.checked = s.cleanFormData;

  autoScheduleEl.value = s.autoSchedule;
  optAutoCache.checked = s.autoIncludeCache;
  optAutoHistory.checked = s.autoIncludeHistory;
  autoSuboptions.classList.toggle("disabled", s.autoSchedule === "off");
}

function renderStatsFooter() {
  const parts = [];
  if (state.stats && state.stats.totalRuns > 0) {
    parts.push(`Lifetime: ${state.stats.totalCookiesDeleted.toLocaleString()} cookies cleared`);
  }
  if (state.lastRun) {
    const dt = new Date(state.lastRun.timestamp);
    parts.push(`Last run: ${dt.toLocaleDateString()} ${dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
  }
  statsFooter.textContent = parts.join(" • ");
}

async function detectCurrentTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && (tab.url.startsWith("http://") || tab.url.startsWith("https://"))) {
      const u = new URL(tab.url);
      currentTabDomain = normalizeDomain(u.hostname);
      currentDomainEl.textContent = currentTabDomain;
      toggleCurrentSiteBtn.disabled = false;
    } else {
      currentTabDomain = "";
      currentDomainEl.textContent = "Edge system page";
      toggleCurrentSiteBtn.disabled = true;
    }
  } catch {
    currentDomainEl.textContent = "Unavailable";
    toggleCurrentSiteBtn.disabled = true;
  }
  updateCurrentSiteButton();
}

function updateCurrentSiteButton() {
  if (!currentTabDomain) {
    toggleCurrentSiteBtn.textContent = "Keep Site";
    toggleCurrentSiteBtn.className = "btn btn-subtle btn-sm";
    return;
  }
  const inCustom = isKeptDomain(currentTabDomain, state.customWhitelist);
  const inEffective = isKeptDomain(currentTabDomain, effectiveList());

  if (inCustom) {
    toggleCurrentSiteBtn.textContent = "✓ Protected";
    toggleCurrentSiteBtn.className = "btn btn-protected btn-sm";
    toggleCurrentSiteBtn.title = "Click to remove from My Custom Sites";
  } else if (inEffective) {
    toggleCurrentSiteBtn.textContent = "✓ Preset";
    toggleCurrentSiteBtn.className = "btn btn-protected btn-sm";
    toggleCurrentSiteBtn.title = "Protected by an enabled Popular Site Preset";
  } else {
    toggleCurrentSiteBtn.textContent = "+ Keep Site";
    toggleCurrentSiteBtn.className = "btn btn-subtle btn-sm";
    toggleCurrentSiteBtn.title = "Add to My Custom Sites";
  }
}

toggleCurrentSiteBtn.addEventListener("click", async () => {
  if (!currentTabDomain) return;
  const inCustom = isKeptDomain(currentTabDomain, state.customWhitelist);
  if (inCustom) {
    state.customWhitelist = await saveCustomWhitelist(
      state.customWhitelist.filter((d) => !(currentTabDomain === d || currentTabDomain.endsWith("." + d)))
    );
  } else if (!isKeptDomain(currentTabDomain, effectiveList())) {
    state.customWhitelist = await saveCustomWhitelist([currentTabDomain, ...state.customWhitelist]);
  }
  renderWhitelistUI();
  refreshInspector();
});

async function persistSettingsFromUI() {
  state.settings = await saveSettings({
    timeRange: timeRangeEl.value,
    cleanCookies: optCookies.checked,
    cleanStorage: optStorage.checked,
    cleanHistory: optHistory.checked,
    cleanCache: optCache.checked,
    cleanDownloads: optDownloads.checked,
    cleanFormData: optFormData.checked,
    autoSchedule: autoScheduleEl.value,
    autoIncludeCache: optAutoCache.checked,
    autoIncludeHistory: optAutoHistory.checked
  });
  autoSuboptions.classList.toggle("disabled", state.settings.autoSchedule === "off");
  chrome.runtime.sendMessage({ type: "SYNC_ALARM", schedule: state.settings.autoSchedule });
}

[
  timeRangeEl, optCookies, optStorage, optHistory, optCache,
  optDownloads, optFormData, autoScheduleEl, optAutoCache, optAutoHistory
].forEach((el) => el.addEventListener("change", persistSettingsFromUI));

function formatSummary(res) {
  const lines = [];
  lines.push(res.dryRun ? "Preview (nothing deleted yet):" : "Cleanup complete:");
  if (state.settings.cleanCookies) {
    lines.push(`• Cookies: ${res.dryRun ? "would delete" : "deleted"} ${res.deletedCookies} (keeping ${res.keptCookies})`);
  }
  if (state.settings.cleanStorage) {
    lines.push(`• Unlisted site storage: ${res.dryRun ? "will be cleared" : "cleared"}`);
  }
  if (state.settings.cleanHistory) {
    lines.push(`• Unlisted history entries: ${res.dryRun ? "would delete" : "deleted"} ${res.deletedHistory}`);
  }
  if (state.settings.cleanCache) {
    lines.push(`• Browser HTTP cache: ${res.dryRun ? "will be cleared" : "cleared"}`);
  }
  if (state.settings.cleanDownloads) {
    lines.push(`• Download log entries: ${res.dryRun ? "would clear" : "cleared"} ${res.deletedDownloads}`);
  }
  if (state.settings.cleanFormData) {
    lines.push(`• Autofill form data: ${res.dryRun ? "will be cleared" : "cleared"}`);
  }
  if (res.notes.length > 0) {
    lines.push(...res.notes.map((n) => "• Note: " + n));
  }
  return lines.join("\n");
}

async function handleAction(dryRun) {
  btnPreview.disabled = true;
  btnClean.disabled = true;
  statusCard.classList.remove("hidden");
  statusCard.textContent = dryRun ? "Scanning…" : "Cleaning…";

  try {
    const res = await runCleanup({
      customWhitelist: state.customWhitelist,
      enabledPresets: state.enabledPresets,
      settings: state.settings,
      dryRun
    });
    statusCard.textContent = formatSummary(res);
    if (!dryRun) {
      state.lastRun = res;
      if (res.stats) state.stats = res.stats;
      renderStatsFooter();
      refreshInspector();
    }
  } catch (err) {
    statusCard.textContent = "Error: " + err.message;
  } finally {
    btnPreview.disabled = false;
    btnClean.disabled = false;
  }
}

btnPreview.addEventListener("click", () => handleAction(true));
btnClean.addEventListener("click", () => handleAction(false));

// Domain Inspector
async function refreshInspector() {
  lastInspectResult = await inspectUnlistedDomains(effectiveList());
  inspectBadge.textContent = String(lastInspectResult.unlistedDomains.length);
  renderInspectorList();
}

function renderInspectorList() {
  if (!lastInspectResult) return;
  const q = inspectSearch.value.trim().toLowerCase();
  const filtered = lastInspectResult.unlistedDomains.filter((item) =>
    !q || item.domain.includes(q)
  );

  inspectSummary.textContent =
    `${lastInspectResult.unlistedDomains.length} unlisted domains (${lastInspectResult.unlistedCookies} cookies) • ${lastInspectResult.keptCookies} protected cookies`;

  inspectList.innerHTML = "";
  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = q
      ? "No unlisted domains match your filter."
      : "All clean! Every stored cookie belongs to your whitelist.";
    inspectList.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of filtered) {
    const row = document.createElement("div");
    row.className = "domain-row";

    const meta = document.createElement("div");
    meta.className = "domain-meta";

    const name = document.createElement("span");
    name.className = "domain-name";
    name.textContent = item.domain;

    const count = document.createElement("span");
    count.className = "domain-cookies";
    count.textContent = `${item.count} cookie${item.count === 1 ? "" : "s"}`;

    meta.append(name, count);

    const keepBtn = document.createElement("button");
    keepBtn.className = "btn btn-subtle btn-sm";
    keepBtn.textContent = "+ Keep";
    keepBtn.addEventListener("click", async () => {
      state.customWhitelist = await saveCustomWhitelist([item.domain, ...state.customWhitelist]);
      renderWhitelistUI();
      refreshInspector();
    });

    row.append(meta, keepBtn);
    frag.appendChild(row);
  }
  inspectList.appendChild(frag);
}

inspectSearch.addEventListener("input", renderInspectorList);
btnRefreshInspect.addEventListener("click", refreshInspector);

// Custom Whitelist Editor
whitelistEditor.addEventListener("input", () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const lines = whitelistEditor.value.split("\n");
    state.customWhitelist = await saveCustomWhitelist(lines);
    whitelistBadge.textContent = `${effectiveList().length} protected`;
    updateCurrentSiteButton();
    refreshInspector();
  }, 400);
});

async function addQuickDomain() {
  const d = normalizeDomain(quickAddInput.value);
  if (!d) return;
  state.customWhitelist = await saveCustomWhitelist([d, ...state.customWhitelist]);
  quickAddInput.value = "";
  renderWhitelistUI();
  refreshInspector();
}

btnQuickAdd.addEventListener("click", addQuickDomain);
quickAddInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") addQuickDomain();
});

btnAddOpenTabs.addEventListener("click", async () => {
  const tabs = await chrome.tabs.query({});
  const found = [];
  for (const tab of tabs) {
    if (tab.url && (tab.url.startsWith("http://") || tab.url.startsWith("https://"))) {
      try {
        const d = normalizeDomain(new URL(tab.url).hostname);
        if (d && !isKeptDomain(d, effectiveList())) {
          found.push(d);
        }
      } catch {
        // Ignore
      }
    }
  }
  if (found.length > 0) {
    state.customWhitelist = await saveCustomWhitelist([...found, ...state.customWhitelist]);
    renderWhitelistUI();
    refreshInspector();
  }
  const orig = btnAddOpenTabs.textContent;
  btnAddOpenTabs.textContent = found.length > 0 ? `Added ${found.length}!` : "All kept";
  setTimeout(() => { btnAddOpenTabs.textContent = orig; }, 1400);
});

btnExport.addEventListener("click", () => {
  const blob = new Blob([state.customWhitelist.join("\n") + "\n"], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "edgeclean-custom-whitelist.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

btnImport.addEventListener("click", () => importFile.click());
importFile.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const text = await file.text();
  const lines = text.split(/\r?\n/);
  state.customWhitelist = await saveCustomWhitelist([...state.customWhitelist, ...lines]);
  renderWhitelistUI();
  refreshInspector();
  importFile.value = "";
});

btnClearCustom.addEventListener("click", async () => {
  if (state.customWhitelist.length === 0) return;
  if (!confirm("Clear all domains from My Custom Sites? (Your enabled presets will remain active.)")) return;
  state.customWhitelist = await saveCustomWhitelist([]);
  renderWhitelistUI();
  refreshInspector();
});

// Initialize
(async function init() {
  state = await loadState();
  renderWhitelistUI();
  renderSettingsUI();
  renderStatsFooter();
  await Promise.all([detectCurrentTab(), refreshInspector()]);
})();
