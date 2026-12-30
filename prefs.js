// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Oscar Parada

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class BallistaSmartProfilesPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();

        const page = new Adw.PreferencesPage({
            title: 'Ballista',
            icon_name: 'preferences-system-symbolic',
        });

        const group = new Adw.PreferencesGroup({
            title: 'Quick Settings',
            description: 'Configure how Ballista Smart Profiles appears in GNOME Shell',
        });

        const toggleRow = new Adw.SwitchRow({
            title: 'Show Ballista in Quick Settings',
            subtitle: 'Display a Quick Settings toggle pill to pause or resume Smart Profiles',
        });

        settings.bind(
            'show-quick-settings-toggle',
            toggleRow,
            'active',
            Gio.SettingsBindFlags.DEFAULT
        );

        group.add(toggleRow);
        page.add(group);
        window.add(page);
    }
}
