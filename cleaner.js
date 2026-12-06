import { PRESET_CATEGORIES, DEFAULT_ENABLED_PRESETS } from "./presets.js";

export const DEFAULT_SETTINGS = {
  cleanCookies: true,
  cleanStorage: true,
  cleanHistory: false,
  cleanCache: false,
  cleanDownloads: false,
  cleanFormData: false,
  timeRange: "all", // "hour" | "day" | "week" | "all"
  autoSchedule: "off", // "off" | "startup" | "daily" | "weekly"
  autoIncludeCache: false,
  autoIncludeHistory: false
};

export const DEFAULT_STATS = {
  totalCookiesDeleted: 0,
  totalHistoryDeleted: 0,
  totalRuns: 0
};

export function normalizeDomain(input) {
  let s = (input || "").trim().toLowerCase();
  if (!s) return "";
  s = s.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/^\./, "");
  s = s.split("/")[0].split("?")[0].split("#")[0].split(":")[0];
  return s;
}

export function getEffectiveWhitelist(customWhitelist, enabledPresets) {
  const set = new Set();
  for (const [key, cat] of Object.entries(PRESET_CATEGORIES)) {
    if (enabledPresets && enabledPresets[key]) {
      for (const d of cat.domains) {
        set.add(normalizeDomain(d));
      }
    }
  }
  for (const d of customWhitelist || []) {
    const clean = normalizeDomain(d);
    if (clean) set.add(clean);
  }
  return Array.from(set);
}

export function isKeptDomain(hostname, effectiveKeepList) {
  const clean = normalizeDomain(hostname);
  if (!clean) return false;
  return effectiveKeepList.some((k) => clean === k || clean.endsWith("." + k));
}

export function getSinceTimestamp(timeRange) {
  const now = Date.now();
  switch (timeRange) {
    case "hour":
      return now - 60 * 60 * 1000;
    case "day":
      return now - 24 * 60 * 60 * 1000;
    case "week":
      return now - 7 * 24 * 60 * 60 * 1000;
    case "all":
    default:
      return 0;
  }
}

export async function loadState() {
  const stored = await chrome.storage.local.get([
    "customWhitelist",
    "enabledPresets",
    "settings",
    "lastRun",
    "stats"
  ]);
  const customWhitelist = Array.isArray(stored.customWhitelist) ? stored.customWhitelist : [];
  const enabledPresets = { ...DEFAULT_ENABLED_PRESETS, ...(stored.enabledPresets || {}) };
  const settings = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
  const stats = { ...DEFAULT_STATS, ...(stored.stats || {}) };
  return {
    customWhitelist,
    enabledPresets,
    settings,
    lastRun: stored.lastRun || null,
    stats
  };
}

export async function saveCustomWhitelist(list) {
  const cleaned = Array.from(new Set(list.map(normalizeDomain).filter(Boolean)));
  await chrome.storage.local.set({ customWhitelist: cleaned });
  return cleaned;
}

export async function saveEnabledPresets(enabledPresets) {
  const merged = { ...DEFAULT_ENABLED_PRESETS, ...enabledPresets };
  await chrome.storage.local.set({ enabledPresets: merged });
  return merged;
}

export async function saveSettings(settings) {
  const merged = { ...DEFAULT_SETTINGS, ...settings };
  await chrome.storage.local.set({ settings: merged });
  return merged;
}

export async function getAllCookiesSafe() {
  try {
    return await chrome.cookies.getAll({ partitionKey: {} });
  } catch {
    return await chrome.cookies.getAll({});
  }
}

function buildExcludeOrigins(keepList, keptCookies) {
  const origins = new Set();
  for (const d of keepList) {
    origins.add("https://" + d);
    origins.add("https://www." + d);
    origins.add("http://" + d);
    origins.add("http://www." + d);
  }
  for (const c of keptCookies) {
    const clean = c.domain.toLowerCase().replace(/^\./, "");
    origins.add("https://" + clean);
    origins.add("http://" + clean);
  }
  return Array.from(origins);
}

export async function inspectUnlistedDomains(effectiveKeepList) {
  const allCookies = await getAllCookiesSafe();
  const map = new Map();
  let keptCookies = 0;

  for (const cookie of allCookies) {
    const clean = cookie.domain.toLowerCase().replace(/^\./, "");
    if (isKeptDomain(clean, effectiveKeepList)) {
      keptCookies++;
    } else {
      map.set(clean, (map.get(clean) || 0) + 1);
    }
  }

  const unlisted = Array.from(map.entries())
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));

  return {
    totalCookies: allCookies.length,
    keptCookies,
    unlistedCookies: allCookies.length - keptCookies,
    unlistedDomains: unlisted
  };
}

