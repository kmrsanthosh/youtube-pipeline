// Image, stock-footage and AI-generation ports. Only the archival-photo port has an adapter so far
// (Wikimedia Commons, no key needed); stock and AI adapters join when their API keys exist.

export interface ImageCandidate {
  title: string;
  pageUrl: string;
  downloadUrl: string;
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
