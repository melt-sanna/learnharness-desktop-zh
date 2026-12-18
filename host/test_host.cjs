// SPDX-License-Identifier: AGPL-3.0-only
// Offline Windows host simulation, 2026-12-18. No real Electron, sockets or subprocesses.
"use strict";
const assert = require("node:assert/strict");
const vm = require("node:vm");
const path = require("node:path").posix;
const { EventEmitter } = require("node:events");
const source = require("node:fs").readFileSync(0, "utf8");
const noop = () => {};
const flag = "--phone-control";
const local = "http://127.0.0.1:12345";

async function boot(mode) {
    const app = new EventEmitter();
    const paths = { appData: "/profiles" };
    const profile = "/profiles/LearnHarness-Phone";
    Object.assign(app, {
        isPackaged: true, setName: noop, whenReady: async () => {},
        getPath: key => paths[key], setPath: (key, value) => paths[key] = value,
        requestSingleInstanceLock() {
            assert.equal(paths.userData, profile);
            assert.equal(paths.sessionData, profile);
            return true;
        }
    });
    const child = Object.assign(new EventEmitter(), {
        stdout: new EventEmitter(), stderr: new EventEmitter(), exitCode: null, signalCode: null
    });
    let menu, loaded, attached, spawned;
    let opens = 0, errors = 0, imports = 0;
    class BrowserWindow extends EventEmitter {
        webContents = Object.assign(new EventEmitter(), {setWindowOpenHandler: noop});
        loadURL(url) { loaded = url; }
    }
    const modules = {
        electron: {
            app, BrowserWindow, nativeTheme: {}, ipcMain: {handle: noop, on: noop},
            Menu: {buildFromTemplate: t => t, setApplicationMenu: t => menu = t},
            dialog: {showErrorBox: () => errors++},
            session: {defaultSession: {
                webRequest: {onBeforeSendHeaders: noop},
                setPermissionRequestHandler: noop, setPermissionCheckHandler: noop
            }}
        },
        "node:fs": {mkdirSync: noop, appendFileSync: noop, existsSync: () => false},
        "node:path": path,
        "node:crypto": {randomBytes: n => Buffer.alloc(n, 7)},
        "node:net": {createServer: () => ({
            listen(port, host, ready) {
                assert.equal(host, "127.0.0.1");
                assert.equal(port, 0);
                ready();
            },
            close: fn => fn(), address: () => ({port: 12345}), on: noop
        })},
        "node:http": {get(url, fn) {
            assert.equal(url, local);
            fn({resume: noop, statusCode: 200});
            return {on: noop};
        }},
        "node:child_process": {spawn(exe, args, opts) {
            assert.deepEqual([...args], ["/resources/server/standalone/server.js"]);
            spawned = opts.env;
            return child;
        }},
        "./appearance-chrome.cjs": {
            normalizeAppearance: noop, readAppearance: () => ({}), themeSourceFor: noop,
            serverDataDir: o => o.packagedDataDir, chromeColors: () => ({})
        },
        "./chatgpt.cjs": {createChatGPT: noop, fileStore: noop},
        "./subscriptions.cjs": {createSubscriptions: () => ({close: noop})},
        "./chatgpt-ipc.cjs": {attachChatGPTChild: noop},
        "./subscription-ipc.cjs": {attachSubscriptionChild: noop}
    };
    const proc = Object.assign(new EventEmitter(), {
        argv: mode === "launch" ? [flag] : [], env: {LH_DEV_URL: "https://example.invalid"},
        resourcesPath: "/resources", platform: "win32"
    });
    const unexpected = [];
    vm.runInNewContext(source, {
        URL, process: proc, __dirname: "/app/electron", console: {log: noop},
        require(name) {
            if (name === "/resources/phone-web/desktop/electron.cjs") {
                imports++;
                if (mode === "missing") throw Error();
                return {attach(options) { attached = options; return {open: () => opens++}; }};
            }
            if (Object.hasOwn(modules, name)) return modules[name];
            if (["./attachment-picker.cjs", "./desktop-api.cjs", "./desktop-entry.cjs",
                 "./web-subscription-browser.cjs"].includes(name)) return {};
            unexpected.push(name);
            throw Error(name);
        }
    });
    const second = () => app.emit("second-instance", {}, ["app", flag]);
    if (mode === "early") second();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(loaded, local);
    assert.equal(spawned.HOSTNAME, "127.0.0.1");
    assert.equal(spawned.LH_DATA_DIR, profile + "/data");
    assert.equal(spawned.LH_AUTH_FILE, profile + "/auth.json");
    assert.equal(imports, Number(["early", "launch"].includes(mode)));
    const item = menu[0].submenu.find(x => x.accelerator === "Control+Alt+M");
    assert.equal(item.label, "手机学习网页…");
    item.click();
    assert.deepEqual(unexpected, []);
    if (mode === "missing") {
        assert.equal(errors, 1);
        assert.equal(opens, 0);
        return;
    }
    second();
    assert.equal(errors, 0);
    assert.equal(imports, 1);
    assert.equal(opens, mode === "ordinary" ? 2 : 3);
    assert.equal(attached.child, child);
    assert.equal(attached.origin, local);
    assert.equal(attached.secret, spawned.LH_DESKTOP_API_SECRET);
    assert.equal(attached.secret.length, 64);
    child.emit("exit", 0);
    item.click();
    assert.equal(errors, 1);
}
(async () => {
    for (const mode of ["ordinary", "launch", "early", "missing"]) await boot(mode);
    console.log("PASS offline Electron simulation (4 scenarios)");
})();
