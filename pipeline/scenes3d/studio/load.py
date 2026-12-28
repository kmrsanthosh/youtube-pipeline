"""One Blender at a time: two do not fit in the memory of one graphics card. The pipeline already takes turns
(src/core/turns.ts); this is for a Blender that outlived the run it belonged to. Nothing else holds a render back: it uses the whole processor and never waits for the card to cool, which the card sees to itself.
Plain Python: it is used inside Blender."""
import os
import tempfile
import time


class Busy(RuntimeError):
    pass


def replace(tmp, path, patience=5.0):
    """os.replace, but it waits a moment for whoever is just reading the old file: Windows refuses it for that long."""
    end = time.time() + patience
    while True:
        try:
            return os.replace(tmp, path)
        except PermissionError:
            if time.time() > end:
                raise
            time.sleep(0.05)


_held = None


def turn(patience=12 * 3600, path=None, out=None):
    """Waits until no other scene is being made. The system lets go of the lock if this process dies.
    `out`: a folder that holds a file named "waiting" for as long as it waits."""
    global _held
    fh = open(path or os.path.join(tempfile.gettempdir(), "scene-studio.lock"), "a+b")
    start = time.time()
    note = os.path.join(out, "waiting") if out else None
    while True:
        try:
            fh.seek(0)
            if os.name == "nt":
                import msvcrt

                msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
            _held = fh
            if note and os.path.exists(note):
                os.remove(note)
            return time.time() - start
        except OSError:
            if note and not os.path.exists(note):
                open(note, "w").close()
            if time.time() - start > patience:
                fh.close()
                raise Busy("another scene is still being made")
            time.sleep(1)
