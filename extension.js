import St from 'gi://St';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

export default class DockerStatusExtension extends Extension {
    enable() {
        this._indicator = new PanelMenu.Button(0.0, 'DockerStatus');

        // Load the symbolic Docker icon from this extension’s directory
        const iconFile = this.dir.get_child('docker-symbolic.svg');
        this._icon = new St.Icon({
            gicon: Gio.icon_new_for_string(iconFile.get_path()),
            style_class: 'system-status-icon',
        });

        this._indicator.add_child(this._icon);
        Main.panel.addToStatusArea('docker-status', this._indicator);
        this._icon.hide();

        // Run an immediate check, then schedule periodic checks
        this._checkContainers();
        this._checkInterval = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT,
            60, // every 60 seconds
            () => (this._checkContainers(), GLib.SOURCE_CONTINUE)
        );
    }

    disable() {
        if (this._checkInterval) {
            GLib.Source.remove(this._checkInterval);
            this._checkInterval = null;
        }
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
    }

    _checkContainers() {
        try {
            const [ok, stdout] = GLib.spawn_command_line_sync('docker ps -q');
            if (!ok) return;
            const running = stdout.toString().trim();
            if (running.length > 0) {
                this._icon.show();
                const count = running.split('\n').filter(Boolean).length;
                this._indicator.set_tooltip_text(`Docker containers running: ${count}`);
            } else {
                this._icon.hide();
            }
        } catch (e) {
            logError(e);
        }
    }
}
