// Modern stock photographs, with the same free keys as the stock film. They are generic: the picker
// is told never to use one where the narration names a company.
import type { ImageCandidate, ImageSearch } from "../ports/assets";
import { downloadTo } from "./wikimedia";

const UA = "faceless-pipeline/0.1 (stock photo search)";

async function json<T>(name: string, url: string, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url, { headers: { "User-Agent": UA, ...headers }, signal: AbortSignal.timeout(30_000) });
  // The address can hold the key, so it is never part of the message.
  if (!res.ok) throw new Error(`${name} HTTP ${res.status}`);
  return (await res.json()) as T;
}

interface PixabayPhoto { id: number; pageURL: string; tags: string; user: string; imageWidth: number; imageHeight: number; webformatURL: string; largeImageURL: string; fullHDURL?: string; imageURL?: string; isAiGenerated?: boolean; isLowQuality?: boolean }

export class PixabayPhotos implements ImageSearch {
  readonly name: string;
  readonly prefix = "pixabay-photo:";
  constructor(private readonly key: string, private readonly upright = false) {
    this.name = upright ? "pixabay-photos-upright" : "pixabay-photos";
  }

  async search(text: string): Promise<ImageCandidate[]> {
    const hits = await this.ask({ q: text.slice(0, 100), image_type: "photo", orientation: this.upright ? "vertical" : "horizontal", safesearch: "true", min_width: this.upright ? "1080" : "1280", per_page: "8" });
    return hits.flatMap((h) => {
      if (h.isAiGenerated || h.isLowQuality || /\bai[- ]generated\b/i.test(h.tags)) return [];
      // Most keys are served 1280 pixels at most: say so, or a small picture would be planned as a full frame.
      const long = Math.max(h.imageWidth, h.imageHeight);
      const served = Math.round(h.imageWidth * (h.imageURL ? 1 : Math.min(1, (h.fullHDURL ? 1920 : 1280) / long)));
      return [{
        title: h.tags, pageUrl: h.pageURL, downloadUrl: best(h), previewUrl: h.webformatURL, via: "Pixabay", width: served, height: Math.round((served * h.imageHeight) / Math.max(1, h.imageWidth)), mime: "image/jpeg", author: h.user,
        license: "Pixabay Content License", licenseUrl: "https://pixabay.com/service/license-summary/", attributionRequired: false, allowsTvAndLicensing: false, fingerprint: `${this.prefix}${h.id}`,
      }];
    });
  }

  async download(c: ImageCandidate, file: string): Promise<void> {
    try {
      await downloadTo(c.downloadUrl, file, UA, undefined, 1);
    } catch {
      // Pixabay's addresses expire after a day: ask for a fresh one.
      const [h] = await this.ask({ id: c.fingerprint.slice(this.prefix.length) });
      if (!h) throw new Error("the picture is no longer on Pixabay");
      await downloadTo(best(h), file, UA);
    }
  }

  private async ask(params: Record<string, string>): Promise<PixabayPhoto[]> {
    return (await json<{ hits: PixabayPhoto[] }>("Pixabay", `https://pixabay.com/api/?${new URLSearchParams({ key: this.key, ...params })}`)).hits;
  }
}

const best = (h: PixabayPhoto) => h.imageURL ?? h.fullHDURL ?? h.largeImageURL;

interface PexelsPhoto { id: number; width: number; height: number; url: string; alt?: string | null; photographer: string; src: { original: string; large2x: string; large: string } }

export class PexelsPhotos implements ImageSearch {
  readonly name: string;
  readonly prefix = "pexels-photo:";
  constructor(private readonly key: string, private readonly upright = false) {
    this.name = upright ? "pexels-photos-upright" : "pexels-photos";
  }

  async search(text: string): Promise<ImageCandidate[]> {
    const q = new URLSearchParams({ query: text, per_page: "8", orientation: this.upright ? "portrait" : "landscape" });
    const { photos } = await json<{ photos: PexelsPhoto[] }>("Pexels", `https://api.pexels.com/v1/search?${q}`, { Authorization: this.key });
    return photos.map((p) => ({
      title: p.alt?.trim() || text, pageUrl: p.url, downloadUrl: p.src.original, smallerUrls: [p.src.large2x], previewUrl: p.src.large, via: "Pexels", width: p.width, height: p.height, mime: "image/jpeg", author: p.photographer,
      license: "Pexels License", licenseUrl: "https://www.pexels.com/license/", attributionRequired: false, allowsTvAndLicensing: false, fingerprint: `${this.prefix}${p.id}`,
    }));
  }

  download(c: ImageCandidate, file: string): Promise<void> {
    return downloadTo([c.downloadUrl, ...(c.smallerUrls ?? [])], file, UA);
  }
}
