"""The app's side of the engine: Swift sends one JSON request and gets one
JSON answer (`call`). Long work runs as the engine's own tasks; the app reads
the state while it goes on, and answers what the engine asks."""

import base64
import json
import os
import shutil

from . import app as app_mod
from . import catalog, crypto_native, held, install, state
from .apple import anisette
from .device import wireguard
from .log import line as log
from .pairing import flow
from .ru import ru
from .sign import bundle

AS_IS = {"name", "bundle_id", "original_id", "id", "email", "udid", "path", "version", "model", "serial", "team",
         "team_name", "kind", "tool", "key", "imported", "file", "value", "code"}
app = None


def start():
    """Once, when the app opens: Loopback's server, the state kept on disk."""
    global app
    if app is None:
        os.makedirs(state.home(), exist_ok=True)
        log("engine: start, iOS %s" % os.environ.get("SIBOOT_IOS"))
        wireguard.start()
        held.start()
        app = app_mod.App()
    return app


def words(v, key=""):
    """Everything a person reads, in Russian."""
    if isinstance(v, dict):
        return {k: words(x, k) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [words(x, key) for x in v]
    return ru(v) if isinstance(v, str) and key not in AS_IS else v


def question(q):
    """A question with its options as (what to answer, what to show)."""
    if q is None:
        return None
    out = words({k: v for k, v in q.items() if k != "options"})
    out["options"] = []
    for o in q["options"]:
        value, _, label = o.partition("\t") if q["kind"] == "code" else (o, "", o)
        out["options"].append({"value": value, "text": ru(label)})
    return out


def snapshot():
    s = app.snapshot()
    keep = ("device", "account", "custom", "run", "task", "pairing", "apps", "certs", "installed", "self_pair",
            "lockdown_works", "this_ios", "app_ids")
    out = {k: words(s[k], k) for k in keep}
    out["question"] = question(s["question"])
    out["busy"] = app.busy()
    out["anisette"] = {"chosen": s["anisette"], "servers": s["anisette_servers"]}
    out["loopback"] = wireguard.status()
    return out


def take_ipa(path, move=False):
    """An IPA the app has, kept as the one to install."""
    if app.busy():
        raise app_mod.Failure(app_mod.BUSY)
    if not catalog.is_zip(path):
        raise app_mod.Failure("That file isn't an IPA.")
    d = catalog.downloads_dir()
    os.makedirs(d, exist_ok=True)
    dest = os.path.join(d, "Custom.ipa")
    part = dest + ".part"
    (shutil.move if move else shutil.copyfile)(path, part)
    os.replace(part, dest)
    try:
        return app.set_custom(dest)
    except Exception:
        os.remove(dest)
        raise


def _s(r, k):
    return r.get(k) if isinstance(r.get(k), str) else ""


def act(r):
    a = _s(r, "do")
    bid = _s(r, "bundle_id") or None
    task = lambda tool, title, job: None if app.spawn_task(tool, title, job, quiet=r.get("quiet") is True) \
        else _busy()
    if a == "state":
        return snapshot()
    if a == "peek":
        p = bundle.peek(_s(r, "path"))
        return {"name": p.name, "bundle_id": p.id, "version": p.version}
    if a == "ipa":
        return take_ipa(_s(r, "path"), r.get("move") is True)
    if a == "install":
        app.i["choice"] = {"build": catalog.CUSTOM, "channel": catalog.STABLE, "version": None}
        return app.start_install()
    if a == "cancel":
        app.cancel_install()
        return app.cancel_task()
    if a == "dismiss":
        return app.dismiss()
    if a == "answer":
        return app.answer(r.get("id") or 0, r.get("value"))
    if a == "check":
        app.check_loopback()
        return app.snapshot_device()
    if a == "pair":
        return task("pairing", "Pairing", lambda x: x.pair_again())
    if a == "connect":
        return task("pairing", "Reading the iPhone", lambda x: x.load_apps())
    if a == "import_pairing":
        return ru(app.import_pairing(_s(r, "name"), _s(r, "data")))
    if a == "forget_pairing":
        return app.forget_pairing()
    if a == "signin":
        return task("account", "Sign in to Apple ID", lambda x: x.team(x.apple()) and "")
    if a == "sign_out":
        return app.sign_out()
    if a == "apps":
        return task("apps", "Reading the iPhone", lambda x: x.load_apps())
    if a == "refresh":
        return task("refresh", "Refreshing", lambda x: x.refresh(bid))
    if a == "delete":
        return task("apps", "Deleting", lambda x: x.delete_app(bid))
    if a == "certs":
        return task("certs", "Reading the certificates", lambda x: x.load_certs())
    if a == "revoke":
        return task("certs", "Revoking", lambda x: x.revoke(_s(r, "serial")))
    if a == "p12":
        data = base64.b64decode(_s(r, "data"))
        return task("certs", "Checking the certificate", lambda x: x.use_certificate(data, _s(r, "password")))
    if a == "app_ids":
        return task("certs", "Reading the App IDs", lambda x: x.load_app_ids())
    if a == "devmode":
        return task("pairing", "Turn on Developer Mode", lambda x: x.developer_mode(False))
    if a == "anisette":
        return anisette.choose(_s(r, "url"))
    if a == "wireguard":
        folder = _s(r, "folder")
        os.makedirs(folder, exist_ok=True)
        return wireguard.write_config(folder)
    if a == "log":
        return "\n".join(state.read_text("siboot.log").splitlines()[-600:])
    if a == "crypto":
        return crypto_check()
    if a == "selftest":
        return self_test()
    raise app_mod.Failure("unknown request %s" % a)


def _busy():
    raise app_mod.Failure(app_mod.BUSY)


def call(text):
    try:
        r = json.loads(text)
        start()
        return json.dumps({"ok": True, "value": act(r)}, ensure_ascii=False)
    except Exception as e:
        return json.dumps({"ok": False, "message": ru(app_mod.words(e))}, ensure_ascii=False)


def crypto_check():
    """Every primitive against answers made with OpenSSL (vectors.json), and
    a key of our own there and back: "" or what differs."""
    import pkgutil
    bad = []
    for v in json.loads(pkgutil.get_data(__package__, "vectors.json")):
        try:
            got = crypto_native.op(v["op"], *(bytes.fromhex(x) for x in v["in"])).hex()
        except Exception as e:
            got = str(e)
        if got != v["out"]:
            bad.append(v["op"])
    from . import crypto
    k = crypto.rsa_generate()
    if crypto.rsa_from_der(crypto.rsa_to_der(k)) != k or len(crypto.rsa_sign_sha256(k, b"x")) != 256:
        bad.append("rsa")
    try:
        crypto.chacha_open(bytes(32), bytes(12), bytes(40))
        bad.append("chacha accepts a bad tag")
    except ValueError:
        pass
    return ", ".join(bad)


def self_test():
    """What has to work before a person is sent here: every module loads, the
    crypto answers, Apple and the anisette servers are reachable over TLS."""
    import importlib
    import pkgutil
    pkg = importlib.import_module(__package__)
    out, bad = [], []
    for m in pkgutil.walk_packages(pkg.__path__, __package__ + "."):
        try:
            importlib.import_module(m.name)
        except Exception as e:
            bad.append("%s: %s" % (m.name, e))
    out.append("модули: " + (", ".join(bad) or "все"))
    out.append("криптография: " + (crypto_check() or "в порядке"))
    from .http import Client
    c = Client(timeout=12)
    for name, url in [("Apple", "https://gsa.apple.com/grandslam/GsService2/lookup")] + [
            (s.split("//")[-1], s.rstrip("/") + "/v3/client_info") for s in anisette.SERVERS]:
        try:
            r = c.get(url)
            r.read()
            out.append("%s: %s" % (name, r.status))
        except Exception as e:
            out.append("%s: %s" % (name, e))
    return "\n".join(out)
