import St from 'gi://St';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

// Ensure communicate_utf8_async is Promise-based
Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');

export default class DockerStatusExtension extends Extension {
    enable() {
        this._indicator = new PanelMenu.Button(0.0, 'DockerStatus');
        this._indicator.clear_actions(); // fix for GNOME 50+ ClutterClickGesture consuming events

        const iconsDir = this.dir.get_child('icons');
        const kubernetesIconPath = iconsDir.get_child('kubernetes-icon-white.svg').get_path();
        const dockerIconPath = iconsDir.get_child('docker-symbolic.svg').get_path();
        const unavailableIconPath = iconsDir.get_child('unavailable-symbolic.svg').get_path();
        this._kubernetesIcon = Gio.icon_new_for_string(kubernetesIconPath);
        this._dockerIcon = Gio.icon_new_for_string(dockerIconPath);
        this._unavailableIcon = Gio.icon_new_for_string(unavailableIconPath);

        this._icon = new St.Icon({
            gicon: this._dockerIcon,
            style_class: 'system-status-icon',
        });

        this._indicator.add_child(this._icon);
        Main.panel.addToStatusArea('docker-status', this._indicator);
        this._indicator.hide();

        // Initial check and periodic refresh
        this._checkContainers();
        this._checkInterval = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT,
            60,
            () => (this._checkContainers(), GLib.SOURCE_CONTINUE)
        );

        // Delete k3d registry on click when docker icon is shown
        this._indicator.connect('button-press-event', () => {
            this._checkContainers();
            if (this._currentState === 'docker') {
                this._runAsync(['k3d', 'registry', 'delete', 'k3d-ghcr.io'])
                    .catch(e => console.error('DockerStatusExtension', e))
                    .finally(() => this._checkContainers());
            }
        });
    }

    disable() {
        if (this._checkInterval) {
            GLib.Source.remove(this._checkInterval);
            this._checkInterval = null;
        }
        this._indicator?.destroy();
        this._indicator = this._icon = null;
    }

    // Helper: run a command asynchronously, returns a Promise<string> (stdout)
    async _runAsync(argv) {
        try {
            const proc = Gio.Subprocess.new(
                argv,
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE
            );
            const [stdout] = await proc.communicate_utf8_async(null, null);
            if (!proc.get_successful())
                throw new Error(`Command failed: ${argv.join(' ')}`);
            return stdout ?? '';
        } catch (e) {
            throw new Error(`_runAsync(${argv.join(' ')}): ${e.message}`);
        }
    }

    async _checkContainers() {
        if (!this._indicator) return;
        try {
            // Check if kubernetes cluster is running
            try {
                await this._runAsync(['kubectl', 'cluster-info']);
                this._currentState = 'kubernetes';
                this._icon.gicon = this._kubernetesIcon;
                this._indicator.show();
                return;
            } catch {
                // kubectl failed — not running, fall through
            }

            // Check if docker containers are running
            try {
                const stdout = await this._runAsync(['docker', 'ps', '-q']);
                if (stdout.trim().length > 0) {
                    this._currentState = 'docker';
                    this._icon.gicon = this._dockerIcon;
                    this._indicator.show();
                    return;
                }
            } catch {
                // docker failed — not running, fall through
            }

            // Neither kubernetes nor docker containers running
            this._currentState = 'hidden';
            this._indicator.hide();

        } catch (e) {
            console.error('DockerStatusExtension', e);
            this._icon.gicon = this._unavailableIcon;
            this._indicator.show();
        }
    }
}
