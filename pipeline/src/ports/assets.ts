// Archival photo and footage ports. Adapters: Wikimedia Commons and Openverse, neither needing a key.

export interface ImageCandidate {
  title: string;
  pageUrl: string;
  downloadUrl: string;
  /** Smaller versions of the same picture, best first, for when the server won't hand over the large one. */
  smallerUrls?: string[];
  /** A small version, for looking at before choosing. */
  previewUrl?: string;
  /** Where it was found, for the credit line: "Wikimedia Commons", "Flickr". */
  via?: string;
  description?: string | null;
  width: number;
  height: number;
  mime: string;
  author: string | null;
  license: string;
  licenseUrl: string | null;
  attributionRequired: boolean;
  /** Commercial use, TV and third-party licensing allowed without share-alike strings attached. */
  allowsTvAndLicensing: boolean;
  /** Provider's own fingerprint, used for the no-reuse check across videos. */
  fingerprint: string;
}

export interface ImageSearch {
  readonly name: string;
  /** How this archive's fingerprints start, so a remembered picture is fetched from where it came. */
  readonly prefix?: string;
  /** How many times an archive has not answered so far: "nothing found" may then only mean "not asked". */
  readonly failures?: number;
  search(query: string): Promise<ImageCandidate[]>;
  download(candidate: ImageCandidate, file: string): Promise<void>;
  /** Collections people have sorted by hand, whose names start with a subject ("Costco food courts"). */
  collections?(subject: string): Promise<{ name: string; files: number }[]>;
  collection?(name: string): Promise<ImageCandidate[]>;
}

/** A photograph of a source page and where the quoted lines sit on it, in the page's own pixels. */
export interface PageShot {
  width: number;
  height: number;
  lines: { x: number; y: number; w: number; h: number }[];
}

export interface PageCamera {
  /** Saves a picture of the page around the quote, or returns null when it can't be shown. `pdf`: the saved file, for PDF sources. */
  capture(url: string, quote: string, file: string, pdf?: string): Promise<PageShot | null>;
}

export interface FootageCandidate extends ImageCandidate {
  durationSec: number;
}

export interface FootageSearch {
  readonly name: string;
  /** How many times an archive has not answered so far: "nothing found" may then only mean "not asked". */
  readonly failures?: number;
  search(query: string): Promise<FootageCandidate[]>;
  /** Fetches the whole (web-sized) film once; it is cut locally. Archives throttle seeking over HTTP. */
  download(candidate: FootageCandidate, file: string): Promise<void>;
}
