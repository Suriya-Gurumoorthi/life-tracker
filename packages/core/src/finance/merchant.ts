/**
 * Turns raw bank narrations into a clean merchant name and a stable key.
 *   "UPI/DR/412345678901/SWIGGY/YESB/swiggy.upi@ybl/Payment" → "Swiggy"
 *   "POS 4567XXXX1234 AMAZON PAY INDIA" → "Amazon Pay India"
 *   "NEFT-HDFC0000123-ACME TECHNOLOGIES PVT LTD-SALARY" → "Acme Technologies"
 */

const KNOWN_BRANDS: Array<[RegExp, string]> = [
  [/swiggy ?instamart|instamart/i, "Swiggy Instamart"],
  [/swiggy/i, "Swiggy"],
  [/zomato/i, "Zomato"],
  [/zepto/i, "Zepto"],
  [/blinkit|grofers/i, "Blinkit"],
  [/bigbasket|big basket/i, "BigBasket"],
  [/amazon ?pay/i, "Amazon Pay"],
  [/amazon|amzn/i, "Amazon"],
  [/flipkart/i, "Flipkart"],
  [/myntra/i, "Myntra"],
  [/\buber\b/i, "Uber"],
  [/\bola\b|olacabs|ani technologies/i, "Ola"],
  [/rapido/i, "Rapido"],
  [/netflix/i, "Netflix"],
  [/spotify/i, "Spotify"],
  [/hotstar|jiocinema|jiohotstar/i, "JioHotstar"],
  [/youtube/i, "YouTube Premium"],
  [/\bjio\b|reliance jio/i, "Jio"],
  [/airtel/i, "Airtel"],
  [/irctc/i, "IRCTC"],
  [/makemytrip/i, "MakeMyTrip"],
  [/bookmyshow/i, "BookMyShow"],
  [/zerodha/i, "Zerodha"],
  [/groww/i, "Groww"],
  [/starbucks/i, "Starbucks"],
  [/dmart|d-mart|avenue supermarts/i, "DMart"],
  [/pharmeasy/i, "PharmEasy"],
  [/apollo/i, "Apollo Pharmacy"],
  [/\bcred\b|cred club/i, "CRED"],
  [/cult\.?fit|cultfit/i, "cult.fit"],
  [/indian ?oil|\biocl\b/i, "Indian Oil"],
  [/bharat petroleum|\bbpcl\b/i, "Bharat Petroleum"],
  [/\bhpcl\b|hindustan petroleum/i, "HP Petrol"],
  [/bescom/i, "BESCOM"],
  [/tangedco|tneb/i, "TANGEDCO"],
  [/\blic\b/i, "LIC"],
];

const NOISE = new Set([
  "upi", "dr", "cr", "pos", "neft", "imps", "rtgs", "ach", "nach", "ecs", "mmt", "inb", "ib", "billpay", "bbps",
  "payment", "paid", "pay", "txn", "ref", "to", "from", "by", "via", "for", "the", "a", "an", "of", "at",
  "pvt", "ltd", "private", "limited", "india", "llp", "co", "inc", "com", "www", "in",
  "debit", "credit", "card", "purchase", "transfer", "trf", "tfr", "collect", "request", "mandate", "autopay",
  "ybl", "okaxis", "okhdfcbank", "okicici", "oksbi", "paytm", "axl", "ibl", "apl", "upi@", "razorpay", "payu", "cashfree", "billdesk", "ccavenue",
  "yesb", "hdfc", "icic", "sbin", "utib", "kkbk", "barb", "punb", "idib", "indb", "cnrb", "ubin",
]);

export interface NormalisedMerchant {
  name: string;
  /** Lowercase, punctuation-free key used for grouping and learned rules. */
  key: string;
}

export function normaliseMerchant(raw: string): NormalisedMerchant {
  const text = raw.trim();
  for (const [re, name] of KNOWN_BRANDS) if (re.test(text)) return { name, key: keyOf(name) };

  // Pull the handle out of a UPI VPA such as "rahul.sharma@okicici".
  const vpa = text.match(/([a-z0-9._-]+)@[a-z]+/i);
  const tokens = text
    .replace(/[a-z0-9._-]+@[a-z]+/gi, vpa?.[1] ? ` ${vpa[1].replace(/[._-]/g, " ")} ` : " ")
    .split(/[\/\-|:*#,]+|\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .filter((t) => !/^\d+$/.test(t))
    .filter((t) => !/^[x\d]{4,}$/i.test(t))
    .filter((t) => !/^[a-z]{4}0[a-z0-9]{6}$/i.test(t)) // IFSC
    .filter((t) => !NOISE.has(t.toLowerCase()))
    .filter((t) => /[a-z]/i.test(t) && t.length > 1);

  const seen = new Set<string>();
  const unique = tokens.filter((t) => (seen.has(t.toLowerCase()) ? false : (seen.add(t.toLowerCase()), true)));
  const picked = unique.slice(0, 3).join(" ").trim();
  const name = picked ? titleCase(picked) : titleCase(text.slice(0, 40)) || "Unknown";
  return { name, key: keyOf(name) };
}

export function keyOf(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length <= 2 && w !== "of" ? w.toUpperCase() : w[0]!.toUpperCase() + w.slice(1)))
    .join(" ");
}
