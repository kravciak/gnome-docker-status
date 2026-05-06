# Docker Status GNOME Extension

Shows a panel icon when Docker containers or a Kubernetes cluster is running. Click the icon to delete the k3d registry.

## Requirements

- GNOME Shell 50+
- `docker`, `kubectl` and `k3d` on your PATH

## Installation

1. Copy the extension to the GNOME extensions directory:
```bash
   cp -r docker-status@local ~/.local/share/gnome-shell/extensions/
```

2. Log out and back in (required for GNOME Shell to detect the new extension). Maybe reboot.

3. Enable the extension:
```bash
   gnome-extensions enable docker-status@local
```

## Uninstall

```bash
gnome-extensions disable docker-status@local
rm -rf ~/.local/share/gnome-shell/extensions/docker-status@local
```

