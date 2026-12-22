# Automatic time tracking (GNOME)

Turn on **Track what I use** in the time log menu, then log out and back in once so GNOME loads the recorder.

- A small GNOME Shell extension notes the focused app and window title every 5 seconds. It skips time when you have been idle for 3 minutes (unless a video is playing) and while the screen is locked.
- Records stay in `~/.local/share/before11/activity/`, one file per day. Nothing tracked is synced. Delete a file to forget that day.
- Titles of private windows are dropped where the title says it is private.

## Telling Shorts apart

A window title does not say whether a YouTube tab is a Short. Install [Violentmonkey](https://violentmonkey.github.io/) in your browser, then add `shorts-tag.user.js` from this folder. Without it, Shorts count as normal videos.
