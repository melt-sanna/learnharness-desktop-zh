// SPDX-License-Identifier: AGPL-3.0-only
// Windows phone integration, 2026-12-18. Inlined into electron/main.cjs.
const phoneHost = (() => {
    const supported = app.isPackaged && process.platform === "win32";
    if (supported) {
        delete process.env.LH_DEV_URL;
        const profile = path.join(app.getPath("appData"), "LearnHarness-Phone");
        fs.mkdirSync(profile, { recursive: true });
        app.setPath("userData", profile);
        app.setPath("sessionData", profile);
    }

    let requested = process.argv.includes("--phone-control");
    let origin, control;
    function open() {
        if (!supported) return;
        if (!origin) {
            requested = true;
            return;
        }
        try {
            if (!serverProcess || serverProcess.killed || serverProcess.exitCode !== null ||
                serverProcess.signalCode !== null || !desktopAPISecret) throw Error();
            if (!control) {
                const entry = path.join(process.resourcesPath, "phone-web", "desktop", "electron.cjs");
                control = require(entry).attach({ origin, secret: desktopAPISecret, child: serverProcess });
            }
            control.open();
        } catch {
            dialog.showErrorBox("手机学习网页", "无法打开手机控制面板。请检查安装是否完整并重启应用。电脑端仍可独立使用。");
        }
    }
    return {
        open,
        ready(url) {
            const local = new URL(url);
            if (!supported || local.protocol !== "http:" || local.hostname !== "127.0.0.1" || !local.port) return;
            origin = local.origin;
            if (requested) open();
        }
    };
})();
