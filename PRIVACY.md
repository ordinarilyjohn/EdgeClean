# Privacy Policy for EdgeClean

**Effective Date:** December 6, 2026

EdgeClean is built with a strict privacy-first architecture. **EdgeClean does not collect, store, transmit, or sell any personal data or browsing information.**

## 1. Local-Only Processing
All cookie inspection, site data removal, history filtering, and whitelist management happen **100% locally** on your device inside Microsoft Edge. EdgeClean makes zero external network requests and uses no analytics, telemetry, or third-party tracking.

## 2. How Permissions Are Used
EdgeClean requests only the browser permissions required for its user-controlled features:
* **`cookies` & `<all_urls>`:** Inspects stored cookies against your whitelist and deletes cookies belonging to unlisted domains.
* **`browsingData`:** Clears unlisted site storage (`localStorage`, `IndexedDB`, Cache Storage, Service Workers, FileSystems), HTTP cache, and autofill form data when enabled.
* **`history`:** Deletes browsing history entries for unlisted domains only when Selective Browsing History is enabled.
* **`downloads`:** Removes unlisted or interrupted entries from Edge's download log when enabled (never deletes files stored on your computer).
* **`tabs`:** Reads the active tab's domain solely to power the one-click "Keep Site" button.
* **`storage`:** Saves your custom whitelist and toggle preferences locally on your device.
* **`alarms`:** Triggers optional scheduled cleanups (startup, daily, or weekly).

## 3. Data Sharing
EdgeClean does not share any data with third parties because no data ever leaves your browser.

## 4. Contact
If you have questions about this privacy policy, please open an issue in the [EdgeClean GitHub repository](https://github.com/ordinarilyjohn/EdgeClean/issues).
