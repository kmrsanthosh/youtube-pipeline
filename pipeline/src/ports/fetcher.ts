// Fetching and snapshotting sources, and structured data connectors.
import type { DataSeries } from "../schemas";

export interface FetchedDoc {
  url: string;
  finalUrl: string;
  title: string;
  text: string;
  contentType: string;
  /** The original bytes, for PDFs: kept beside the text copy as evidence. */
  raw?: Uint8Array;
}

export interface Fetcher {
  /** Downloads a page and returns its readable text. Throws on failure. */
  fetchText(url: string): Promise<FetchedDoc>;
}

export interface DataConnector {
  readonly name: string;
  /** Annual financial series for a US-listed ticker (revenue, net income, ...). */
  companySeries(ticker: string): Promise<DataSeries[]>;
}
