# Ballista Smart Profiles — GNOME Shell Extension

Official companion GNOME Shell extension (`ballista@oparada1988.github.io`) for **Ballista**, providing read-only focused window tracking over D-Bus and an optional GNOME Quick Settings toggle pill for Smart Profiles.

## Features
- **Read-Only Window Focus Tracking:** Exposes `GetFocusedWindow()`, `ListOpenWindows()`, and `FocusChanged` signals over `io.github.oparada1988.Ballista.WindowFocus` at `/io/github/oparada1988/Ballista/WindowFocus` on `org.gnome.Shell`.
- **Optional Quick Settings Pill:** Adds a native `Ballista` toggle in GNOME Quick Settings (matching your GNOME accent color) to quickly pause/resume Smart Profiles, with a setting to hide or show the tile at any time.
- **Zero Top-Bar Clutter:** Does not add extra panel tray icons.
- **GNOME 45 – 50 Compatible:** Written in clean ESM with full signal, indicator, and D-Bus cleanup in `disable()`.

## Local Packaging & Testing

```bash
# Pack the distributable bundle (automatically compiles GSettings schema)
gnome-extensions pack --force \
  --extra-source=icons \
  --schema=schemas/org.gnome.shell.extensions.ballista.gschema.xml \
  .

# Install locally
gnome-extensions install --force ballista@oparada1988.github.io.shell-extension.zip

# On GNOME Wayland, log out and back in once so GNOME Shell discovers the new folder, then enable:
gnome-extensions enable ballista@oparada1988.github.io
```

## License
GNU General Public License v3.0 or later (`GPL-3.0-or-later`). Copyright (C) 2026 Oscar Parada.
