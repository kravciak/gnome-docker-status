import St from 'gi://St';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

export default class DockerStatusExtension extends Extension {
    enable() {
        this._indicator = new PanelMenu.Button(0.0, 'DockerStatus');

        // Load symbolic icons from the extension directory
        // const iconNames = [
        //     'kubernetes-svgrepo-com-16.svg',
        //     'kubernetes-svgrepo-com-32.svg',
        //     // 'kubernetes-svgrepo-com-full.svg',
        //     // 'kubernetes-symbolic.svg',
        //     // 'kubernetes-symbolic-white.svg',
        //     // 'kubernetes-icon-black.svg',
        //     'kubernetes-icon-white.svg',
        // ];

        // this._testIcons = iconNames.map(name =>
        //     Gio.icon_new_for_string(this.dir.get_child(name).get_path())
        // );

        const kubernetesIconPath = this.dir.get_child('kubernetes-icon-white.svg').get_path();
        const dockerIconPath = this.dir.get_child('docker-symbolic.svg').get_path();
        const unavailableIconPath = this.dir.get_child('unavailable-symbolic.svg').get_path();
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

        // Icon cycling on click
        // this._currentIndex = 0;
        // this._indicator.connect('button-press-event', () => {
        //     this._currentIndex = (this._currentIndex + 1) % this._testIcons.length;
        //     this._icon.gicon = this._testIcons[this._currentIndex];
        // });

        // Delete k3d registry on click when docker icon is shown
        this._indicator.connect('button-press-event', () => {
            if (this._icon.gicon === this._dockerIcon) {
                const [ok] = GLib.spawn_command_line_sync('k3d registry delete k3d-ghcr.io');
                this._checkContainers();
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

    _checkContainers() {
        try {
            // Check if kubernetes cluster is running
            const [, , , kubeStatus] = GLib.spawn_command_line_sync('kubectl cluster-info');
            if (kubeStatus === 0) {
                this._icon.gicon = this._kubernetesIcon;
                this._indicator.show();
                return;
            }

            // Check if docker containers are running
            const [, dockerStdout] = GLib.spawn_command_line_sync('docker ps -q');
            if (dockerStdout.byteLength > 0) {
                this._icon.gicon = this._dockerIcon;
                this._indicator.show();
                return;
            }

            // Neither kubernetes nor docker containers running
            this._indicator.hide();

        } catch (e) {
            logError(e, 'DockerStatusExtension');
            this._icon.gicon = this._unavailableIcon;
            this._indicator.show();
        }
    }
}
