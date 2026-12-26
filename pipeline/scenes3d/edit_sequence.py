"""Joins rendered scenes into one film with sound: python scenes3d/edit_sequence.py <folder of scenes> <out.mp4> [name…]

Every sound is computed here (noise, tones, envelopes): nothing is recorded, downloaded or licensed.
Which sound belongs to which scene is in SOUND. Runs on Python and numpy, without Blender.
"""
import glob
import io
import os
import subprocess
import sys
import wave

import numpy as np
from PIL import Image

RATE, FPS = 48000, 24
HERE = os.path.dirname(os.path.abspath(__file__))
FFMPEG = os.environ.get("FFMPEG_BIN") or os.path.join(HERE, "..", "node_modules", "@remotion", "compositor-win32-x64-msvc", "ffmpeg.exe")
R = np.random.default_rng(7)


def noise(seconds, low, high, slope=0.0):
    """Stereo noise between two frequencies; a slope of 1 makes it darker, as wind and rumble are."""
    n = int(seconds * RATE)
    f = np.fft.rfftfreq(n, 1 / RATE)
    shape = 1 / (1 + (low / np.maximum(f, 1)) ** 4) / (1 + (f / high) ** 4) / np.maximum(f / low, 1) ** slope
    out = np.stack([np.fft.irfft(np.fft.rfft(R.standard_normal(n)) * shape, n) for _ in range(2)])
    return out / (np.sqrt((out**2).mean()) + 1e-9)


def swell(seconds, every, depth, phase=0.0):
    t = np.arange(int(seconds * RATE)) / RATE
    return 1 - depth / 2 + depth / 2 * np.sin(2 * np.pi * (t / every + phase))


def tone(seconds, partials, decay=None):
    """Sines [(Hz, loudness)…]; with a decay in seconds it rings out like a bell."""
    t = np.arange(int(seconds * RATE)) / RATE
    out = sum(a * np.sin(2 * np.pi * f * t + i) * (np.exp(-t / (decay / (1 + 0.4 * i))) if decay else 1) for i, (f, a) in enumerate(partials))
    return np.stack([out, out])


def hit(seconds, low, high, decay):
    n = noise(seconds, low, high)
    return n * np.exp(-np.arange(n.shape[1]) / RATE / decay)


def put(bed, sound, at, loud=1.0, pan=0.0):
    i = int(at * RATE)
    n = min(sound.shape[1], bed.shape[1] - i)
    if n > 0:
        bed[:, i : i + n] += sound[:, :n] * loud * np.array([[1 - max(0, pan)], [1 + min(0, pan)]])
    return bed


def office(s):
    bed = 0.02 * noise(s, 60, 500, 1)
    for k in range(int(s) + 1):  # a clock on the wall
        put(bed, hit(0.05, 1800, 5000, 0.006), 0.35 + k, 0.10 if k % 2 else 0.13, 0.4)
    return bed


def warehouse(s):
    bed = 0.05 * noise(s, 50, 300, 1) + 0.012 * tone(s, [(100, 1), (200, 0.5), (300, 0.2)])
    for k in range(int(s / 0.54)):  # steps on concrete
        put(bed, hit(0.25, 90, 900, 0.03) + 0.35 * hit(0.25, 1500, 5000, 0.012), 0.2 + 0.54 * k, 0.16 * (1 + 0.15 * R.standard_normal()), 0.15 if k % 2 else -0.15)
    return bed


def diesel(s):
    t = np.arange(int(s * RATE)) / RATE
    beat = 0.55 + 0.45 * np.abs(np.sin(2 * np.pi * 11 * t))
    return 0.10 * noise(s, 35, 220, 1) * beat + 0.035 * tone(s, [(44, 1), (66, 0.6), (88, 0.5)]) + 0.02 * noise(s, 300, 1500, 1)


def train(s):
    bed = 0.05 * noise(s, 60, 700, 1)
    for k in range(int(s / 0.27)):  # four beats a turn, the first the strongest
        put(bed, hit(0.26, 120, 1500, 0.07), 0.05 + 0.27 * k, 0.24 if k % 4 == 0 else 0.13)
    for k in range(int(s / 1.2)):  # wheels over the joints
        put(bed, hit(0.1, 900, 4000, 0.015), 0.5 + 1.2 * k, 0.12, -0.2)
        put(bed, hit(0.1, 900, 4000, 0.015), 0.68 + 1.2 * k, 0.09, -0.2)
    return bed


def sea(s):
    return 0.10 * noise(s, 80, 900, 1) * swell(s, 3.1, 0.7) + 0.05 * noise(s, 600, 5000, 1) * swell(s, 2.3, 0.9, 0.4) + 0.03 * tone(s, [(38, 1), (57, 0.5)])


def jet(s):
    return 0.16 * noise(s, 45, 500, 1) * swell(s, 9, 0.35, -0.2) + 0.03 * noise(s, 700, 5000, 1)


def town(s):
    bed = 0.08 * noise(s, 60, 450, 1) * swell(s, 6, 0.3) + 0.012 * noise(s, 500, 2500, 1)
    return put(bed, tone(0.7, [(392, 0.6), (494, 0.5)]) * np.hanning(int(0.7 * RATE)), 2.1, 0.012, 0.6)  # a horn, far off


