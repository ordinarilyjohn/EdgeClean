# EdgeClean

A simple whitelist-based cookie and site data cleaner for Microsoft Edge.

I built this because clearing all browser data logs you out of everything, and deleting junk sites one by one in Edge Settings takes forever. EdgeClean lets you keep a list of sites you actually use and wipe everything else in one click.

*Status: Work in progress (Manifest V3)*

## What it does
- **Whitelist cleaning:** Keeps cookies and site data for your saved domains (including subdomains) and clears the rest.
- **Clears leftover storage:** Removes `localStorage`, `IndexedDB`, Cache Storage, and Service Workers for unlisted sites so they actually disappear from Edge's "All cookies and site data" list.
- **Optional extras:** Toggle selective browsing history (unlisted sites only), HTTP cache, download history log (doesn't touch files on your PC), and autofill form data.
- **Domain Inspector:** See which unlisted sites currently have cookies stored and add any of them to your keep list before cleaning.
- **Quick keep:** One button to add or remove the tab you're currently on.
- **Auto-clean:** Optional startup, daily, or weekly cleanup using Manifest V3 alarms (doesn't run in the background when idle).

## Privacy
Everything runs locally in your browser. There is no server, no tracking, and no data leaves your computer. Your whitelist and settings are saved locally using `chrome.storage.local` and can be exported to a `.txt` file.

See [PRIVACY.md](PRIVACY.md) for details.

## Install
Public preview build coming soon.

## License
MIT License. See [LICENSE](LICENSE).
