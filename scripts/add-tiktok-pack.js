const fs = require("fs");
const path = require("path");

function readJSON(filename) {
  const fullPath = path.join(__dirname, "..", "data", filename);
  return { fullPath, data: JSON.parse(fs.readFileSync(fullPath, "utf8")) };
}

function writeJSON(fullPath, data) {
  fs.writeFileSync(fullPath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function appendUnique(targetArr, additions, keyFn) {
  const existing = new Set(targetArr.map(keyFn));
  let added = 0;
  for (const item of additions) {
    const key = keyFn(item);
    if (!existing.has(key)) {
      targetArr.push(item);
      existing.add(key);
      added++;
    }
  }
  return added;
}

/* ==========================================================================
   1. data.json — Family Feud + 800-pt General Knowledge TikTok Row
   ========================================================================== */
const TIKTOK_FEUD = [
  {
    id: "ff-tt1",
    question: "Name a classic TikTok trend or challenge almost everyone tried or watched.",
    answers: [
      { text: "Amapiano / Dance Challenges", points: 36 },
      { text: "Get Ready With Me (GRWM)", points: 21 },
      { text: "Suspect Challenge", points: 16 },
      { text: "Lip-Syncing / Viral Audios", points: 12 },
      { text: "Cooking / Recipe Hacks", points: 9 },
      { text: "Try Not To Laugh / Filters", points: 6 }
    ]
  },
  {
    id: "ff-tt2",
    question: "Name something people always write in TikTok comments when a video blows up.",
    answers: [
      { text: "Drop the Song Name!", points: 32 },
      { text: "Part 2 Please / Storytime", points: 24 },
      { text: "Tagging a Friend", points: 18 },
      { text: "SA TikTok Never Disappoints", points: 12 },
      { text: "Viral Slang (Clock It / 6-7)", points: 9 },
      { text: "Who Else Is Watching at 2 AM?", points: 5 }
    ]
  },
  {
    id: "ff-tt3",
    question: "Name a type of TikTok video that ruins your sleep schedule at 2 AM.",
    answers: [
      { text: "Drama / Storytimes (Part 1 of 12)", points: 33 },
      { text: "Comedy Skits & Memes", points: 24 },
      { text: "Amapiano & Dance Battles", points: 17 },
      { text: "Food / Mukbang / Recipes", points: 12 },
      { text: "Cute Pets & Funny Cats", points: 8 },
      { text: "Weird Facts / Conspiracies", points: 6 }
    ]
  },
  {
    id: "ff-tt4",
    question: "Name a sign that someone spends WAY too much time on TikTok.",
    answers: [
      { text: "Using Slang Like '6-7' or 'Cortisol Spike'", points: 31 },
      { text: "Quoting Viral Audios in Real Life", points: 25 },
      { text: "Doing Random Dance Moves in Public", points: 18 },
      { text: "Saying 'Nothing Beats a Jet2 Holiday'", points: 12 },
      { text: "Filming Their Food Before Eating", points: 8 },
      { text: "Buying Random Viral Gadgets", points: 6 }
    ]
  }
];

const TIKTOK_GK_800 = {
  "Mzansi & Africa": [
    {
      points: 800,
      question: "Which viral 2025 South African Amapiano hit by CIZA, Jazzworx, and Thukuthela dominated TikTok's Songs of Summer SA chart?",
      options: ["Isaka (6am)", "Tshwala Bam", "Mnike", "Water"],
      answer: "Isaka (6am)",
      explain: "'Isaka (6am)' became one of South Africa's most-used TikTok grooves alongside Khadeair's 'Magumba'."
    }
  ],
  "Science & Tech": [
    {
      points: 800,
      question: "In the viral 2026 TikTok 'cortisol spike' meme, what actually IS cortisol inside the human body?",
      options: ["A sleep vitamin", "A stress hormone", "A muscle protein", "A brain nerve"],
      answer: "A stress hormone",
      explain: "Released by the adrenal glands, cortisol triggers your fight-or-flight response during stress."
    }
  ],
  "Movies & Culture": [
    {
      points: 800,
      question: "Which 2025 movie caused wild TikTok cinema chaos whenever Jack Black shouted 'Chicken Jockey!'?",
      options: ["Sonic the Hedgehog 3", "A Minecraft Movie", "Super Mario Bros. 2", "Five Nights at Freddy's 2"],
      answer: "A Minecraft Movie",
      explain: "Audiences filmed themselves cheering and throwing popcorn during the baby-zombie-on-a-chicken fight scene."
    }
  ],
  "Sports & Games": [
    {
      points: 800,
      question: "Which viral nonsense number phrase—sparked by a rap track and a youth basketball clip—was named Dictionary.com's 2025 Word of the Year?",
      options: ["4-20", "6-7", "7×7", "10-10"],
      answer: "6-7",
      explain: "Originating from Skrilla's 'Doot Doot (6 7)', the intentionally meaningless catchphrase took over TikTok globally."
    }
  ],
  "World & History": [
    {
      points: 800,
      question: "The viral late-2025 TikTok trend 'Wabi-Sabi'—celebrating charm in imperfect things—comes from the philosophy of which country?",
      options: ["South Korea", "Sweden", "Japan", "Greece"],
      answer: "Japan",
      explain: "Wabi-sabi finds quiet beauty in imperfection, aging, and impermanence."
    }
  ]
};

/* ==========================================================================
   2. games-extra.json — 30s, Higher/Lower, Bluff, Chameleon, Herd
   ========================================================================== */
const TIKTOK_THIRTY_SECONDS = [
  { category: "TikTok Viral Eras", items: ["6-7", "Nothing Beats a Jet2 Holiday", "Chill Guy", "Italian Brainrot", "Suspect Challenge"] },
  { category: "2026 TikTok Slang", items: ["Cortisol Spike", "Mogging", "Polyester", "That's So AI", "Lowkenuinely"] },
  { category: "SA TikTok Hits", items: ["Xigubu", "Isaka (6am)", "Biri Marung", "Sixty60 RC Bike", "Love Is Blind SA"] },
  { category: "TikTok Classics", items: ["Jerusalema Challenge", "For You Page (FYP)", "CapCut Template", "GRWM", "Storytime Part 2"] }
];

const TIKTOK_HIGHER_LOWER = [
  {
    metric: "Total TikTok Hashtag Views (Late 2026)",
    a: { name: "#tiktoksouthafrica", value: 90.9, display: "90.9B views" },
    b: { name: "#sama28", value: 326.3, display: "326.3B views" },
    fact: "South African music and entertainment hashtags pull hundreds of billions of cumulative TikTok views!"
  },
  {
    metric: "100 Men vs. 1 Gorilla — Combined Weight",
    a: { name: "1 Adult Silverback Gorilla", value: 180, display: "~180 kg" },
    b: { name: "100 Average Adult Men Combined", value: 7500, display: "~7,500 kg" },
    fact: "Even though a gorilla is massively stronger pound-for-pound, 100 men outweigh it more than 40-to-1!"
  },
  {
    metric: "Year the Viral Trend Peaked",
    a: { name: "Jerusalema Dance Challenge", value: 2020, display: "2020" },
    b: { name: "6-7 Meme", value: 2025, display: "2025" },
    fact: "Five years apart—from pandemic lockdown dances to pure 2025 Gen-Z/Alpha absurdity."
  },
  {
    metric: "Year the Viral SA Song Blew Up",
    a: { name: "Tyla – 'Water'", value: 2023, display: "2023" },
    b: { name: "CIZA, Jazzworx & Thukuthela – 'Isaka (6am)'", value: 2025, display: "2025" },
    fact: "Both tracks turned TikTok dance videos into massive global streaming milestones for South Africa."
  }
];

const TIKTOK_BLUFF = [
  { prompt: "The viral 2025 audio 'Nothing beats a Jet2 holiday' came from a UK travel commercial featuring a song by _____.", answer: "Jess Glynne" },
  { prompt: "In 2026 TikTok slang, calling something '_____' became shorthand for calling it cheap, generic, or inauthentic.", answer: "Polyester" },
  { prompt: "In the 2025 'Italian Brainrot' TikTok trend, the AI shark wearing blue Nike sneakers is called _____.", answer: "Tralalero Tralala" },
  { prompt: "The viral 2026 TikTok warning phrase 'The _____ are getting louder' means something bad or inevitable is coming.", answer: "Saxophones" }
];

const TIKTOK_CHAMELEON = [
  {
    category: "TikTok Memes & Trends",
    words: ["6-7", "Jet2 Holiday", "Chill Guy", "Chicken Jockey", "Suspect Challenge", "Italian Brainrot", "100 Men vs Gorilla", "Coldplay Kiss Cam", "Group 7", "Wabi-Sabi", "My Shayla", "Great Lock-In", "Boy Man Kebab", "Xigubu Dance", "GRWM", "Storytime"]
  },
  {
    category: "TikTok Slang Dictionary",
    words: ["Cortisol Spike", "Mogging", "Looksmaxxing", "Polyester", "That's So AI", "Lowkenuinely", "Clock It", "I Know Ball", "Flow State", "7×7=49", "Mbappé Special", "Quiet on the Creek", "Nonchalant", "Delulu", "Rizz", "Aura"]
  }
];

const TIKTOK_HERD = [
  "Who wins in a fair fight: 100 average men or 1 silverback gorilla?",
  "What is the #1 most unforgettable TikTok sound or meme of all time?",
  "Which TikTok slang word are you MOST tired of hearing in real life?",
  "What is the #1 best South African TikTok dance challenge ever?",
  "What kind of TikTok video makes you scroll past in less than ONE second?"
];

/* ==========================================================================
   3. games-chaos.json — Fetch, Rage Bait, Number Panic, Brain Cell, Vibe Check
   ========================================================================== */
const TIKTOK_FETCH = [
  { item: "Something 'Wabi-Sabi' (visibly chipped, crooked, or worn-out)", twist: "You must present it dramatically and explain why its flaw makes it special!" },
  { item: "Something that screams 'Polyester' (super generic or cheap-looking)", twist: "Host judges who brought the most 'Polyester' item!" },
  { item: "Any kitchen item — then freeze in the 'Just a Chill Guy' pose!", twist: "Hands relaxed, calm smirk, zero blinking!" },
  { item: "One item for 'The Great Lock-In' (fitness, study, or water bottle)", twist: "First runner back ready to lock in wins!" }
];

const TIKTOK_RAGE_BAIT = [
  { take: "100 average unarmed men would EASILY defeat 1 silverback gorilla—it wouldn't even be close.", role: "DEFEND TEAM 100 MEN" },
  { take: "Anyone still shouting '6-7' in 2026 should immediately have their Wi-Fi password changed.", role: "BAN '6-7' FOREVER" },
  { take: "Throwing popcorn during 'Chicken Jockey' at the cinema was peak culture and staff overreacted.", role: "DEFEND CINEMA CHAOS" },
  { take: "Italian Brainrot memes are actually way funnier than classic 2010s memes.", role: "DEFEND ITALIAN BRAINROT" },
  { take: "People who call everything 'That's so AI' or 'Polyester' are just haters with no personality.", role: "ROAST THE SLANG POLICE" },
  { take: "South African TikTok is objectively the funniest corner of the entire internet—nobody else comes close.", role: "DEFEND SA TIKTOK SUPREMACY" }
];

const TIKTOK_NUMBER_PANIC = [
  { submode: "MATH PANIC (Distract Allowed!)", question: "Using 2026 slang '7×7=49' and 2025's '67', what is 49 + 67?", answer: "116", explain: "49 + 60 = 109, plus 7 = 116." },
  { submode: "MATH PANIC (Distract Allowed!)", question: "'Nothing beats a Jet2 holiday—save £50 per person!' How much does a group of 9 people save?", answer: "£450", explain: "9 × £50 = £450." },
  { submode: "CLOSEST NUMBER", question: "In late December 2026, roughly how many TikTok videos used the trending SA Amapiano sound 'Xigubu'?", answer: "148,500", explain: "Around 148.5K videos used 'Xigubu' across South African TikTok in late December 2026." },
  { submode: "MATH PANIC (Distract Allowed!)", question: "100 men show up to fight 1 gorilla, but 28 men chicken out and run home. How many men are left?", answer: "72", explain: "100 − 28 = 72 men." }
];

const TIKTOK_BRAIN_CELL = [
  { tag: "2026 BIOLOGY", question: "People on TikTok joke about getting a 'cortisol spike' during awkward moments. What does real cortisol actually do in your body?", answer: "Raises blood sugar, alertness, and heart rate to handle stress (fight-or-flight).", explain: "Short bursts help you react fast; chronic high cortisol hurts sleep and immunity." },
  { tag: "PSYCHOLOGY", question: "TikTok's 'Flow State' trend celebrates being totally locked into a task. Roughly which decade was 'Flow' first named by psychologist Mihály Csíkszentmihályi?", answer: "The 1970s", explain: "Flow happens when a task's difficulty matches your skill level—challenging enough to focus, not hard enough to panic." },
  { tag: "MEDIA LITERACY", question: "In 2026, 'That's so AI' became a viral insult for fake or low-effort posts. What two-word term describes the web flooding with cheap automated AI content?", answer: "AI Slop", explain: "Spotting AI slop (weird hands, glossy lighting, generic captions) is a core 2026 digital skill." },
  { tag: "2026 SLANG", question: "Decode BOTH 2026 TikTok phrases: What does 'The saxophones are getting louder' mean, and what does 'Quiet on the creek' mean?", answer: "Something bad/inevitable is getting closer; Keep quiet / keep it to yourself.", explain: "Both phrases exploded in search interest across TikTok in 2026." },
  { tag: "WORLD CULTURE", question: "TikTok revived the Japanese term 'Wabi-Sabi' via an old TV clip. What does the philosophy actually teach?", answer: "Finding beauty in imperfection, impermanence, and things that are slightly flawed.", explain: "Think hand-crafted pottery, crooked smiles, or well-loved family heirlooms." }
];

const TIKTOK_VIBE_CHECK = [
  { mission: "THE SUSPECT CHALLENGE", prompt: "One player jogs in place like they're running from the police while their rival narrates a funny, family-friendly 'Suspect!' roast—then swap!" },
  { mission: "SA TIKTOK 10s DANCE SYNC", prompt: "Pick ANY viral SA TikTok dance (Xigubu, Biri Marung, Tshwala Bam, or Jerusalema) and hit 10 seconds completely in sync!" },
  { mission: "JET2 HOLIDAY VOICEOVER", prompt: "Together, perform the most dramatic 'Nothing beats a Jet2 holiday!' commercial voiceover—about something hilariously annoying that happened this week!" },
  { mission: "TYPE A vs. TYPE B", prompt: "Decide in 15 seconds which of you is the super-organized Type A friend and which is the chaotic Type B friend—and give 1 real example each!" },
  { mission: "LOW-CORTISOL NONCHALANT TEST", prompt: "Lock eyes for 15 seconds with ZERO smiling while the rest of the room tries to make you laugh—stay completely 'low cortisol' to win!" }
];

/* ==========================================================================
   APPLY UPDATES SAFELY
   ========================================================================== */
const dataFile = readJSON("data.json");
const ff = appendUnique(dataFile.data.familyFeud, TIKTOK_FEUD, (x) => x.question.toLowerCase());
let gk = 0;
for (const cat of dataFile.data.generalKnowledge) {
  if (TIKTOK_GK_800[cat.category]) {
    gk += appendUnique(cat.questions, TIKTOK_GK_800[cat.category], (x) => x.question.toLowerCase());
  }
}
writeJSON(dataFile.fullPath, dataFile.data);

const extraFile = readJSON("games-extra.json");
const ts = appendUnique(extraFile.data.thirtySeconds, TIKTOK_THIRTY_SECONDS, (x) => x.category.toLowerCase());
const hl = appendUnique(extraFile.data.higherLower, TIKTOK_HIGHER_LOWER, (x) => `${x.a.name}|${x.b.name}`.toLowerCase());
const bl = appendUnique(extraFile.data.bluff, TIKTOK_BLUFF, (x) => x.answer.toLowerCase());
const ch = appendUnique(extraFile.data.chameleon, TIKTOK_CHAMELEON, (x) => x.category.toLowerCase());
const he = appendUnique(extraFile.data.herd, TIKTOK_HERD, (x) => x.toLowerCase());
writeJSON(extraFile.fullPath, extraFile.data);

const chaosFile = readJSON("games-chaos.json");
const fe = appendUnique(chaosFile.data.fetchSprint, TIKTOK_FETCH, (x) => x.item.toLowerCase());
const ra = appendUnique(chaosFile.data.rageBait, TIKTOK_RAGE_BAIT, (x) => x.take.toLowerCase());
const nu = appendUnique(chaosFile.data.numberPanic, TIKTOK_NUMBER_PANIC, (x) => x.question.toLowerCase());
const br = appendUnique(chaosFile.data.brainCell, TIKTOK_BRAIN_CELL, (x) => x.question.toLowerCase());
const vi = appendUnique(chaosFile.data.vibeCheck, TIKTOK_VIBE_CHECK, (x) => x.mission.toLowerCase());
writeJSON(chaosFile.fullPath, chaosFile.data);

console.log("\n=== TIKTOK PAST & PRESENT PACK INSTALLED ===");
console.log(`data.json:        +${ff} Feud, +${gk} General Knowledge (800-pt row)`);
console.log(`games-extra.json: +${ts} 30s, +${hl} Higher/Lower, +${bl} Bluff, +${ch} Chameleon, +${he} Herd`);
console.log(`games-chaos.json: +${fe} Fetch, +${ra} Rage Bait, +${nu} Number Panic, +${br} Brain Cell, +${vi} Vibe Check\n`);