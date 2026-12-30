// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Oscar Parada

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as QuickSettings from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const DBUS_OBJECT_PATH = '/io/github/oparada1988/Ballista/WindowFocus';

const DBUS_INTERFACE_XML = `
<node>
  <interface name="io.github.oparada1988.Ballista.WindowFocus">
    <method name="GetFocusedWindow">
      <arg type="s" direction="out" name="wm_class"/>
      <arg type="s" direction="out" name="title"/>
      <arg type="s" direction="out" name="app_id"/>
    </method>
    <method name="ListOpenWindows">
      <arg type="a(sss)" direction="out" name="windows"/>
    </method>
    <method name="GetQuickToggleState">
      <arg type="b" direction="out" name="visible"/>
      <arg type="b" direction="out" name="checked"/>
    </method>
    <method name="SetQuickToggleState">
      <arg type="b" direction="in" name="active"/>
      <arg type="s" direction="in" name="subtitle"/>
    </method>
    <method name="SetShowQuickToggle">
      <arg type="b" direction="in" name="visible"/>
    </method>
    <signal name="FocusChanged">
      <arg type="s" name="wm_class"/>
      <arg type="s" name="title"/>
      <arg type="s" name="app_id"/>
    </signal>
    <signal name="QuickToggleToggled">
      <arg type="b" name="enabled"/>
    </signal>
    <signal name="ShowQuickToggleChanged">
      <arg type="b" name="visible"/>
    </signal>
  </interface>
</node>`;

const BallistaQuickToggle = GObject.registerClass(
class BallistaQuickToggle extends QuickSettings.QuickToggle {
    constructor(iconPath, initialChecked, initialSubtitle) {
        super({
            title: 'Ballista',
            subtitle: initialSubtitle || 'Offline',
            gicon: Gio.icon_new_for_string(iconPath),
            toggleMode: true,
        });
        this.checked = initialChecked;
    }
});

const BallistaIndicator = GObject.registerClass(
class BallistaIndicator extends QuickSettings.SystemIndicator {
    constructor(toggle) {
        super();
        this.quickSettingsItems.push(toggle);
    }
});