def shop(s):
    bed = 0.02 * noise(s, 80, 700, 1) + 0.006 * tone(s, [(120, 1), (240, 0.4)])
    put(bed, hit(0.12, 500, 3500, 0.02), 1.5, 0.2)
    return put(bed, tone(2.2, [(2093, 1), (4186, 0.35), (5580, 0.2)], 0.7), 1.62, 0.07)  # the till's bell


def held(s):
    """Time stands still: a deep tone, air, and a slow swell that breaks off."""
    t = np.arange(int(s * RATE)) / RATE
    bed = 0.07 * tone(s, [(41, 1), (61.5, 0.6), (82.4, 0.35)]) * swell(s, 7, 0.4) + 0.018 * noise(s, 200, 1400, 1) * (t / s) ** 2
    return put(bed, hit(1.6, 35, 160, 0.5), 0.0, 0.5)


def hall(s):
    """The warehouse when nobody walks."""
    return 0.05 * noise(s, 50, 300, 1) + 0.012 * tone(s, [(100, 1), (200, 0.5), (300, 0.2)])


SOUND = {"rivals": held, "face": held, "above": held, "alone": held, "engine": held, "worker": hall, "decision": office, "order": office, "warehouse": warehouse, "trucks": diesel, "train": train, "ship": sea, "plane": jet, "city": town, "till": shop}
CHORDS = [(110.0, 164.8, 220.0, 261.6), (87.3, 174.6, 220.0, 261.6), (130.8, 164.8, 196.0, 261.6), (98.0, 146.8, 196.0, 246.9)]


def music(seconds, every):
    """A soft pad that changes with the pictures, and a low pulse under it."""
    bed = np.zeros((2, int(seconds * RATE)))
    for k in range(int(np.ceil(seconds / every))):
        n = every + 1.2
        t = np.arange(int(n * RATE)) / RATE
        env = np.clip(t / 1.2, 0, 1) * np.clip((n - t) / 1.2, 0, 1)
        for i, f in enumerate(CHORDS[k % 4]):
            for detune, side in ((0.9985, 0), (1.0015, 1)):
                bed_part = sum(np.sin(2 * np.pi * f * detune * h * t) / h**2.2 for h in (1, 2, 3))
                put(bed, np.stack([bed_part * env * (1 if side == 0 else 0.45), bed_part * env * (1 if side == 1 else 0.45)]), k * every, 0.022)
        for b in range(4):
            put(bed, tone(0.9, [(CHORDS[k % 4][0] / 2, 1)], 0.25), k * every + b * every / 4, 0.09)
    return bed


def main():
    folder, out, only = sys.argv[1], sys.argv[2], sys.argv[3:]
    names = only or sorted(d for d in os.listdir(folder) if glob.glob(os.path.join(folder, d, "f_*.png")) and d[0] == "s")
    shots = [(n, sorted(glob.glob(os.path.join(folder, n, "f_*.png")))) for n in names]
    total = sum(len(f) for _, f in shots) / FPS
    sound, at = music(total, total / len(shots)), 0.0
    for n, frames in shots:
        s = len(frames) / FPS
        make = SOUND.get(n.split("-", 1)[1])
        if make:  # each place is heard a little before it is seen, and lingers a little after
            before = min(0.3, at)
            bed = make(s + before + 0.3)
            t = np.arange(bed.shape[1]) / RATE
            bed *= np.clip(t / 0.3, 0, 1) * np.clip((t[-1] - t) / 0.3, 0, 1)
            put(sound, bed, at - before)
        at += s
    t = np.arange(sound.shape[1]) / RATE
    sound *= np.clip(t / 0.8, 0, 1) * np.clip((total - t) / 1.2, 0, 1)
    sound = np.tanh(sound * 0.12 / np.sqrt((sound**2).mean()))  # about -18 dB on average, peaks rounded off
    sound *= min(1, 0.84 / np.abs(sound).max())
    wav = out + ".wav"
    with wave.open(wav, "wb") as w:
        w.setnchannels(2), w.setsampwidth(2), w.setframerate(RATE)
        w.writeframes((sound.T * 32767).astype("<i2").tobytes())
    first = Image.open(shots[0][1][0]).size
    p = subprocess.Popen([FFMPEG, "-y", "-v", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-threads", "8", "-crf", "16", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
    k, count = 0, round(total * FPS)
    for _, frames in shots:
        for f in frames:
            im = Image.open(f).convert("RGB").resize(first)
            fade = min(1, (k + 1) / 14, (count - k) / 20)  # up from black, down to black
            if fade < 1:
                im = Image.eval(im, lambda v, fade=fade: int(v * fade))
            b = io.BytesIO()
            im.save(b, "JPEG", quality=97, subsampling=0)
            p.stdin.write(b.getvalue())
            k += 1
    p.stdin.close()
    code = p.wait()
    os.remove(wav)
    if code:
        raise SystemExit(f"ffmpeg stopped with {code}")
    rms = 20 * np.log10(np.sqrt((sound**2).mean()))
    print(f"{out}: {total:.1f} s, {len(shots)} shots, sound {rms:.1f} dB on average, peak {20 * np.log10(np.abs(sound).max()):.1f} dB")


if __name__ == "__main__":
    main()
