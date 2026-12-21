// SEC EDGAR connector: annual financial series from XBRL company facts.
// SEC requires automated clients to send a User-Agent naming who they are; it is read from
// config.yaml (research.secUserAgent) and the connector is skipped when that is empty.
// Fair-access limit: at most 10 requests a second; this connector makes two per ticker.
import type { DataConnector } from "../ports/fetcher";
import type { DataSeries } from "../schemas";

const CONCEPTS: { tag: string; title: string }[] = [
  { tag: "Revenues", title: "Revenue" },
  { tag: "RevenueFromContractWithCustomerExcludingAssessedTax", title: "Revenue" },
  { tag: "NetIncomeLoss", title: "Net income" },
  { tag: "OperatingIncomeLoss", title: "Operating income" },
  { tag: "CashAndCashEquivalentsAtCarryingValue", title: "Cash and equivalents" },
  { tag: "LongTermDebt", title: "Long-term debt" },
];

interface FactUnit {
  end: string;
  val: number;
  fy?: number;
  fp?: string;
  form?: string;
  frame?: string;
}

export class EdgarConnector implements DataConnector {
  readonly name = "edgar";
  private tickers?: Map<string, string>;

  constructor(private readonly userAgent: string) {
    if (!userAgent.trim()) throw new Error("EDGAR needs research.secUserAgent in config.yaml");
  }

  private async getJson(url: string): Promise<unknown> {
    const res = await fetch(url, {
      headers: { "User-Agent": this.userAgent, Accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`EDGAR HTTP ${res.status} for ${url}`);
    return res.json();
  }

  private async cikFor(ticker: string): Promise<string | undefined> {
    if (!this.tickers) {
      const data = (await this.getJson("https://www.sec.gov/files/company_tickers.json")) as Record<
        string,
        { cik_str: number; ticker: string }
      >;
      this.tickers = new Map(Object.values(data).map((r) => [r.ticker.toUpperCase(), String(r.cik_str).padStart(10, "0")]));
    }
    return this.tickers.get(ticker.toUpperCase());
  }

  async companySeries(ticker: string): Promise<DataSeries[]> {
    const cik = await this.cikFor(ticker);
    if (!cik) return [];
    const url = `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`;
    const facts = (await this.getJson(url)) as {
      facts?: { "us-gaap"?: Record<string, { units?: Record<string, FactUnit[]> }> };
    };
    const gaap = facts.facts?.["us-gaap"] ?? {};
    const out: DataSeries[] = [];
    const seenTitles = new Set<string>();
    for (const c of CONCEPTS) {
      if (seenTitles.has(c.title)) continue;
      const usd = gaap[c.tag]?.units?.USD;
      if (!usd?.length) continue;
      // Annual values only: 10-K filings with a calendar-year frame (CY2019, not CY2019Q4I).
      const byYear = new Map<string, number>();
      for (const f of usd) {
        if (f.form !== "10-K" || !f.frame || !/^CY\d{4}I?$/.test(f.frame)) continue;
        byYear.set(f.frame.slice(2, 6), f.val);
      }
      if (byYear.size < 2) continue;
      seenTitles.add(c.title);
      out.push({
        id: "", // assigned by the research stage
        title: `${ticker.toUpperCase()} ${c.title}`,
        unit: "USD",
        source: `SEC EDGAR XBRL company facts (${c.tag}), ${url}`,
        points: [...byYear.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([x, y]) => ({ x, y })),
      });
    }
    return out;
  }
}
