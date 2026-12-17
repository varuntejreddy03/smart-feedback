// JS sentiment / topic / priority / spam analysis (no external AI service).
// AFINN-style lexicon + college-domain dictionary + phrase rules + negation.

const PHRASES = [
  ["very helpful", 3], ["really helpful", 3], ["faculty helpful", 3],
  ["helpful faculty", 3], ["great teaching", 3], ["excellent teaching", 3],
  ["well explained", 3], ["easy to understand", 2], ["good explanation", 2],
  ["slow lab", -3], ["lab is slow", -3], ["systems are slow", -3],
  ["slow systems", -3], ["slow computers", -3], ["computers are slow", -3],
  ["wifi not working", -3], ["wi-fi not working", -3], ["no wifi", -3],
  ["no wi-fi", -3], ["poor wifi", -3], ["slow wifi", -2], ["slow internet", -2],
  ["not working", -3], ["does not work", -3], ["doesn't work", -3],
  ["not good", -2], ["not helpful", -3], ["not satisfied", -3],
  ["very good", 3], ["very bad", -3], ["very poor", -3], ["very slow", -3],
  ["too expensive", -2], ["overpriced", -2], ["waste of money", -3],
  ["waste of time", -3], ["highly recommend", 3], ["thank you", 2],
  ["well maintained", 2], ["clean and", 1], ["on time", 2],
  ["always late", -3], ["comes late", -2], ["no response", -3],
  ["no placement", -3], ["good placement", 3], ["great placement", 3],
];

const LEXICON = {
  excellent: 3, amazing: 3, awesome: 3, fantastic: 3, outstanding: 3,
  wonderful: 3, brilliant: 3, superb: 3, perfect: 3, best: 3, love: 3,
  loved: 3, great: 2, good: 2, helpful: 2, happy: 2, satisfied: 2,
  nice: 2, clean: 2, friendly: 2, supportive: 2, clear: 2, useful: 2,
  fast: 2, quick: 1, easy: 1, better: 1, improved: 2, improvement: 1,
  comfortable: 2, tasty: 2, delicious: 3, fresh: 1, affordable: 2,
  punctual: 2, regular: 1, polite: 2, knowledgeable: 2, experienced: 1,
  interesting: 2, engaging: 2, practical: 1, modern: 1, spacious: 1,
  quiet: 1, peaceful: 2, safe: 2, hygienic: 2, organized: 2, organised: 2,
  ok: 0, okay: 0, average: 0, fine: 1, decent: 1, normal: 0,
  bad: -2, poor: -2, worst: -3, terrible: -3, horrible: -3, awful: -3,
  slow: -2, dirty: -2, rude: -3, unhelpful: -3, boring: -2, dull: -2,
  difficult: -1, hard: -1, confusing: -2, confused: -2, unclear: -2,
  broken: -3, damaged: -2, faulty: -2, outdated: -2, old: -1,
  expensive: -2, costly: -2, crowded: -2, noisy: -2, hot: -1,
  late: -2, delayed: -2, delay: -2, absent: -2, missing: -2,
  unavailable: -2, insufficient: -2, lack: -2, lacking: -2, shortage: -2,
  problem: -2, problems: -2, issue: -1, issues: -1, complaint: -2,
  disappointed: -3, disappointing: -3, dissatisfied: -3, unhappy: -3,
  angry: -3, frustrated: -3, frustration: -3, useless: -3, pathetic: -3,
  disgusting: -3, unhygienic: -3, stale: -2, tasteless: -2, cold: -1,
  weak: -2, unstable: -2, disconnects: -2, disconnecting: -2, drops: -1,
  hanging: -2, hangs: -2, crash: -2, crashes: -2, error: -2, errors: -2,
  strict: -1, harsh: -2, unfair: -3, biased: -3, ignored: -2,
  ignore: -2, negligence: -3, careless: -2, waste: -2, fraud: -3,
  harassment: -3, unsafe: -3, danger: -3, dangerous: -3, leak: -2,
  leaking: -2, smell: -1, stinking: -3, insects: -2, mosquitoes: -2,
  insufficiently: -2, never: -1, rarely: -1, hardly: -1,
};

const NEGATIONS = new Set(["not", "no", "never", "n't", "dont", "don't",
  "doesnt", "doesn't", "isnt", "isn't", "arent", "aren't", "cannot",
  "can't", "cant", "without", "hardly", "barely"]);

const TOPICS = [
  ["Teaching", ["faculty", "teacher", "teaching", "lecture", "lectures",
    "class", "classes", "subject", "syllabus", "explanation", "professor",
    "sir", "madam", "doubt", "doubts", "notes", "course", "concept",
    "concepts", "attendance", "exam", "exams", "assignment", "assignments"]],
  ["Labs & Systems", ["lab", "labs", "computer", "computers", "system",
    "systems", "pc", "pcs", "software", "hardware", "keyboard", "mouse",
    "monitor", "projector", "equipment", "practical", "practicals"]],
  ["WiFi/Network", ["wifi", "wi-fi", "internet", "network", "broadband",
    "connectivity", "signal", "router", "lan"]],
  ["Canteen", ["canteen", "food", "lunch", "breakfast", "snacks", "snack",
    "meal", "meals", "taste", "menu", "mess", "tea", "coffee", "hygiene"]],
  ["Library", ["library", "book", "books", "reading", "journal", "journals",
    "reference", "librarian"]],
  ["Transport", ["bus", "buses", "transport", "route", "driver", "travel",
    "pickup", "drop"]],
  ["Placement", ["placement", "placements", "company", "companies",
    "interview", "interviews", "internship", "internships", "recruitment",
    "job", "jobs", "package", "training"]],
  ["Hostel", ["hostel", "room", "rooms", "warden", "bed", "bathroom",
    "water", "mess", "stay"]],
  ["Fees", ["fee", "fees", "payment", "pay", "charges", "charge", "cost",
    "price", "refund", "scholarship", "fine"]],
];

