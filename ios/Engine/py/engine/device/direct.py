"""iOS 16 has no CoreDevice tunnel: its services are lockdownd's own, each
opened on a port of its own through the loopback, in TLS with the pairing
file's certificate (what SideStore does there). A session here answers to
the same calls as session.Session, for services.py."""

import socket
import threading

from ..log import line as log
from . import lockdown
from .session import (LOCKDOWN_CLOSED, LOCKDOWN_REFUSED, LockdownClosed, NotPaired, OpenError)

SHIM = ".shim.remote"


class Pipe:
    """A service's socket with the reading and writing services.py uses."""

    def __init__(self, sock, shared=False):
        self.sock, self.shared = sock, shared

    def write_all(self, data):
        try:
            self.sock.sendall(data)
        except OSError as e:
            raise OpenError("the connection closed (%s)" % e) from e

    def read_exact(self, n, timeout=60):
        self.sock.settimeout(timeout)
        out = bytearray()
        while len(out) < n:
            piece = self.sock.recv(min(n - len(out), 1 << 18))      # socket.timeout is TimeoutError
            if not piece:
                raise OpenError("the connection closed")
            out += piece
        return bytes(out)

    def close(self):
        if self.shared:
            return
        for f in (lambda: self.sock.shutdown(socket.SHUT_RDWR), self.sock.close):
            try:
                f()
            except (OSError, ValueError):
                pass


class DirectSession:
    on_lockdown = True

    def __init__(self, record, where):
        if record.lockdown is None:
            raise OpenError("this pairing has no lockdown record")
        self.lock, self.services, self.heartbeat = threading.RLock(), {}, None
        try:
            self.client = lockdown.Client.open(where.host, where.port, record.lockdown)
        except lockdown.NotPaired as e:
            log("device: %s" % e)
            raise NotPaired()
        except lockdown.HungUp as e:
            log("device: %s" % e)
            raise LockdownClosed(LOCKDOWN_CLOSED)
        except lockdown.Refused as e:
            raise OpenError(LOCKDOWN_REFUSED % e)
        except (lockdown.LockdownError, OSError) as e:
            raise OpenError("lockdown: %s" % e)
        try:
            self.heartbeat = lockdown.acquire(self.client)
            v = self.client.conn.request({"Label": "siboot", "Request": "GetValue"}).get("Value")
        except (lockdown.LockdownError, OSError, EOFError) as e:
            self.close()
            raise OpenError("lockdown: %s" % e)
        v = v if isinstance(v, dict) else {}
        self.properties = {"UniqueDeviceID": v.get("UniqueDeviceID"), "ProductType": v.get("ProductType"),
                           "OSVersion": v.get("ProductVersion"), "DeviceName": v.get("DeviceName")}
        self.udid = v.get("UniqueDeviceID") or record.peer.udid
        log("device: lockdownd answers directly (iOS %s)" % v.get("ProductVersion"))

    def open_service(self, names):
        """The service named as RSD names it, under its lockdown name."""
        name = names[0]
        if name.startswith("com.apple.mobile.lockdown"):
            return Pipe(self.client.conn.sock, shared=True)
        name = name.removesuffix(SHIM)
        try:
            with self.lock:
                sock, tls = self.client.dial_service(name)
            if tls:
                sock = self.client.ctx.wrap_socket(sock, server_side=False)
        except (lockdown.LockdownError, OSError, EOFError) as e:
            raise OpenError("%s: %s" % (name, e))
        return Pipe(sock)

    def connect(self, names):
        return self.open_service(names)

    def close(self):
        try:
            self.client.close()
        except (AttributeError, OSError):
            pass
        beat, self.heartbeat = self.heartbeat, None
        lockdown.release(beat)
