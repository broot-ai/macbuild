"""Keeps the app running behind another one: the app itself does it (silent
audio, Engine.swift). `hold()` starts it and returns what ends it."""

import threading

from . import ashell


def hold():
    ashell.tell("hold", "1")
    done = threading.Event()

    def release():
        if not done.is_set():
            done.set()
            ashell.tell("hold", "0")
    return release
