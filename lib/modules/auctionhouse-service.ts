const AUCTIONHOUSE_BASE_URL = "https://auctionhouse.tk.gg/api";
const FOREVER_PVP_HORDE_MARKET = "us-2-113";

interface AuctionHouseMarketOverview {
  t?: number | null;
  house?: {
    snapshot?: number | null;
  };
  f: string[];
  items: Array<{
    id: number;
    o: Array<number | null>;
  }>;
}

export interface AhItemPriceResult {
  itemId: number;
  price: number;
  quantity: number | null;
  lastUpdated: number | null;
  market: string;
  ok: boolean;
}

export async function fetchItemPricesFromAuctionHouse(
  itemIds: number[],
): Promise<AhItemPriceResult[]> {
  const requestedIds = Array.from(new Set(itemIds.filter((id) => Number.isSafeInteger(id) && id > 0)));
  if (requestedIds.length === 0) {
    return [];
  }

  const response = await fetch(`${AUCTIONHOUSE_BASE_URL}/m/${FOREVER_PVP_HORDE_MARKET}`, {
    method: "GET",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Auction House respondeu com HTTP ${response.status}.`);
  }

  const data = (await response.json()) as AuctionHouseMarketOverview;
  if (!Array.isArray(data.f) || !Array.isArray(data.items)) {
    throw new Error("Resposta inválida da API do Auction House.");
  }

  const askIndex = data.f.indexOf("ask");
  if (askIndex < 0) {
    throw new Error("A resposta do Auction House não contém o preço ask.");
  }

  const listedIndex = data.f.indexOf("listed");
  const snapshotAt =
    typeof data.t === "number" && Number.isFinite(data.t)
      ? data.t
      : typeof data.house?.snapshot === "number" && Number.isFinite(data.house.snapshot)
        ? data.house.snapshot
        : null;
  const itemsById = new Map(data.items.map((item) => [item.id, item]));

  return requestedIds.map((itemId) => {
    const item = itemsById.get(itemId);
    const price = item?.o[askIndex];
    const quantity = listedIndex >= 0 ? item?.o[listedIndex] : null;
    const ok = typeof price === "number" && Number.isFinite(price) && price > 0;

    return {
      itemId,
      price: ok ? price : 0,
      quantity: typeof quantity === "number" && Number.isFinite(quantity) ? quantity : null,
      lastUpdated: snapshotAt,
      market: FOREVER_PVP_HORDE_MARKET,
      ok,
    };
  });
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