const URGENT = ["urgent", "urgently", "immediately", "emergency", "broken",
  "not working", "safety", "unsafe", "dangerous", "harassment", "leaking",
  "no water", "no power", "exam tomorrow", "asap", "critical", "serious"];

const STOP = new Set(("the a an and or but is are was were be been being " +
  "in on at to for of with from by it its this that these those i we you " +
  "they he she my our your their me us them very really quite too also " +
  "so as if then than there here when where which who what how all any " +
  "some more most other into about over after before during should would " +
  "could can will just not no yes have has had do does did get got make " +
  "made please kindly sir madam college students student").split(" "));

function tokenize(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").split(/\s+/)
    .filter(Boolean);
}

export function detectSpam(text) {
  const t = String(text || "").trim();
  if (!t) return true;
  if (/https?:\/\/|www\.|\.com\b|\.xyz\b|bit\.ly|t\.me\//i.test(t)) return true;
  if (/(.)\1{5,}/.test(t)) return true;                    // aaaaaa
  if (/(\b\w+\b)(\s+\1){3,}/i.test(t)) return true;        // word word word word
  const letters = t.replace(/[^a-zA-Z]/g, "");
  if (letters.length >= 12) {
    const vowels = (letters.match(/[aeiouAEIOU]/g) || []).length;
    if (vowels / letters.length < 0.12) return true;       // gibberish consonants
    const upper = (letters.match(/[A-Z]/g) || []).length;
    if (upper / letters.length > 0.9 && t.length > 40) return true; // shouting ad
  }
  if (/\b(free money|earn money|click here|buy now|win prize|lottery|crypto|whatsapp me)\b/i.test(t)) return true;
  return false;
}

export function analyzeComment(text, rating) {
  const raw = String(text || "");
  const lower = " " + raw.toLowerCase() + " ";
  const tokens = tokenize(raw);
  const spam = detectSpam(raw);

  let scoreRaw = 0;
  const matched = new Set();
  for (const [phrase, val] of PHRASES) {
    if (lower.includes(phrase)) { scoreRaw += val; matched.add(phrase); }
  }
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    if (!(w in LEXICON) || LEXICON[w] === 0) continue;
    // skip words already counted inside a matched phrase
    let inPhrase = false;
    for (const p of matched) if (p.split(" ").includes(w)) { inPhrase = true; break; }
    if (inPhrase) continue;
    let val = LEXICON[w];
    // negation within previous 2 tokens flips polarity
    if (NEGATIONS.has(tokens[i - 1]) || NEGATIONS.has(tokens[i - 2])) val = -val;
    // intensifier
    if (["very", "really", "extremely", "so", "too"].includes(tokens[i - 1])) {
      val *= 1.5;
    }
    scoreRaw += val;
  }

  // rating nudges the text score (a 1-star "ok" is not neutral in practice)
  const r = Number(rating);
  if (r >= 1 && r <= 5) scoreRaw += (r - 3) * 0.6;

  const score = Math.round(Math.tanh(scoreRaw / 4) * 100) / 100;
  const sentiment = spam ? "neutral"
    : score > 0.15 ? "positive" : score < -0.15 ? "negative" : "neutral";

  // topic: most keyword hits wins
  let topic = "Other", best = 0;
  const tokenSet = new Set(tokens);
  for (const [name, words] of TOPICS) {
    let hits = 0;
    for (const w of words) if (tokenSet.has(w) || lower.includes(" " + w + " ")) hits++;
    if (hits > best) { best = hits; topic = name; }
  }

  // keywords: sentiment/topic words first, then frequent content words
  const freq = {};
  for (const w of tokens) {
    if (w.length > 3 && !STOP.has(w)) freq[w] = (freq[w] || 0) + 1;
  }
  const keywords = Object.keys(freq)
    .sort((a, b) => {
      const boost = (w) => (w in LEXICON ? 2 : 0) + freq[w];
      return boost(b) - boost(a);
    })
    .slice(0, 5);

  let priority = "Low";
  const urgentHit = URGENT.some((u) => lower.includes(u));
  if (spam) priority = "Low";
  else if (urgentHit && sentiment === "negative") priority = "Urgent";
  else if (sentiment === "negative" && (r <= 2 || score < -0.5)) priority = "High";
  else if (sentiment === "negative" || (sentiment === "neutral" && r <= 2)) priority = "Medium";

  return { sentiment, score, topic, keywords, priority, spam };
}
