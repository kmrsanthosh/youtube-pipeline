"""Keeps a buffer, so that rendering never takes the whole computer. One Blender works at a time, some
processor threads and memory stay free, and a hot or full graphics card is given time before the next
frame. (On 2026-12-25 the laptop stopped with a CLOCK_WATCHDOG_TIMEOUT during a run of benchmarks.)
Plain Python: it is used inside Blender and by run_scenes.py."""
import ctypes
import os
import shutil
import subprocess
import tempfile
import time

SPARE_THREADS = 8      # processor threads left to everything else
FREE_RAM_GB = 6.0      # main memory that must stay free
FREE_VRAM_MB = 900     # memory on the graphics card that must stay free
HOT, COOL = 74, 66     # degrees C: pause at HOT, go on at COOL. A long frame adds several degrees before the next look
PATIENCE = 300         # seconds to wait for room before giving up


class NoRoom(RuntimeError):
    pass


def threads():
    n = os.cpu_count() or 4
    return max(2, n - SPARE_THREADS if n > 2 * SPARE_THREADS else n // 2)


def free_ram_gb():
    if os.name != "nt":
        try:
            return os.sysconf("SC_AVPHYS_PAGES") * os.sysconf("SC_PAGE_SIZE") / 2**30
        except (ValueError, OSError):
            return None

    class Status(ctypes.Structure):
        _fields_ = [("length", ctypes.c_ulong), ("load", ctypes.c_ulong)] + [(k, ctypes.c_ulonglong) for k in ("total", "free", "page_total", "page_free", "virt_total", "virt_free", "ext")]

    m = Status()
    m.length = ctypes.sizeof(m)
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)):
        return None
    return min(m.free, m.page_free) / 2**30  # what can still be promised counts as well as what is empty


def card():
    """(degrees C, free MB) of the NVIDIA card, or None where that can't be read."""
    exe = shutil.which("nvidia-smi")
    if not exe:
        return None
    try:
        out = subprocess.run([exe, "--query-gpu=temperature.gpu,memory.free", "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=10, stdin=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout
        t, free = out.strip().splitlines()[0].split(",")
        return int(t), int(free)
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        return None


def short_of(ram, gpu, resting=False):
    """Why the next frame should wait, or None. resting: it is already waiting, so it must cool to COOL."""
    if ram is not None and ram < FREE_RAM_GB:
        return f"only {ram:.1f} GB of memory is free"
    if gpu and gpu[1] < FREE_VRAM_MB:
        return f"only {gpu[1]} MB is free on the graphics card"
    if gpu and gpu[0] >= (COOL + 1 if resting else HOT):
        return f"the graphics card is at {gpu[0]} C"
    return None


def room(log=print, patience=PATIENCE, ram=free_ram_gb, gpu=card, sleep=time.sleep):
    """Waits until there is a buffer again. Returns the seconds waited; raises NoRoom if it never comes."""
    waited, why = 0, short_of(ram(), gpu())
    while why:
        if waited == 0:
            log(f"pausing: {why}")
        if waited >= patience:
            raise NoRoom(f"stopped to protect the computer: {why}")
        sleep(3)
        waited += 3
        why = short_of(ram(), gpu(), resting=True)
    if waited:
        log(f"going on after {waited} s")
    return waited


def polite():
    """Below-normal priority: the desktop and the drivers go first."""
    try:
        if os.name == "nt":
            k = ctypes.windll.kernel32
            k.GetCurrentProcess.restype = ctypes.c_void_p
            k.SetPriorityClass.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
            return bool(k.SetPriorityClass(k.GetCurrentProcess(), 0x4000))
        os.nice(5)
        return True
    except (OSError, AttributeError):
        return False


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
                raise NoRoom("another scene is still being made")
            time.sleep(1)
