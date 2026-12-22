// Archival photo and footage ports. Adapters: Wikimedia Commons and Openverse, neither needing a key.

export interface ImageCandidate {
  title: string;
  pageUrl: string;
  downloadUrl: string;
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
  search(query: string): Promise<ImageCandidate[]>;
  download(candidate: ImageCandidate, file: string): Promise<void>;
}

export interface FootageCandidate extends ImageCandidate {
  durationSec: number;
}

export interface FootageSearch {
  readonly name: string;
  search(query: string): Promise<FootageCandidate[]>;
  /** Fetches the whole (web-sized) film once; it is cut locally. Archives throttle seeking over HTTP. */
  download(candidate: FootageCandidate, file: string): Promise<void>;
}
