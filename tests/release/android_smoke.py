"""Exercise a fresh APK and an optional update on an isolated Android emulator."""

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import time
import xml.etree.ElementTree as ET
import zipfile


ACTIVITY = "io.github.nightingalewk.hysilens.MainActivity"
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

    def view(self):
        output = self.shell("uiautomator", "dump", self.dump_path)
        if "ERROR" in output:
            return []
        root = ET.fromstring(self.shell("cat", self.dump_path))
        return [node.attrib for node in root.iter("node") if node.get("package") == self.package]

    def find(self, label, *, wait=40):
        deadline = time.monotonic() + wait
        while True:
            nodes = self.view()
            for node in nodes:
                for key in ("text", "content-desc"):
                    if " ".join(node.get(key, "").split()) == label:
                        return node
            if time.monotonic() >= deadline:
                visible = [node.get("text") or node.get("content-desc") for node in nodes]
                raise ValueError(f"Did not see {label!r}. Visible app labels: {list(filter(None, visible))}")
            time.sleep(1)

    def tap(self, label):
        node = self.find(label)
        bounds = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if bounds is None:
            raise ValueError(f"No screen bounds for {label!r}")
        left, top, right, bottom = map(int, bounds.groups())
        if left >= right or top >= bottom:
            raise ValueError(f"Control {label!r} is outside the viewport")
        self.shell("input", "tap", str((left + right) // 2), str((top + bottom) // 2))

    def report_launch_diagnostics(self):
        commands = (
            ("dumpsys", "webviewupdate"),
            ("logcat", "-d", "-t", "1000", "-s", "HysilensWebView", "WebViewFactory",
             "WebViewUpdateService", "chromium", "AndroidRuntime"),
        )
        for command in commands:
            try:
                print(self.shell(*command), flush=True)
            except (OSError, subprocess.SubprocessError) as error:
                print(f"Could not read {command[0]} diagnostics: {error}", flush=True)


def exercise(device, apk, upgrade):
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
    try:
        device.set_airplane_mode(True, api)
        first = device.install(apk)
        device.launch()
        device.find("筛选")
        device.tap("练习")
        device.find("随机抽考")
        device.shell("input", "keyevent", "KEYCODE_BACK")
        device.find("筛选")
        device.tap("练习")
        device.tap("随机抽考")
        device.find("第 1 / 5 题")
        device.tap("显示答案")
        device.tap("答错")
        device.find("第 2 / 5 题")

        device.shell("am", "force-stop", device.package)
        device.launch()
        device.find("第 2 / 5 题")
        if upgrade is not None:
            updated = device.install(upgrade, update=True)
            if updated["versionCode"] <= first["versionCode"]:
                raise ValueError("The upgrade APK must have a greater versionCode")
            device.launch()
            device.find("第 2 / 5 题")
            print(f"Practice resumed after versionCode {first['versionCode']} to {updated['versionCode']}", flush=True)

        for number in range(2, 6):
            device.find(f"第 {number} / 5 题")
            device.tap("显示答案")
            device.tap("答对")
        device.find("本轮结果")
        device.tap("错题")
        device.tap("开始复习")
        device.find("第 1 / 1 题")
        print("Offline quiz, system back, restart, and mistakes review passed.", flush=True)
    except SMOKE_FAILURES:
        device.report_launch_diagnostics()
        raise
    finally:
        device.shell("rm", "-f", device.dump_path)
        if airplane != "1":
            device.set_airplane_mode(False, api)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apk", type=Path, required=True)
    parser.add_argument("--upgrade-apk", type=Path)
    parser.add_argument("--serial", default="emulator-5554")
    parser.add_argument("--package", default=ACTIVITY.rsplit(".", 1)[0])
    args = parser.parse_args()
    try:
        exercise(Emulator(args.serial, args.package), args.apk, args.upgrade_apk)
    except subprocess.CalledProcessError as exc:
        parser.exit(1, f"Android command failed: {exc.output}\n")
    except SMOKE_FAILURES as exc:
        parser.exit(1, f"Android smoke failed: {exc}\n")


if __name__ == "__main__":
    main()
