"""What the engine asks of the app it runs in: the network's interfaces,
opening an address, staying awake. The app answers through `cv_native`
(Bridge.c, Engine.swift); on a computer (tests) there is nobody to ask."""

import os

try:
    import cv_native
except ImportError:
    cv_native = None

NAME = "Coder Verifure"


def is_ashell():
    return False


def app_name():
    return NAME


def ios_version():
    """(major, minor) of this iPhone's iOS, as the app told it."""
    try:
        parts = [int(p) for p in (os.environ.get("SIBOOT_IOS") or "").split(".")[:2]]
        return (parts[0], parts[1] if len(parts) > 1 else 0) if parts else None
    except ValueError:
        return None


def ios_text():
    v = ios_version()
    return "%d.%d" % v if v else ""


def tell(what, text=""):
    """Asks the app for `what`; its answer as text ("" without the app)."""
    if cv_native is None:
        return ""
    r = cv_native.call("app:" + what, text.encode())
    return r.decode("utf-8", "replace") if r else ""


def interfaces():
    return tell("net")


def open_url(url, hidden_at=lambda: 0.0):
    return tell("open", url) == "1"


def copy(text):
    return False
