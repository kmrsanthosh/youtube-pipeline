import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { replaceFile } from "../src/core/store";

let dir: string;
beforeEach(() => void (dir = fs.mkdtempSync(path.join(os.tmpdir(), "replace-"))));
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("replaceFile", () => {
  const film = () => path.join(dir, "final.mp4");
  const fresh = () => path.join(dir, "final.partial.mp4");

  it("puts the first film in place", () => {
    fs.writeFileSync(fresh(), "new");
    replaceFile(fresh(), film());
    expect(fs.readFileSync(film(), "utf8")).toBe("new");
  });

  it("replaces a film the panel is still playing, and leaves no old copy", () => {
    fs.writeFileSync(film(), "old");
    fs.writeFileSync(fresh(), "new");
    const fd = fs.openSync(film(), "r");
    try {
      replaceFile(fresh(), film());
      expect(fs.readFileSync(film(), "utf8")).toBe("new");
    } finally {
      fs.closeSync(fd);
    }
    expect(fs.readdirSync(dir)).toEqual(["final.mp4"]);
  });

  it("keeps the earlier film when the new one can't be put in place", () => {
    fs.writeFileSync(film(), "old");
    expect(() => replaceFile(fresh(), film())).toThrow();
    expect(fs.readdirSync(dir)).toEqual(["final.mp4"]);
    expect(fs.readFileSync(film(), "utf8")).toBe("old");
  });
});