export default class BallistaSmartProfilesExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._windowTracker = Shell.WindowTracker.get_default();
        this._dbusImpl = null;
        this._focusSignalId = 0;
        this._trackedWindow = null;
        this._wmClassSignalId = 0;
        this._settingsSignalId = 0;
        this._indicator = null;
        this._toggle = null;
        this._toggleClickSignalId = 0;
        this._syncingFromDbus = false;
        this._toggleChecked = false;
        this._toggleSubtitle = 'Offline';
        this._lastFocusKey = null;

        this._dbusImpl = Gio.DBusExportedObject.wrapJSObject(DBUS_INTERFACE_XML, this);
        this._dbusImpl.export(Gio.DBus.session, DBUS_OBJECT_PATH);

        this._focusSignalId = global.display.connect(
            'notify::focus-window',
            () => this._onFocusWindowChanged()
        );

        this._settingsSignalId = this._settings.connect(
            'changed::show-quick-settings-toggle',
            () => this._syncQuickToggleVisibility()
        );

        this._syncQuickToggleVisibility();
        this._onFocusWindowChanged();
    }

    disable() {
        if (this._focusSignalId) {
            global.display.disconnect(this._focusSignalId);
            this._focusSignalId = 0;
        }

        this._disconnectTrackedWindow();

        if (this._settings && this._settingsSignalId) {
            this._settings.disconnect(this._settingsSignalId);
            this._settingsSignalId = 0;
        }

        this._destroyQuickToggle();

        if (this._dbusImpl) {
            this._dbusImpl.unexport();
            this._dbusImpl = null;
        }

        this._settings = null;
        this._windowTracker = null;
        this._lastFocusKey = null;
    }

    _disconnectTrackedWindow() {
        if (this._trackedWindow && this._wmClassSignalId) {
            this._trackedWindow.disconnect(this._wmClassSignalId);
        }
        this._trackedWindow = null;
        this._wmClassSignalId = 0;
    }

    _extractWindowInfo(win) {
        if (!win)
            return ['', '', ''];

        const wmClass = win.get_wm_class() ?? '';
        const title = win.get_title() ?? '';
        let appId = '';
        if (this._windowTracker) {
            const app = this._windowTracker.get_window_app(win);
            if (app)
                appId = app.get_id() ?? '';
        }
        return [wmClass, title, appId];
    }

    _emitFocusIfChanged(win) {
        if (!this._dbusImpl)
            return;

        const [wmClass, title, appId] = this._extractWindowInfo(win);
        const focusKey = `${wmClass}\0${appId}`;
        if (focusKey === this._lastFocusKey)
            return;

        this._lastFocusKey = focusKey;
        this._dbusImpl.emit_signal(
            'FocusChanged',
            new GLib.Variant('(sss)', [wmClass, title, appId])
        );
    }

    _onFocusWindowChanged() {
        this._disconnectTrackedWindow();

        const win = global.display.focus_window;
        if (win) {
            this._trackedWindow = win;
            this._wmClassSignalId = win.connect('notify::wm-class', () => {
                if (this._trackedWindow === global.display.focus_window)
                    this._emitFocusIfChanged(this._trackedWindow);
            });
        }

        this._emitFocusIfChanged(win);
    }

    _destroyQuickToggle() {
        if (this._toggle && this._toggleClickSignalId) {
            this._toggle.disconnect(this._toggleClickSignalId);
            this._toggleClickSignalId = 0;
        }
        if (this._indicator) {
            this._indicator.quickSettingsItems.forEach(item => item.destroy());
            this._indicator.destroy();
            this._indicator = null;
        }
        this._toggle = null;
    }

    _syncQuickToggleVisibility() {
        const visible = this._settings
            ? this._settings.get_boolean('show-quick-settings-toggle')
            : false;

        if (visible && !this._indicator) {
            const iconPath = `${this.path}/icons/ballista-symbolic.svg`;
            this._toggle = new BallistaQuickToggle(
                iconPath,
                this._toggleChecked,
                this._toggleSubtitle
            );
            this._toggleClickSignalId = this._toggle.connect('clicked', () => {
                if (this._syncingFromDbus)
                    return;

                this._toggleChecked = this._toggle.checked;
                this._toggleSubtitle = this._toggleChecked ? 'Smart Profiles' : 'Paused';
                this._toggle.subtitle = this._toggleSubtitle;

                if (this._dbusImpl) {
                    this._dbusImpl.emit_signal(
                        'QuickToggleToggled',
                        new GLib.Variant('(b)', [this._toggleChecked])
                    );
                }
            });

            this._indicator = new BallistaIndicator(this._toggle);
            Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
        } else if (!visible && this._indicator) {
            this._destroyQuickToggle();
        }

        if (this._dbusImpl) {
            this._dbusImpl.emit_signal(
                'ShowQuickToggleChanged',
                new GLib.Variant('(b)', [visible])
            );
        }
    }

    // ---- D-Bus Exported Methods ----

    GetFocusedWindow() {
        return this._extractWindowInfo(global.display.focus_window);
    }

    ListOpenWindows() {
        const actors = global.get_window_actors();
        const result = [];
        for (const actor of actors) {
            const win = actor.meta_window;
            if (!win || win.is_skip_taskbar())
                continue;
            if (win.get_window_type() !== Meta.WindowType.NORMAL)
                continue;

            const [wmClass, title, appId] = this._extractWindowInfo(win);
            if (!wmClass && !appId && !title)
                continue;
            result.push([wmClass, title, appId]);
        }
        return result;
    }

    GetQuickToggleState() {
        const visible = this._settings
            ? this._settings.get_boolean('show-quick-settings-toggle')
            : false;
        return [visible, this._toggleChecked];
    }

    SetQuickToggleState(active, subtitle) {
        this._toggleChecked = Boolean(active);
        this._toggleSubtitle = subtitle || (this._toggleChecked ? 'Smart Profiles' : 'Paused');

        if (this._toggle) {
            this._syncingFromDbus = true;
            try {
                this._toggle.checked = this._toggleChecked;
                this._toggle.subtitle = this._toggleSubtitle;
            } finally {
                this._syncingFromDbus = false;
            }
        }
    }

    SetShowQuickToggle(visible) {
        if (this._settings)
            this._settings.set_boolean('show-quick-settings-toggle', Boolean(visible));
    }
}
