"""Exercise a fresh APK and an optional update on an isolated Android emulator."""

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import time
from uuid import uuid4
import xml.etree.ElementTree as ET
import zipfile


APP_PACKAGE = "io.github.nightingalewk.hysilens"
ACTIVITY = f"{APP_PACKAGE}.MainActivity"
APP_PACKAGES = (APP_PACKAGE, f"{APP_PACKAGE}.debug")
DOCUMENT_PICKERS = ("com.android.documentsui", "com.google.android.documentsui")
SMOKE_FAILURES = (
    OSError, ValueError, ET.ParseError, subprocess.SubprocessError, zipfile.BadZipFile,
)


class Emulator:
    def __init__(self, serial, package):
        self.serial = serial
        self.package = package
        self.dump_path = f"/data/local/tmp/hysilens-window-{os.getpid()}.xml"

    def adb(self, *args):
        return subprocess.check_output(
            ["adb", "-s", self.serial, *args],
            stderr=subprocess.STDOUT,
            encoding="utf-8",
            timeout=60,
        ).strip()

    def shell(self, *args):
        return self.adb("shell", *args)

    def verify_device(self):
        if not re.fullmatch(r"emulator-[0-9]+", self.serial):
            raise ValueError("An explicit Android emulator serial is required")
        if self.package not in APP_PACKAGES:
            raise ValueError("Select the Hysilens release or debug package")
        if "1" not in {self.shell("getprop", key) for key in ("ro.kernel.qemu", "ro.boot.qemu")}:
            raise ValueError("ADB target does not identify itself as an emulator")
        installed = self.shell("pm", "list", "packages", self.package).splitlines()
        if f"package:{self.package}" in installed:
            raise ValueError("Use a clean emulator without a pre-installed copy of the app")

    def connect_legacy_system_shell(self):
        # The Android 8 test image needs a system shell to send the
        # airplane-mode broadcast. verify_device() runs before this step.
        self.adb("root")
        self.adb("wait-for-device")
        if self.shell("id", "-u") != "0":
            raise ValueError("Airplane mode on Android 8 requires a root-enabled emulator image")

    def set_airplane_mode(self, enabled, api):
        state = "1" if enabled else "0"
        if api >= 28:
            self.shell("cmd", "connectivity", "airplane-mode", "enable" if enabled else "disable")
        else:
            self.shell("settings", "put", "global", "airplane_mode_on", state)
            self.shell("am", "broadcast", "-a", "android.intent.action.AIRPLANE_MODE", "--ez", "state",
                       "true" if enabled else "false")
        if self.shell("settings", "get", "global", "airplane_mode_on") != state:
            raise ValueError("Emulator did not apply the requested airplane mode")

    def launch(self):
        output = self.shell("am", "start", "-W", "-n", f"{self.package}/{ACTIVITY}")
        if "Status: ok" not in output:
            raise ValueError(f"App did not launch: {output}")

    def install(self, apk, *, update=False):
        with zipfile.ZipFile(apk) as archive:
            metadata = json.loads(archive.read("assets/app-version.json"))
        options = ["-r"] if update else []
        if "Success" not in self.adb("install", *options, str(apk)):
            raise ValueError("APK installation failed")
        package_info = self.shell("dumpsys", "package", self.package)
        version = re.search(r"\bversionCode=(\d+)\b", package_info)
        if version is None or int(version.group(1)) != metadata["versionCode"]:
            raise ValueError("Installed versionCode differs from the packaged version")
        return metadata

    def window_tree(self):
        output = self.shell("uiautomator", "dump", self.dump_path)
        if "ERROR" in output:
            return ET.Element("hierarchy")
        return ET.fromstring(self.shell("cat", self.dump_path))

    def view(self, packages=()):
        root = self.window_tree()
        return [node.attrib for node in root.iter("node") if not packages or node.get("package") in packages]

    def find(self, label, *, packages=None, wait=40):
        packages = packages or (self.package,)
        deadline = time.monotonic() + wait
        while True:
            nodes = self.view(packages)
            for node in nodes:
                for key in ("text", "content-desc"):
                    if " ".join(node.get(key, "").split()) == label:
                        return node
            if time.monotonic() >= deadline:
                visible = [node.get("text") or node.get("content-desc") for node in nodes]
                raise ValueError(f"Did not see {label!r} in {packages}. Visible labels: {list(filter(None, visible))}")
            time.sleep(1)

    def tap(self, label, *, packages=None):
        node = self.find(label, packages=packages)
        bounds = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if bounds is None:
            raise ValueError(f"No screen bounds for {label!r}")
        left, top, right, bottom = map(int, bounds.groups())
        if left >= right or top >= bottom:
            raise ValueError(f"Control {label!r} is outside the viewport")
        self.shell("input", "tap", str((left + right) // 2), str((top + bottom) // 2))

    def open_focused_document(self, name):
        # Android 11 DocumentsUI processes file-row taps by pointer tool type.
        # Shell input tap does not report a finger, so activate the real row by keyboard.
        for _ in range(16):
            for node in self.window_tree().iter("node"):
                if node.get("package") in DOCUMENT_PICKERS and node.get("focused") == "true" and any(
                    child.get("text") == name for child in node.iter("node")
                ):
                    self.shell("input", "keyevent", "KEYCODE_ENTER")
                    return
            self.shell("input", "keyevent", "KEYCODE_TAB")
        raise ValueError(f"The system picker did not focus {name!r}")

    def import_catalog(self, remote_html, api):
        self.find("导入学习资料")
        self.tap("导入 HTML")
        self.find("Show roots", packages=DOCUMENT_PICKERS)
        self.shell("input", "keyevent", "KEYCODE_BACK")
        self.find("导入学习资料")

        self.tap("导入 HTML")
        self.tap("Show roots", packages=DOCUMENT_PICKERS)
        self.tap("Downloads", packages=DOCUMENT_PICKERS)
        self.find(remote_html.name, packages=DOCUMENT_PICKERS)
        if api >= 30:
            self.open_focused_document(remote_html.name)
        else:
            self.tap(remote_html.name, packages=DOCUMENT_PICKERS)
        self.find("当前范围 · 6 项")
        print("Fresh start, picker cancellation, and offline HTML import passed.", flush=True)

    def report_launch_diagnostics(self):
        try:
            windows = self.shell("dumpsys", "window", "windows").splitlines()
            focus = [line.strip() for line in windows if "mCurrentFocus" in line or "mFocusedApp" in line]
            print(f"Window focus: {focus}", flush=True)
            nodes = self.view()
            labels = [
                (node.get("package"), node.get("resource-id"), node.get("text") or node.get("content-desc"))
                for node in nodes if node.get("text") or node.get("content-desc")
            ]
            print(f"Visible system and app labels: {labels[:40]}", flush=True)
        except SMOKE_FAILURES as error:
            print(f"Could not inspect the foreground window: {error}", flush=True)
        commands = (
            ("dumpsys", "webviewupdate"),
            ("logcat", "-d", "-t", "1200", "-s", "HysilensWebView", "WebViewFactory",
             "WebViewUpdateService", "chromium", "ActivityTaskManager", "DocumentsUI",
             "PickerActionHandler", "AndroidRuntime:W"),
        )
        for command in commands:
            try:
                print(self.shell(*command), flush=True)
            except (OSError, subprocess.SubprocessError) as error:
                print(f"Could not read {command[0]} diagnostics: {error}", flush=True)


def exercise(device, apk, upgrade, import_html, *, allow_same_version_upgrade=False):
    device.verify_device()
    webview = device.shell("dumpsys", "webviewupdate")
    package_line = next(
        (line.strip() for line in webview.splitlines() if "Current WebView package" in line),
        "Current WebView package unavailable in dumpsys",
    )
    model = device.shell("getprop", "ro.product.model")
    api = int(device.shell("getprop", "ro.build.version.sdk"))
    print(f"{model}, Android API {api}, {package_line}", flush=True)

    if api < 28:
        device.connect_legacy_system_shell()
    airplane = device.shell("settings", "get", "global", "airplane_mode_on")
    remote_html = Path(f"/sdcard/Download/hysilens-{uuid4().hex[:12]}.html") if import_html is not None else None
    try:
        device.set_airplane_mode(True, api)
        if remote_html is not None:
            device.shell("mkdir", "-p", str(remote_html.parent))
            device.adb("push", str(import_html), str(remote_html))
        first = device.install(apk)
        device.launch()
        if remote_html is None:
            device.find("筛选")
            print("Fresh start with the offline packaged catalog passed.", flush=True)
        else:
            device.import_catalog(remote_html, api)
        device.tap("练习")
        device.find("随机抽考")
        device.shell("input", "keyevent", "KEYCODE_BACK")
        device.find("筛选")
        device.tap("练习")
        device.tap("随机抽考")
        device.tap("开始抽考")
        device.find("第 1 / 5 题")
        device.tap("显示答案")
        device.tap("查看详情")
        device.tap("收藏")
        device.tap("返回")
        device.tap("答错")
        device.find("第 2 / 5 题")

        device.shell("am", "force-stop", device.package)
        device.launch()
        device.find("第 2 / 5 题")
        if upgrade is not None:
            updated = device.install(upgrade, update=True)
            minimum_version = first["versionCode"] + (0 if allow_same_version_upgrade else 1)
            if updated["versionCode"] < minimum_version:
                raise ValueError(f"The upgrade APK must have versionCode {minimum_version} or greater")
            device.launch()
            device.find("第 2 / 5 题")
            print(f"Practice resumed after versionCode {first['versionCode']} to {updated['versionCode']}", flush=True)

        for number in range(2, 6):
            device.find(f"第 {number} / 5 题")
            device.tap("显示答案")
            device.tap("答对")
        device.find("本轮结果")
        device.tap("返回")
        device.tap("复习")
        device.tap("收藏")
        device.find("开始复习")
        device.tap("错题")
        device.tap("开始复习")
        device.tap("顺序复习")
        device.find("第 1 / 1 题")
        print("Offline quiz, both back controls, restart, detail favorite, and mistakes review passed.", flush=True)
    except SMOKE_FAILURES:
        device.report_launch_diagnostics()
        raise
    finally:
        try:
            paths = [device.dump_path]
            if remote_html is not None:
                paths.append(str(remote_html))
            device.shell("rm", "-f", *paths)
        finally:
            if airplane != "1":
                device.set_airplane_mode(False, api)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apk", type=Path, required=True)
    parser.add_argument("--import-html", type=Path, help="Use the file picker with this HTML instead of the packaged catalog")
    parser.add_argument("--upgrade-apk", type=Path)
    parser.add_argument("--allow-same-version-upgrade", action="store_true", help="Accept a same-versionCode update")
    parser.add_argument("--serial", default="emulator-5554")
    parser.add_argument("--package", choices=APP_PACKAGES, default=APP_PACKAGE)
    args = parser.parse_args()
    if args.allow_same_version_upgrade and args.upgrade_apk is None:
        parser.error("--allow-same-version-upgrade requires --upgrade-apk")
    for path in (args.apk, args.import_html, args.upgrade_apk):
        if path is not None and not path.is_file():
            parser.error(f"File not found: {path}")
    try:
        exercise(Emulator(args.serial, args.package), args.apk, args.upgrade_apk, args.import_html,
                 allow_same_version_upgrade=args.allow_same_version_upgrade)
    except subprocess.CalledProcessError as exc:
        parser.exit(1, f"Android command failed: {exc.output}\n")
    except SMOKE_FAILURES as exc:
        parser.exit(1, f"Android smoke failed: {exc}\n")


if __name__ == "__main__":
    main()
