const AUCTIONHOUSE_BASE_URL = "https://auctionhouse.fyi/api/v1";

export type AhMarket = "forever.normal.horde.us" | "forever.normal.alliance.us" | "forever.pvp.horde.us" | "forever.pvp.alliance.us";

export interface AhPriceResponse {
  market: string;
  item: number;
  row: [price: number | null, quantity: number | null, at: number] | null;
  days: Array<[price: number, quantity: number, at: number]>;
  volume: number[];
  now: number;
  live: boolean;
}

export interface AhItemPriceResult {
  itemId: number;
  price: number;
  quantity: number | null;
  lastUpdated: number | null;
  market: AhMarket;
  live: boolean;
  ok: boolean;
}

const DEFAULT_MARKET: AhMarket = "forever.pvp.horde.us";

export async function fetchItemPricesFromAuctionHouse(
  itemIds: number[],
  market: AhMarket = DEFAULT_MARKET,
): Promise<AhItemPriceResult[]> {
  try {
    const results = await Promise.all(
      itemIds.map(async (itemId) => {
        const preferred = await fetchSingleItemPrice(itemId, market);
        if (preferred.ok) {
          return preferred;
        }

        const fallbackMarkets: AhMarket[] = [
          "forever.normal.horde.us",
          "forever.normal.alliance.us",
          "forever.pvp.alliance.us",
        ];

        for (const fallbackMarket of fallbackMarkets) {
          if (fallbackMarket === market) {
            continue;
          }

          const fallback = await fetchSingleItemPrice(itemId, fallbackMarket);
          if (fallback.ok) {
            return fallback;
          }
        }

        return preferred;
      }),
    );
    return results;
  } catch (error) {
    console.error("Error fetching from AuctionHouse.fyi:", error);
    throw new Error(
      error instanceof Error
        ? error.message
        : "Failed to fetch prices from AuctionHouse.fyi",
    );
  }
}

async function fetchSingleItemPrice(
  itemId: number,
  market: AhMarket,
): Promise<AhItemPriceResult> {
  const url = `${AUCTIONHOUSE_BASE_URL}/ah/${market}/${itemId}`;

  const response = await fetch(url, {
    method: "GET",
    headers: process.env.AUCTIONHOUSE_API_KEY?.trim()
      ? { Authorization: `Bearer ${process.env.AUCTIONHOUSE_API_KEY.trim()}` }
      : undefined,
    cache: "no-store",
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("A chave AUCTIONHOUSE_API_KEY do AuctionHouse.fyi é inválida ou expirou.");
    }

    if (response.status === 403) {
      throw new Error(
        "A chave do AuctionHouse.fyi precisa ter os recursos api.read e prices.live habilitados.",
      );
    }

    if (response.status !== 404) {
      throw new Error(`AuctionHouse.fyi respondeu com HTTP ${response.status}.`);
    }

    return {
      itemId,
      price: 0,
      quantity: null,
      lastUpdated: null,
      market,
      live: false,
      ok: false,
    };
  }

  const data = (await response.json()) as AhPriceResponse;

  if (!data.row || data.row[0] === null) {
    return {
      itemId,
      price: 0,
      quantity: data.row?.[1] ?? null,
      lastUpdated: data.row?.[2] ?? null,
      market,
      live: data.live === true,
      ok: false,
    };
  }

  const [price, quantity, at] = data.row;

  return {
    itemId,
    price,
    quantity,
    lastUpdated: at,
    market,
    live: data.live === true,
    ok: true,
  };
}

export function convertCopperToGoldSilverCopper(copper: number): string {
  if (copper === 0) return "0c";

  const gold = Math.floor(copper / 10000);
  const remainder = copper % 10000;
  const silver = Math.floor(remainder / 100);
  const copperLeft = remainder % 100;

  const parts = [];
  if (gold > 0) parts.push(`${gold}g`);
  if (silver > 0) parts.push(`${silver}s`);
  if (copperLeft > 0) parts.push(`${copperLeft}c`);

  return parts.join(" ");
}
