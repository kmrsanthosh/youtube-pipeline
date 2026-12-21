// Text-to-speech port. Adapters return the audio file and when each piece of text is spoken,
// as character spans of the input text; the voice stage maps them to script words.

export interface SpokenSpan {
  /** Character offsets into the text that was synthesized. */
  charStart: number;
  charEnd: number;
  startMs: number;
  endMs: number | null;
}

export interface TtsResult {
  durationMs: number;
  spans: SpokenSpan[];
  voice: string;
}

export interface TtsContext {
  /** Neighbouring text, for providers that use it to keep the delivery continuous. */
  previousText?: string;
  nextText?: string;
}

export interface TtsClient {
  readonly name: string;
  /** Writes audio (wav or mp3, per `outFile`'s extension support) and returns timings. */
  synthesize(text: string, outFile: string, ctx?: TtsContext): Promise<TtsResult & { outFile: string }>;
  /** True if the provider takes delivery directions inline ([dry], <emphasis>…</emphasis>). */
  readonly directions?: boolean;
  /** License text for the ledger. */
  readonly license: { text: string; allowsPublishing: boolean };
}
