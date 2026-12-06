# EdgeClean

A lightweight, whitelist-based storage and privacy cleaner for Microsoft Edge.

One-off websites quietly leave behind megabytes of unused cache, `IndexedDB`, `localStorage`, and tracking cookies. Built-in browser tools force a choice between wiping all browsing data—signing you out of every account—or deleting sites one by one in Settings. EdgeClean provides a practical middle ground: define the sites you actually use and clear everything else in one click.

*Status: Public preview / in development (Manifest V3)*

## Features
- **Whitelist-based cleaning:** Preserves cookies and site data for protected domains (including subdomains) while clearing unlisted sites.
- **Storage & tracker removal:** Clears regular and partitioned (CHIPS) cookies along with `localStorage`, `IndexedDB`, Cache Storage, and Service Workers so unlisted sites are removed from Edge's site data list.
- **Optional cleanup targets:** Independently toggle selective browsing history (unlisted domains only), HTTP cache, download history log (files on disk are never deleted), and autofill form data, with a configurable time range.
- **Domain Inspector:** Review unlisted domains currently storing cookies and promote any of them to the whitelist before cleaning.
- **Quick keep:** Protect or unprotect the active tab directly from the toolbar popup.
- **Scheduled auto-clean:** Optional startup, daily, or weekly cleanups powered by Manifest V3 alarms, keeping idle background usage at zero.

## Privacy
EdgeClean runs 100% locally inside Microsoft Edge. There are no external servers, no analytics, and no telemetry. Whitelists and preferences are stored locally via `chrome.storage.local` and support `.txt` import and export.

For full details, see [PRIVACY.md](PRIVACY.md).

## Installation
Public preview build coming soon.

## License
Distributed under the MIT License. See [LICENSE](LICENSE) for details.
