import os, plistlib, re, sys
out, www = sys.argv[1], sys.argv[2]
start = os.environ.get("MB_URL", "") if os.environ["MB_MODE"] == "url" else "app://localhost/"
if os.environ["MB_MODE"] == "repo":
    # Сайт собран для адреса /имя-проекта/ : открываем именно его
    html = open(os.path.join(www, "index.html"), encoding="utf-8", errors="ignore").read()
    m = re.search(r'(?:src|href)=["\']/([\w.-]+)/[^"\']+\.(?:js|css)', html)
    if m and not os.path.exists(os.path.join(www, m.group(1))):
        start += m.group(1) + "/"
icons = lambda *n: {"CFBundlePrimaryIcon": {"CFBundleIconFiles": list(n)}}
name = os.environ["MB_NAME"]
info = {
    "CFBundleName": name, "CFBundleDisplayName": name, "CFBundleExecutable": "App",
    "CFBundleIdentifier": os.environ["MB_BUNDLE"], "CFBundlePackageType": "APPL",
    "CFBundleInfoDictionaryVersion": "6.0", "CFBundleShortVersionString": "1.0",
    "CFBundleVersion": os.environ.get("GITHUB_RUN_NUMBER", "1"), "CFBundleDevelopmentRegion": "ru",
    "LSRequiresIPhoneOS": True, "MinimumOSVersion": "16.0", "UIDeviceFamily": [1, 2],
    "CFBundleSupportedPlatforms": [os.environ["MB_PLATFORM"]],
    "UILaunchScreen": {}, "ITSAppUsesNonExemptEncryption": False, "MBStartURL": start,
    "UIApplicationSceneManifest": {"UIApplicationSupportsMultipleScenes": False, "UISceneConfigurations": {}},
    "UISupportedInterfaceOrientations": ["UIInterfaceOrientationPortrait", "UIInterfaceOrientationLandscapeLeft",
                                         "UIInterfaceOrientationLandscapeRight"],
    "UISupportedInterfaceOrientations~ipad": ["UIInterfaceOrientationPortrait", "UIInterfaceOrientationPortraitUpsideDown",
                                              "UIInterfaceOrientationLandscapeLeft", "UIInterfaceOrientationLandscapeRight"],
    "NSCameraUsageDescription": "Нужно, чтобы сделать фото или видео.",
    "NSMicrophoneUsageDescription": "Нужно, чтобы записать звук.",
    "NSPhotoLibraryUsageDescription": "Нужно, чтобы выбрать фото.",
    "NSLocationWhenInUseUsageDescription": "Нужно, чтобы показать, где вы находитесь.",
    "CFBundleIcons": icons("AppIcon60x60"),
    "CFBundleIcons~ipad": icons("AppIcon60x60", "AppIcon76x76", "AppIcon83.5x83.5"),
}
with open(out, "wb") as f:
    plistlib.dump(info, f)
print("Стартовая страница:", start)
