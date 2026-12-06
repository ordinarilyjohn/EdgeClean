# Privacy Policy

*Effective Date: December 6, 2026*

EdgeClean does not collect, store, transmit, or share any personal data or browsing information. All operations run 100% locally inside Microsoft Edge with zero external network requests.

## Permissions
EdgeClean requests only the browser permissions required to perform user-selected cleanup actions:
- **`cookies` & `<all_urls>`:** Inspects stored cookies against your whitelist and removes cookies belonging to unlisted domains.
- **`browsingData`:** Clears unlisted site storage (`localStorage`, `IndexedDB`, Cache Storage, Service Workers, FileSystems), HTTP cache, and autofill form data when enabled.
- **`history`:** Deletes browsing history entries for unlisted domains when selective history cleaning is enabled.
- **`downloads`:** Removes unlisted or interrupted entries from Edge's download log when enabled. Files saved on your device are never modified or deleted.
- **`tabs`:** Reads the active tab's domain solely to power the "Keep Site" button.
- **`storage`:** Saves your whitelist and settings locally on your device.
- **`alarms`:** Triggers optional scheduled cleanups (startup, daily, or weekly).

## Contact
For questions or privacy inquiries, please open an issue in the [EdgeClean GitHub repository](https://github.com/ordinarilyjohn/EdgeClean/issues).
