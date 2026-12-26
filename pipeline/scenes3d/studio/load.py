"""One Blender at a time: two would share one graphics card, and both would take longer. Nothing else holds
a render back: it uses the whole processor and never waits for the card to cool, which the card sees to itself.
Plain Python: it is used inside Blender."""
import os
import tempfile
import time


class Busy(RuntimeError):
    pass


_held = None


def turn(patience=3600, path=None):
    """Waits until no other scene is being made. The system lets go of the lock if this process dies."""
    global _held
    fh = open(path or os.path.join(tempfile.gettempdir(), "scene-studio.lock"), "a+b")
    start = time.time()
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
            return time.time() - start
        except OSError:
            if time.time() - start > patience:
                fh.close()
                raise Busy("another scene is still being made")
            time.sleep(1)
