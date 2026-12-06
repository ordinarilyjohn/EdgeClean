import { DEFAULT_SETTINGS, getDefaultPresetDomains, loadState, runCleanup } from "./cleaner.js";

const ALARM_NAME = "edgeclean_scheduled";

async function syncAlarm(schedule) {
  await chrome.alarms.clear(ALARM_NAME);
  if (schedule === "daily") {
    chrome.alarms.create(ALARM_NAME, { delayInMinutes: 60 * 24, periodInMinutes: 60 * 24 });
  } else if (schedule === "weekly") {
    chrome.alarms.create(ALARM_NAME, { delayInMinutes: 60 * 24 * 7, periodInMinutes: 60 * 24 * 7 });
  }
}

async function runScheduledCleanup() {
  const { customWhitelist, settings } = await loadState();
  const autoSettings = {
    ...DEFAULT_SETTINGS,
    cleanCookies: true,
    cleanStorage: true,
    cleanCache: Boolean(settings.autoIncludeCache),
    cleanHistory: Boolean(settings.autoIncludeHistory),
    cleanDownloads: false,
    cleanFormData: false,
    timeRange: "all"
  };
  await runCleanup({ customWhitelist, settings: autoSettings, dryRun: false });
}

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get(["whitelistInitialized", "customWhitelist", "settings"]);
  if (!stored.whitelistInitialized && (!stored.customWhitelist || stored.customWhitelist.length === 0)) {
    await chrome.storage.local.set({
      customWhitelist: getDefaultPresetDomains(),
      whitelistInitialized: true
    });
  }
  const settings = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
  await chrome.storage.local.set({ settings });
  await syncAlarm(settings.autoSchedule);
});

chrome.runtime.onStartup.addListener(async () => {
  const { settings } = await loadState();
  await syncAlarm(settings.autoSchedule);
  if (settings.autoSchedule === "startup") {
    await runScheduledCleanup();
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_NAME) {
    await runScheduledCleanup();
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === "SYNC_ALARM") {
    syncAlarm(msg.schedule)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});