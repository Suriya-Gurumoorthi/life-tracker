/**
 * The default category set, tuned for Indian households. Users can rename,
 * hide or add categories; system categories are identified by slug so rules
 * and AI prompts stay stable across renames.
 */
export type CategoryKind = "expense" | "income" | "transfer";

export interface CategoryPreset {
  slug: string;
  name: string;
  group: string;
  kind: CategoryKind;
  icon: string;
  /** Excluded from "spending" totals (transfers, investments, card payments). */
  excludeFromSpending?: boolean;
}

export const CATEGORY_PRESETS: CategoryPreset[] = [
  // Income
  { slug: "salary", name: "Salary", group: "Income", kind: "income", icon: "briefcase" },
  { slug: "freelance", name: "Freelance and business", group: "Income", kind: "income", icon: "laptop" },
  { slug: "interest", name: "Interest and dividends", group: "Income", kind: "income", icon: "percent" },
  { slug: "refund", name: "Refunds and cashback", group: "Income", kind: "income", icon: "undo-2" },
  { slug: "other_income", name: "Other income", group: "Income", kind: "income", icon: "plus-circle" },
  // Home
  { slug: "rent", name: "Rent", group: "Home", kind: "expense", icon: "home" },
  { slug: "maintenance", name: "Maintenance and repairs", group: "Home", kind: "expense", icon: "wrench" },
  { slug: "electricity", name: "Electricity", group: "Home", kind: "expense", icon: "zap" },
  { slug: "water_gas", name: "Water and gas", group: "Home", kind: "expense", icon: "flame" },
  { slug: "internet", name: "Internet and DTH", group: "Home", kind: "expense", icon: "wifi" },
  { slug: "household_help", name: "Household help", group: "Home", kind: "expense", icon: "users" },
  // Food
  { slug: "groceries", name: "Groceries", group: "Food", kind: "expense", icon: "shopping-basket" },
  { slug: "food_delivery", name: "Food delivery", group: "Food", kind: "expense", icon: "bike" },
  { slug: "dining_out", name: "Dining out", group: "Food", kind: "expense", icon: "utensils" },
  { slug: "coffee_snacks", name: "Coffee and snacks", group: "Food", kind: "expense", icon: "coffee" },
  // Transport
  { slug: "fuel", name: "Fuel", group: "Transport", kind: "expense", icon: "fuel" },
  { slug: "cabs", name: "Cabs and autos", group: "Transport", kind: "expense", icon: "car-taxi-front" },
  { slug: "public_transport", name: "Metro, bus and train", group: "Transport", kind: "expense", icon: "train-front" },
  { slug: "vehicle", name: "Vehicle service and tolls", group: "Transport", kind: "expense", icon: "car" },
  // Bills
  { slug: "mobile", name: "Mobile recharge", group: "Bills", kind: "expense", icon: "smartphone" },
  { slug: "subscriptions", name: "Subscriptions and streaming", group: "Bills", kind: "expense", icon: "tv" },
  { slug: "insurance", name: "Insurance", group: "Bills", kind: "expense", icon: "shield" },
  { slug: "emi", name: "EMI and loan payments", group: "Bills", kind: "expense", icon: "landmark" },
  // Lifestyle
  { slug: "shopping", name: "Shopping", group: "Lifestyle", kind: "expense", icon: "shopping-bag" },
  { slug: "clothing", name: "Clothing", group: "Lifestyle", kind: "expense", icon: "shirt" },
  { slug: "electronics", name: "Electronics", group: "Lifestyle", kind: "expense", icon: "monitor-smartphone" },
  { slug: "entertainment", name: "Movies and events", group: "Lifestyle", kind: "expense", icon: "clapperboard" },
  { slug: "personal_care", name: "Personal care", group: "Lifestyle", kind: "expense", icon: "sparkles" },
  { slug: "travel", name: "Travel and stays", group: "Lifestyle", kind: "expense", icon: "plane" },
  // Health and growth
  { slug: "medicines", name: "Medicines", group: "Health", kind: "expense", icon: "pill" },
  { slug: "doctor", name: "Doctor and tests", group: "Health", kind: "expense", icon: "stethoscope" },
  { slug: "fitness", name: "Fitness", group: "Health", kind: "expense", icon: "dumbbell" },
  { slug: "education", name: "Education", group: "Growth", kind: "expense", icon: "graduation-cap" },
  // People
  { slug: "family", name: "Family support", group: "People", kind: "expense", icon: "heart-handshake" },
  { slug: "gifts", name: "Gifts and donations", group: "People", kind: "expense", icon: "gift" },
  // Money admin
  { slug: "fees", name: "Bank fees and charges", group: "Money", kind: "expense", icon: "receipt" },
  { slug: "taxes", name: "Taxes", group: "Money", kind: "expense", icon: "file-text" },
  { slug: "cash_withdrawal", name: "Cash withdrawal", group: "Money", kind: "transfer", icon: "banknote", excludeFromSpending: true },
  { slug: "investments", name: "Investments and SIP", group: "Money", kind: "transfer", icon: "trending-up", excludeFromSpending: true },
  { slug: "card_payment", name: "Credit card payment", group: "Money", kind: "transfer", icon: "credit-card", excludeFromSpending: true },
  { slug: "transfer", name: "Transfer between accounts", group: "Money", kind: "transfer", icon: "arrow-left-right", excludeFromSpending: true },
  { slug: "uncategorised", name: "Uncategorised", group: "Other", kind: "expense", icon: "circle-help" },
];

