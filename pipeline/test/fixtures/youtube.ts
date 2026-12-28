// A channel that only exists in memory: nothing here reaches YouTube.
import type { Publisher, RemoteStatus, UploadRequest } from "../../src/adapters/youtube";

export class FakeYouTube implements Publisher {
  uploads: UploadRequest[] = [];
  moved: [string, string][] = [];
  remote = new Map<string, RemoteStatus>();
  recent: string | null = null;
  fail: Error | null = null;
  async upload(r: UploadRequest, onProgress?: (pct: number) => void) {
    if (this.fail) throw this.fail;
    onProgress?.(100);
    this.uploads.push(r);
    const id = `vid${this.uploads.length}`;
    this.remote.set(id, { privacy: "private", publishAt: r.publishAt, upload: "uploaded", reason: null });
    return id;
  }
  async setThumbnail() {}
  async addCaptions() {}
  async addToPlaylist() {}
  /** What was put on the channel by hand. */
  there: { videoId: string; title: string; uploadedAt: string }[] = [];
  async latest() {
    return this.there;
  }
  async findRecent() {
    return this.recent;
  }
  async status(ids: string[]) {
    return new Map([...this.remote].filter(([id]) => ids.includes(id)));
  }
  async move(id: string, at: string) {
    this.moved.push([id, at]);
  }
}
