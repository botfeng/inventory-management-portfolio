import type { StockDocumentType } from "@/lib/inventory";

export type AdminStockIntent = {
  type?: StockDocumentType;
  quantity?: number;
  modelHint?: string;
  lengthMm?: number;
};

const chineseDigits: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

function chineseNumber(value: string) {
  if (value === "十") return 10;
  if (value.includes("十")) {
    const [tens, units] = value.split("十");
    return (tens ? chineseDigits[tens] : 1) * 10 + (units ? chineseDigits[units] : 0);
  }
  return chineseDigits[value];
}

function parseQuantity(text: string) {
  const arabic = text.match(/(-?\d+)\s*(?:台|个|件)/);
  if (arabic) return Number(arabic[1]);
  const chinese = text.match(/([零一二两三四五六七八九十]+)\s*(?:台|个|件)/);
  if (chinese) return chineseNumber(chinese[1]);
  return undefined;
}

function parseLengthMm(text: string) {
  const mixedMeters = text.match(/(\d+)\s*米\s*(\d+)/i);
  if (mixedMeters) return Number(mixedMeters[1]) * 1000 + Number(mixedMeters[2]) * 100;
  const meters = text.match(/(\d+(?:\.\d+)?)\s*(?:m|米)(?!m)/i);
  if (meters) return Math.round(Number(meters[1]) * 1000);
  const centimeters = text.match(/(\d+(?:\.\d+)?)\s*(?:cm|厘米)/i);
  if (centimeters) return Math.round(Number(centimeters[1]) * 10);
  const millimeters = text.match(/(\d+)\s*(?:mm|毫米)/i);
  if (millimeters) return Number(millimeters[1]);
  return undefined;
}

export function parseAdminStockIntent(text: string): AdminStockIntent {
  const compact = text.replace(/\s+/g, "");
  let type: StockDocumentType | undefined;
  if (/(盘点|实际库存|库存(?:数量)?(?:改成|设为|是|为))/.test(compact)) type = "COUNT";
  else if (/(出库|发货|销售|卖了|卖掉|售出|库存(?:减少|减去)|减(?:少)?[零一二两三四五六七八九十\d]*(?:台|个|件|条)?(?:库存)?)/.test(compact)) type = "OUT";
  else if (/(入库|进货|到货|收货|库存(?:增加|加上)|加(?:了|入)?[零一二两三四五六七八九十\d]*(?:台|个|件|条)?(?:库存)?)/.test(compact)) type = "IN";
  else if (/(调整|修正|纠错)/.test(compact)) type = "ADJUST";

  const modelHint = text
    .toUpperCase()
    .match(/[A-Z]{1,12}[A-Z0-9]*(?:[-/][A-Z0-9()]+)+/)?.[0];

  return { type, quantity: parseQuantity(compact), modelHint, lengthMm: parseLengthMm(compact) };
}

export function extractProductDescription(text: string) {
  return text
    .replace(/\s+/g, "")
    .replace(/(请|帮我|给我|我要|我想|需要|进行)/g, "")
    .replace(/(入库|进货|到货|收货|出库|发货|销售|卖掉|售出|增加|添加|减少|减去|加上|库存|盘点|调整|修正|加|减)/g, "")
    .replace(/-?\d+(?:\.\d+)?/g, "")
    .replace(/[零一二两三四五六七八九十]+(?=台|个|件|条)/g, "")
    .replace(/(台|个|件|条|款|一些|一批|的)/g, "")
    .replace(/(啊|呀|呢|吧|哦|哈)+$/g, "")
    .replace(/[，。！？、,.!?]/g, "")
    .trim();
}