export const CATEGORY_GROUP_ORDER = ["Income", "Home", "Food", "Transport", "Bills", "Lifestyle", "Health", "Growth", "People", "Money", "Other"];

/**
 * Merchant keywords → category slug. Matched against a normalised, lowercased
 * description. Ordered: first match wins, so put specific phrases first.
 */
export const KEYWORD_CATEGORY: Array<[RegExp, string]> = [
  [/\bsalary\b|\bsal cr\b|payroll/, "salary"],
  [/\binterest\b|\bint\.? ?pd\b|dividend/, "interest"],
  [/refund|cashback|reversal/, "refund"],
  [/credit card (bill|payment)|cc ?payment|card ?payment|bbps.*card|cred club|\bcred\b/, "card_payment"],
  [/\batm\b|cash withdrawal|\bcwdr\b|nwd/, "cash_withdrawal"],
  [/zerodha|groww|kuvera|coin by|\bsip\b|mutual fund|\bmf\b|nps\b|\bppf\b|smallcase|indmoney/, "investments"],
  [/swiggy(?! ?instamart)|zomato|eatsure|box8|faasos|domino|pizza hut|kfc|mcdonald|burger king/, "food_delivery"],
  [/instamart|zepto|blinkit|bigbasket|big basket|\bdmart\b|d-mart|jiomart|more retail|reliance fresh|nature'?s basket|spencer|grocer|kirana|milk|dairy|vegetable/, "groceries"],
  [/starbucks|third wave|blue tokai|\bccd\b|cafe coffee day|chai|tea|bakery|cafe|coffee/, "coffee_snacks"],
  [/dinner|lunch|breakfast|brunch|restaurant|dineout|brewpub|eazydiner|barbeque|\bbar\b|brew|kitchen|dhaba|biryani|hotel (?!booking)/, "dining_out"],
  [/\buber\b|\bola\b|rapido|blusmart|namma yatri|auto ?rickshaw|\bcab\b|taxi/, "cabs"],
  [/\bmetro\b|\bbmtc\b|\bbest bus\b|\bmtc\b|irctc|railway|redbus|\bbus\b/, "public_transport"],
  [/petrol|diesel|indian ?oil|\biocl?\b|bharat petroleum|\bbpcl\b|\bhpcl\b|hp petrol|shell|\bfuel\b/, "fuel"],
  [/fastag|toll|parking|car service|bike service|vehicle|tyre/, "vehicle"],
  [/makemytrip|goibibo|cleartrip|ixigo|indigo|air india|vistara|akasa|spicejet|airbnb|oyo|booking\.com|agoda|treebo|flight|hotel booking/, "travel"],
  [/\bjio\b|airtel(?! xstream)|vodafone|\bvi\b recharge|\bbsnl\b|recharge|prepaid/, "mobile"],
  [/act fibernet|airtel xstream|hathway|tata play|dish ?tv|sun direct|broadband|fiber|fibre/, "internet"],
  [/netflix|hotstar|jiocinema|prime video|amazon prime|spotify|youtube premium|zee5|sonyliv|apple\.com|icloud|google one|chatgpt|openai|notion|subscription/, "subscriptions"],
  [/bescom|tneb|tangedco|msedcl|mseb|adani electricity|tata power|bses|cesc|electricity|power bill/, "electricity"],
  [/water bill|bwssb|indane|bharat gas|hp gas|\blpg\b|piped gas|mahanagar gas|igl/, "water_gas"],
  [/\brent\b|nobroker|nestaway|housing\.com|landlord/, "rent"],
  [/maintenance|society|plumber|electrician|urban company|urbanclap/, "maintenance"],
  [/maid|cook|driver salary|househelp|household help/, "household_help"],
  [/\blic\b|insurance|policybazaar|acko|digit insurance|hdfc ergo|star health|icici lombard|max life|premium/, "insurance"],
  [/\bemi\b|loan|bajaj finserv|home credit|nach.*(hdfc|icici|sbi|axis) ?(ltd|bank)?/, "emi"],
  [/apollo|pharmeasy|\b1mg\b|tata 1mg|netmeds|medplus|pharmacy|chemist|medical/, "medicines"],
  [/practo|hospital|clinic|diagnostic|thyrocare|lal path|dr\.? |doctor|dental/, "doctor"],
  [/cult\.?fit|cultfit|gym|yoga|fitness|decathlon/, "fitness"],
  [/udemy|coursera|unacademy|byju|school fee|college|tuition|books|kindle/, "education"],
  [/bookmyshow|\bpvr\b|inox|cinepolis|district|concert|event/, "entertainment"],
  [/myntra|ajio|zudio|westside|h&m|zara|max fashion|pantaloons|uniqlo|clothing/, "clothing"],
  [/croma|reliance digital|vijay sales|apple store|samsung|oneplus|mi store/, "electronics"],
  [/nykaa|salon|barber|spa|lakme|grooming|parlour/, "personal_care"],
  [/amazon|flipkart|meesho|snapdeal|tata cliq|ikea|pepperfry|shopping/, "shopping"],
  [/donation|charity|temple|church|mosque|gurudwara|ngo|giveindia|gift/, "gifts"],
  [/\bmom\b|\bdad\b|amma|appa|mother|father|parents|family/, "family"],
  [/gst|income tax|tds|advance tax|property tax/, "taxes"],
  [/charges|annual fee|late fee|penalty|sms alert|chrg|\bfee\b/, "fees"],
];

export function categoriseByKeyword(text: string): string | null {
  const t = text.toLowerCase();
  for (const [re, slug] of KEYWORD_CATEGORY) if (re.test(t)) return slug;
  return null;
}
