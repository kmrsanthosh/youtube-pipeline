// Several films can be made at the same time, each in a process of its own. A few things in this
// computer can only serve one of them at a time without spoiling its pictures: the graphics card (one
// 3D scene and the desktop fill most of its memory), a weekly slot on YouTube, a free archive's limit
// of requests a minute. Films take turns at those; everything else runs side by side.
//
// A turn is a named pipe that only one process can own. The system closes it when that process ends,
// however it ends, so a film that was stopped never leaves the others waiting.
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { log } from "./log";
import { waiting } from "./progress";

/** Tests keep to turns of their own, so they never wait for a film that is being made. */
const space = () => process.env.PIPELINE_TURNS || "halfpenny";
const addressOf = (name: string) => (process.platform === "win32" ? `\\\\.\\pipe\\${space()}-${name}` : path.join(os.tmpdir(), `${space()}-${name}.sock`));

const held = new AsyncLocalStorage<ReadonlySet<string>>();
/** After letting others in, this process stands back for a moment, or it would always be first in line again. */
const standBack = new Map<string, number>();
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Whose film this process is making, as the others are told. */
let me = "another video";
export const introduce = (name: string) => void (me = name);

interface Turn {
  end(): void;
}

function take(name: string): Promise<Turn | null> {
  const at = addressOf(name);
  return new Promise((resolve, reject) => {
    const inLine = new Set<net.Socket>();
    const server = net.createServer((s) => {
      inLine.add(s);
      s.on("error", () => undefined).on("close", () => inLine.delete(s));
      s.write(me);
    });
    server.once("error", (e: NodeJS.ErrnoException) => (e.code === "EADDRINUSE" || e.code === "EACCES" ? resolve(null) : reject(e)));
    server.listen(at, () =>
      resolve({
        end: () => {
          if (inLine.size) standBack.set(name, Date.now() + 500);
          server.close();
          for (const s of inLine) s.destroy(); // tells them it is free
        },
      }),
    );
  });
}

/** Resolves when the turn that is held now has ended. */
function ended(name: string, by: (who: string) => void): Promise<void> {
  const at = addressOf(name);
  return new Promise((resolve) => {
    const s = net.connect(at);
    s.setEncoding("utf8").on("data", (who: string) => by(who));
    s.on("error", (e: NodeJS.ErrnoException) => {
      // Elsewhere than on Windows the file of a process that was killed stays behind.
      if (e.code === "ECONNREFUSED" && process.platform !== "win32") fs.rmSync(at, { force: true });
    });
    s.on("close", () => setTimeout(resolve, 20 + Math.random() * 60));
  });
}

/**
 * Runs `fn` when it is this film's turn at `name`. Inside `fn` the same turn can be asked for again.
 * `what`: what it waits for, in the words the panel shows; left out for waits too short to mention.
 */
export async function inTurn<T>(name: string, what: string | null, fn: () => Promise<T>): Promise<T> {
  const mine = held.getStore() ?? new Set<string>();
  if (mine.has(name)) return fn();
  let turn: Turn | null = null;
  let done: (() => void) | null = null;
  try {
    for (;;) {
      const back = (standBack.get(name) ?? 0) - Date.now();
      if (back > 0) await wait(back);
      turn = await take(name);
      if (turn) break;
      await ended(name, (who) => {
        if (!what || done) return;
        const text = `waiting for ${what}, in use by "${who}"`;
        log.info(text);
        done = waiting(text);
      });
    }
  } finally {
    (done as (() => void) | null)?.();
  }
  try {
    return await held.run(new Set([...mine, name]), fn);
  } finally {
    turn.end();
  }
}

/** For whatever fills the graphics card: Blender, a film being rendered, Earth Studio. Single stills are small enough to go beside it. */
export const onTheCard = <T>(fn: () => Promise<T>) => inTurn("graphics-card", "the graphics card", fn);
/** A film's publish time is taken from the moment it is chosen, so the next one sees it. */
export const atYouTube = <T>(fn: () => Promise<T>) => inTurn("youtube", "another upload to finish", fn);