export async function runCleanup({ customWhitelist, enabledPresets, settings, dryRun = false }) {
  const keepList = getEffectiveWhitelist(customWhitelist, enabledPresets);
  const since = getSinceTimestamp(settings.timeRange);

  const summary = {
    dryRun,
    timestamp: Date.now(),
    keptCookies: 0,
    deletedCookies: 0,
    storageCleared: false,
    deletedHistory: 0,
    cacheCleared: false,
    deletedDownloads: 0,
    formDataCleared: false,
    notes: []
  };

  const allCookies = await getAllCookiesSafe();
  const keptCookiesList = [];
  const cookiesToDelete = [];

  for (const cookie of allCookies) {
    if (isKeptDomain(cookie.domain, keepList)) {
      keptCookiesList.push(cookie);
    } else {
      cookiesToDelete.push(cookie);
    }
  }
  summary.keptCookies = keptCookiesList.length;

  let historyUrlsToDelete = [];
  if (settings.cleanHistory && chrome.history) {
    try {
      const items = await chrome.history.search({
        text: "",
        startTime: since,
        maxResults: 5000
      });
      for (const item of items) {
        if (!item.url) continue;
        try {
          const u = new URL(item.url);
          if ((u.protocol === "http:" || u.protocol === "https:") && !isKeptDomain(u.hostname, keepList)) {
            historyUrlsToDelete.push(item.url);
          }
        } catch {
          // Ignore non-standard URLs
        }
      }
    } catch (err) {
      summary.notes.push("History scan skipped: " + err.message);
    }
  }

  let downloadIdsToErase = [];
  if (settings.cleanDownloads && chrome.downloads) {
    try {
      const query = {};
      if (since > 0) query.startedAfter = new Date(since).toISOString();
      const items = await chrome.downloads.search(query);
      for (const item of items) {
        let keep = false;
        if (item.url) {
          try {
            const u = new URL(item.url);
            keep = isKeptDomain(u.hostname, keepList);
          } catch {
            keep = false;
          }
        }
        if (!keep || item.state === "interrupted") {
          downloadIdsToErase.push(item.id);
        }
      }
    } catch (err) {
      summary.notes.push("Downloads scan skipped: " + err.message);
    }
  }

  if (dryRun) {
    summary.deletedCookies = settings.cleanCookies ? cookiesToDelete.length : 0;
    summary.storageCleared = Boolean(settings.cleanStorage);
    summary.deletedHistory = historyUrlsToDelete.length;
    summary.cacheCleared = Boolean(settings.cleanCache);
    summary.deletedDownloads = downloadIdsToErase.length;
    summary.formDataCleared = Boolean(settings.cleanFormData);
    return summary;
  }

  // Batched cookie deletion
  if (settings.cleanCookies) {
    const batchSize = 50;
    for (let i = 0; i < cookiesToDelete.length; i += batchSize) {
      const batch = cookiesToDelete.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (cookie) => {
          const protocol = cookie.secure ? "https://" : "http://";
          const domain = cookie.domain.replace(/^\./, "");
          const url = protocol + domain + cookie.path;
          const details = { url, name: cookie.name, storeId: cookie.storeId };
          if (cookie.partitionKey) details.partitionKey = cookie.partitionKey;
          try {
            await chrome.cookies.remove(details);
            summary.deletedCookies++;
          } catch {
            // Skip protected browser cookies
          }
        })
      );
    }
  }

  // Unlisted site storage cleanup
  if (settings.cleanStorage && chrome.browsingData) {
    try {
      const excludeOrigins = buildExcludeOrigins(keepList, keptCookiesList);
      await chrome.browsingData.remove(
        { excludeOrigins },
        {
          localStorage: true,
          indexedDB: true,
          cacheStorage: true,
          serviceWorkers: true,
          fileSystems: true
        }
      );
      summary.storageCleared = true;
    } catch (err) {
      summary.notes.push("Site storage error: " + err.message);
    }
  }

  // Selective history cleanup
  if (settings.cleanHistory && historyUrlsToDelete.length > 0 && chrome.history) {
    const batchSize = 50;
    for (let i = 0; i < historyUrlsToDelete.length; i += batchSize) {
      const batch = historyUrlsToDelete.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (url) => {
          try {
            await chrome.history.deleteUrl({ url });
            summary.deletedHistory++;
          } catch {
            // Ignore
          }
        })
      );
    }
  }

  // Browser HTTP cache cleanup
  if (settings.cleanCache && chrome.browsingData) {
    try {
      await chrome.browsingData.removeCache({ since });
      summary.cacheCleared = true;
    } catch (err) {
      summary.notes.push("Cache error: " + err.message);
    }
  }

  // Download history log cleanup
  if (settings.cleanDownloads && downloadIdsToErase.length > 0 && chrome.downloads) {
    for (const id of downloadIdsToErase) {
      try {
        await chrome.downloads.erase({ id });
        summary.deletedDownloads++;
      } catch {
        // Ignore
      }
    }
  }

  // Autofill form data cleanup
  if (settings.cleanFormData && chrome.browsingData) {
    try {
      await chrome.browsingData.removeFormData({ since });
      summary.formDataCleared = true;
    } catch (err) {
      summary.notes.push("Form data error: " + err.message);
    }
  }

  // Update lifetime stats
  const stored = await chrome.storage.local.get(["stats"]);
  const prev = { ...DEFAULT_STATS, ...(stored.stats || {}) };
  const nextStats = {
    totalCookiesDeleted: prev.totalCookiesDeleted + summary.deletedCookies,
    totalHistoryDeleted: prev.totalHistoryDeleted + summary.deletedHistory,
    totalRuns: prev.totalRuns + 1
  };
  await chrome.storage.local.set({ lastRun: summary, stats: nextStats });
  summary.stats = nextStats;
  return summary;
}
