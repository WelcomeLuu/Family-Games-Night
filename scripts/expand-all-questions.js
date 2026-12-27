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
   1. EXPAND data.json (Family Feud, SA Lyrics, General Knowledge)
   ========================================================================== */
const NEW_FAMILY_FEUD = [
  {
    id: "ff11",
    question: "Name something you always find inside a South African Gogo's house.",
    answers: [
      { text: "Biscuit Tin Full of Sewing Stuff", points: 33 },
      { text: "Plastic-Covered Couch / Doilies", points: 24 },
      { text: "Framed Family Photos", points: 17 },
      { text: "Rooibos Tea & Enamel Mugs", points: 12 },
      { text: "Vaseline / Vicks VapoRub", points: 9 },
      { text: "Heavy Wool Blankets", points: 5 }
    ]
  },
  {
    id: "ff12",
    question: "Name an excuse people use when cancelling plans at the last minute.",
    answers: [
      { text: "Not Feeling Well / Headache", points: 34 },
      { text: "Family Emergency", points: 23 },
      { text: "Broke / Waiting for Payday", points: 16 },
      { text: "Stuck at Work / Studying", points: 12 },
      { text: "Transport / Car Trouble", points: 9 },
      { text: "Fell Asleep / Exhausted", points: 6 }
    ]
  },
  {
    id: "ff13",
    question: "Name a sound that instantly ruins a peaceful Sunday afternoon.",
    answers: [
      { text: "Lawnmower / Weed-Eater", points: 31 },
      { text: "Neighbour's Loud Music", points: 25 },
      { text: "Barking Dogs", points: 18 },
      { text: "Generator / Inverter Beeping", points: 12 },
      { text: "Kids Screaming", points: 8 },
      { text: "Work Call / Email Ping", points: 6 }
    ]
  },
  {
    id: "ff14",
    question: "Name something you always forget to buy until you get back from the shops.",
    answers: [
      { text: "Bread", points: 30 },
      { text: "Milk", points: 25 },
      { text: "Toilet Paper", points: 18 },
      { text: "Eggs", points: 12 },
      { text: "Electricity / Airtime", points: 9 },
      { text: "Cooking Oil / Salt", points: 6 }
    ]
  },
  {
    id: "ff15",
    question: "Name a classic South African tuckshop or spaza snack.",
    answers: [
      { text: "NikNaks / Simba Chips", points: 35 },
      { text: "Chappies Bubblegum", points: 23 },
      { text: "Ghost Pops", points: 16 },
      { text: "Lunch Bar / Tempo", points: 12 },
      { text: "Wilson's Toffees / Speckled Eggs", points: 9 },
      { text: "Ice Lollies / Sip-Sip", points: 5 }
    ]
  },
  {
    id: "ff16",
    question: "Name something people do in the car when they think nobody is watching.",
    answers: [
      { text: "Singing at Full Volume", points: 37 },
      { text: "Picking Their Nose", points: 24 },
      { text: "Dancing in the Seat", points: 15 },
      { text: "Talking to Themselves", points: 11 },
      { text: "Checking the Mirror", points: 8 },
      { text: "Eating Messily", points: 5 }
    ]
  },
  {
    id: "ff17",
    question: "Name something that instantly starts drama in a family WhatsApp group.",
    answers: [
      { text: "Money / Contributions", points: 32 },
      { text: "Forwarded Fake News", points: 22 },
      { text: "Politics & Religion", points: 18 },
      { text: "Someone Leaving the Group", points: 13 },
      { text: "Blue-Ticking / Ignoring Messages", points: 9 },
      { text: "Arguing Over Event Dates", points: 6 }
    ]
  },
  {
    id: "ff18",
    question: "Name a household item that disappears the second you actually need it.",
    answers: [
      { text: "TV Remote", points: 33 },
      { text: "Phone Charger", points: 25 },
      { text: "Scissors", points: 17 },
      { text: "Car / House Keys", points: 12 },
      { text: "A Working Pen", points: 8 },
      { text: "Matching Socks", points: 5 }
    ]
  },
  {
    id: "ff19",
    question: "Name something Ama2000 (Gen Z) do that confuses older relatives.",
    answers: [
      { text: "Using Internet Slang", points: 31 },
      { text: "Filming TikToks Everywhere", points: 26 },
      { text: "Never Answering Phone Calls", points: 17 },
      { text: "Ordering Everything on Apps", points: 12 },
      { text: "Oversized / Baggy Fashion", points: 9 },
      { text: "Sleeping Until Midday", points: 5 }
    ]
  },
  {
    id: "ff20",
    question: "Name a place where you NEVER want your phone to ring on full volume.",
    answers: [
      { text: "Church", points: 34 },
      { text: "Movie Theatre / Cinema", points: 24 },
      { text: "Funeral", points: 18 },
      { text: "Exam Room / Library", points: 12 },
      { text: "Job Interview", points: 7 },
      { text: "Work Meeting", points: 5 }
    ]
  }
];

const NEW_SA_LYRICS = [
  {
    id: "ly13",
    title: "Waka Waka (This Time for Africa)",
    artist: "Shakira ft. Freshlyground",
    year: 2010,
    genre: "Afro-Pop / World Cup Anthem",
    theme: "The official 2010 FIFA World Cup anthem celebrating African unity and resilience.",
    prompt: "“Tsamina mina, eh eh, waka waka, eh eh...”",
    answer: "“Tsamina mina zangalewa, this time for Africa!”"
  },
  {
    id: "ly14",
    title: "Remember Me",
    artist: "Lucky Dube",
    year: 1990,
    genre: "Reggae",
    theme: "A heartfelt reggae classic from a child calling out to an absent father.",
    prompt: "“Daddy, wherever you are...”",
    answer: "“Remember me, in whatever you do”"
  },
  {
    id: "ly15",
    title: "Shibobo",
    artist: "TKZee",
    year: 1998,
    genre: "Kwaito",
    theme: "An iconic Bafana Bafana football anthem celebrating striker Benni McCarthy.",
    prompt: "“Shibobo, Benni's in the 18 area...”",
    answer: "“The crowd is going wild!”"
  },
  {
    id: "ly16",
    title: "Homeless",
    artist: "Ladysmith Black Mambazo",
    year: 1986,
    genre: "Isicathamiya",
    theme: "A Grammy-winning a cappella masterpiece about struggle, faith, and home.",
    prompt: "“Emaweni webaba...”",
    answer: "“Silale maweni”"
  },
  {
    id: "ly17",
    title: "Loliwe",
    artist: "Zahara",
    year: 2011,
    genre: "Afro-Soul",
    theme: "A soulful Eastern Cape ballad welcoming a symbolic train bringing hope and love.",
    prompt: "“Loliwe, wayidudula nants' itrain...”",
    answer: "“Sondela, sondela”"
  },
  {
    id: "ly18",
    title: "Khona",
    artist: "Mafikizolo ft. Uhuru",
    year: 2013,
    genre: "Afro-House",
    theme: "A massive comeback dance hit celebrating love that never fades.",
    prompt: "“Khona, khona, khona...”",
    answer: "“Uthando lwakho lukhona”"
  },
  {
    id: "ly19",
    title: "Hell Naw",
    artist: "Nasty C",
    year: 2016,
    genre: "SA Hip-Hop",
    theme: "A breakout youth anthem about refusing to quit or lower your ambition.",
    prompt: "“Should I stop right now?...”",
    answer: "“Hell naw, hell naw!”"
  },
  {
    id: "ly20",
    title: "Doc Shebeleza",
    artist: "Cassper Nyovest",
    year: 2014,
    genre: "SA Hip-Hop",
    theme: "A high-energy tribute to kwaito legend Doc Shebeleza that dominated SA radio.",
    prompt: "“I'm feeling like...”",
    answer: "“Doc Shebeleza!”"
  }
];

const NEW_GK_BY_CATEGORY = {
  "Mzansi & Africa": [
    {
      points: 600,
      question: "What is the local Lozi name for Victoria Falls, which translates to 'The Smoke That Thunders'?",
      options: ["Mosi-oa-Tunya", "uKhahlamba", "Mapungubwe", "Augrabies"],
      answer: "Mosi-oa-Tunya",
      explain: "The spray from Victoria Falls can be seen from over 30 kilometers away."
    },
    {
      points: 700,
      question: "Which UNESCO World Heritage site northwest of Johannesburg has yielded over a third of all early hominid fossils ever found?",
      options: ["Mapungubwe", "Cradle of Humankind", "Richtersveld", "iSimangaliso"],
      answer: "Cradle of Humankind",
      explain: "Sites like Sterkfontein Caves uncovered famous fossils including 'Mrs Ples' and 'Little Foot'."
    }
  ],
  "Science & Tech": [
    {
      points: 600,
      question: "In computing, what does the acronym 'RAM' stand for?",
      options: ["Read Always Memory", "Random Access Memory", "Rapid Array Module", "Runtime Allocation Manager"],
      answer: "Random Access Memory",
      explain: "RAM is fast, temporary memory that holds active apps and data while your device is on."
    },
    {
      points: 700,
      question: "Which precious metal has the chemical symbol 'Au' on the periodic table?",
      options: ["Silver", "Aluminum", "Gold", "Platinum"],
      answer: "Gold",
      explain: "'Au' comes from the Latin word 'aurum', meaning shining dawn."
    }
  ],
  "Movies & Culture": [
    {
      points: 600,
      question: "Which 2009 sci-fi film directed by Neill Blomkamp imagined extraterrestrial refugees living in a Johannesburg township?",
      options: ["Chappie", "Elysium", "District 9", "Arrival"],
      answer: "District 9",
      explain: "Filmed in Soweto and Johannesburg, it earned four Oscar nominations including Best Picture."
    },
    {
      points: 700,
      question: "Who won the inaugural Grammy Award for Best African Music Performance in 2024?",
      options: ["Burna Boy", "Tyla", "Black Coffee", "Wizkid"],
      answer: "Tyla",
      explain: "Johannesburg-born Tyla won the historic category for her global hit 'Water'."
    }
  ],
  "Sports & Games": [
    {
      points: 600,
      question: "Which famous South African ultra-marathon (~89 km) is run annually between Durban and Pietermaritzburg?",
      options: ["Two Oceans Marathon", "Comrades Marathon", "Cape Town Marathon", "Soweto Marathon"],
      answer: "Comrades Marathon",
      explain: "First run in 1921, the direction alternates each year between an 'Up' run and a 'Down' run."
    },
    {
      points: 700,
      question: "How many total squares are on a standard chessboard?",
      options: ["48", "56", "64", "72"],
      answer: "64",
      explain: "An 8 × 8 grid gives 64 alternating light and dark squares."
    }
  ],
  "World & History": [
    {
      points: 600,
      question: "What is the smallest independent country in the world by both land area and population?",
      options: ["Monaco", "San Marino", "Liechtenstein", "Vatican City"],
      answer: "Vatican City",
      explain: "Covering just 0.49 square kilometers inside Rome, it is roughly half the size of a golf course."
    },
    {
      points: 700,
      question: "Which ancient Arab kingdom carved the rose-red rock city of Petra in modern-day Jordan?",
      options: ["Phoenicians", "Nabataeans", "Babylonians", "Persians"],
      answer: "Nabataeans",
      explain: "They built ingenious water channels to turn a desert canyon into a thriving caravan hub."
    }
  ]
};

/* ==========================================================================
   2. EXPAND games-extra.json
   ========================================================================== */
const NEW_THIRTY_SECONDS = [
  { category: "Campus & Uni Life", items: ["NSFAS", "Lecture Hall", "Loadshedding Backup", "All-Nighter", "Student Card"] },
  { category: "2K Internet Culture", items: ["Ghosting", "Voice Note", "Side-Eye", "Blue Ticks", "Algorithm"] },
  { category: "SA TV & Celebs", items: ["Skeem Saam", "Bonang Matheba", "DJ Zinhle", "Generations", "Shaka iLembe"] },
  { category: "Kitchen & Braai", items: ["Air Fryer", "Potjiekos", "Tongs", "Aromat", "Mrs Ball's Chutney"] },
  { category: "African Cities", items: ["Lagos", "Nairobi", "Cairo", "Gaborone", "Cape Town"] },
  { category: "Gaming & Tech", items: ["FIFA / FC", "Minecraft", "Bluetooth", "Hotspot", "Screenshot"] },
  { category: "Music & Dance", items: ["Log Drum", "Kabza De Small", "Gospel Choir", "Headphones", "Karaoke"] },
  { category: "Global Icons", items: ["Beyoncé", "Cristiano Ronaldo", "Elon Musk", "Serena Williams", "Rihanna"] }
];

const NEW_EMOJI_MOVIES = [
  { emojis: "👹 🟢 🐴 🏰", type: "Animated Movie", clue: "An ogre just wants his swamp back.", answer: "Shrek" },
  { emojis: "🤠 🚀 🧸 👦", type: "Animated Movie", clue: "Toys come alive when humans leave the room.", answer: "Toy Story" },
  { emojis: "⚡ 👓 🦉 🪄", type: "Fantasy Series", clue: "The boy who lived goes to Hogwarts.", answer: "Harry Potter" },
  { emojis: "🔵 🌳 👽 🏹", type: "Sci-Fi Blockbuster", clue: "Set on the lush moon Pandora.", answer: "Avatar" },
  { emojis: "💊 🕶️ 🟩 💻", type: "Sci-Fi Classic", clue: "Red pill or blue pill?", answer: "The Matrix" },
  { emojis: "🚲 🧇 💡 👾", type: "TV Series", clue: "80s kids battle the Upside Down.", answer: "Stranger Things" },
  { emojis: "🏎️ 💨 👨‍👩‍👧‍👦 🔥", type: "Action Franchise", clue: "It's all about family.", answer: "Fast & Furious" },
  { emojis: "🏠 😱 🎄 🪤", type: "Holiday Comedy", clue: "Kevin defends his house from two burglars.", answer: "Home Alone" },
  { emojis: "🏴‍☠️ 🧭 🐙 ⚔️", type: "Adventure Movie", clue: "Starring Captain Jack Sparrow.", answer: "Pirates of the Caribbean" },
  { emojis: "🧠 😀 😢 😡", type: "Animated Movie", clue: "Emotions run headquarters inside Riley's mind.", answer: "Inside Out" }
];

const NEW_HIGHER_LOWER = [
  { metric: "Population (2022 SA Census)", a: { name: "Gauteng", value: 15.1, display: "~15.1M people" }, b: { name: "Western Cape", value: 7.4, display: "~7.4M people" }, fact: "Despite being SA's smallest province by land area, Gauteng holds nearly a quarter of the nation's population." },
  { metric: "Mountain Peak Height", a: { name: "Mount Kilimanjaro", value: 5895, display: "5,895 m" }, b: { name: "Mount Everest", value: 8849, display: "8,849 m" }, fact: "Everest stands nearly 3 kilometers higher above sea level than Kilimanjaro." },
  { metric: "Year Launched", a: { name: "WhatsApp", value: 2009, display: "2009" }, b: { name: "Instagram", value: 2010, display: "2010" }, fact: "WhatsApp arrived one year before Instagram launched in October 2010." },
  { metric: "Maximum Adult Weight", a: { name: "African Bush Elephant", value: 6, display: "~6 tonnes" }, b: { name: "Blue Whale", value: 150, display: "~150 tonnes" }, fact: "A blue whale's tongue alone can weigh as much as an entire elephant!" },
  { metric: "Race Distance", a: { name: "Standard Olympic Marathon", value: 42.2, display: "42.2 km" }, b: { name: "Comrades Marathon", value: 89, display: "~89 km" }, fact: "Comrades is more than double the length of a standard marathon." },
  { metric: "Number of Official Languages", a: { name: "South Africa", value: 12, display: "12 languages" }, b: { name: "Zimbabwe", value: 16, display: "16 languages" }, fact: "Zimbabwe's 2013 constitution recognizes 16 official languages, including Sign Language." },
  { metric: "Total Pieces at Start of Game", a: { name: "Chess", value: 32, display: "32 pieces" }, b: { name: "Checkers / Draughts", value: 24, display: "24 pieces" }, fact: "Each chess player starts with 16 pieces versus 12 per player in standard checkers." },
  { metric: "Land Area", a: { name: "Kruger National Park", value: 19623, display: "19,623 km²" }, b: { name: "Lesotho", value: 30355, display: "30,355 km²" }, fact: "Kruger is roughly the size of Israel or Wales, and about two-thirds the size of Lesotho." }
];

const NEW_FLAGS_PLATES = [
  { kind: "plate", code: "BCD 123 FS", theme: "black-white", answer: "Free State", fact: "Free State plates feature a cheetah silhouette and the 'FS' provincial suffix." },
  { kind: "plate", code: "BCD 123 NW", theme: "black-white", answer: "North West", fact: "North West plates carry green/black styling with 'NW'—home to Sun City and Pilanesberg." },
  { kind: "plate", code: "CA 771-402", theme: "black-white", answer: "Cape Town (Western Cape)", fact: "'CA' is South Africa's most famous city prefix, standing for Cape Town." },
  { kind: "plate", code: "BMT 123 M", theme: "black-white", answer: "SA National Defence Force (Military)", fact: "SANDF military vehicles carry the dedicated 'M' registration series." },
  { kind: "flag", emoji: "🇬🇭", answer: "Ghana", fact: "Ghana's black star symbolizes African emancipation and inspired its national team name, the Black Stars." },
  { kind: "flag", emoji: "🇪🇬", answer: "Egypt", fact: "Features the golden Eagle of Saladin centered on red, white, and black horizontal bands." },
  { kind: "flag", emoji: "🇰🇷", answer: "South Korea", fact: "The red-and-blue Taegeuk circle represents cosmic balance, surrounded by four black trigrams." },
  { kind: "flag", emoji: "🇯🇲", answer: "Jamaica", fact: "Jamaica's flag is the only national flag in the world that does not contain red, white, or blue." }
];

const NEW_BLUFF = [
  { prompt: "An octopus has 8 arms, blue blood, and a total of _____ hearts.", answer: "Three" },
  { prompt: "Archaeologists found 3,000-year-old jars of _____ in Egyptian tombs that are still completely safe to eat.", answer: "Honey" },
  { prompt: "South Africa's Vredefort Dome in the Free State is the largest verified _____ on Earth.", answer: "Meteor impact crater" },
  { prompt: "Australian wombats are the only known animals that produce _____ shaped poop.", answer: "Cube" },
  { prompt: "Sharks have existed on Earth longer than _____.", answer: "Trees" },
  { prompt: "An average fluffy white cumulus cloud weighs roughly the same as 100 _____.", answer: "Elephants" },
  { prompt: "Cleopatra lived closer in time to the invention of the _____ than to the building of the Great Pyramid.", answer: "iPhone" },
  { prompt: "Before alarm clocks existed, 'knocker-uppers' in Britain were paid to tap on workers' windows using _____.", answer: "Pea shooters or long sticks" }
];

const NEW_CHAMELEON = [
  { category: "SA Slang & Vibes", words: ["Eish", "Sharp", "Howzit", "Lekker", "Yoh", "Shame", "Now-Now", "Just-Now", "Bru", "Chommie", "Mzansi", "Grootman", "Jol", "Siyavaya", "Hectic", "Wena"] },
  { category: "School & Uni Subjects", words: ["Maths", "Physics", "Computer Science", "History", "Geography", "Accounting", "Life Sciences", "English", "isiZulu", "Economics", "Art", "Music", "Law", "Psychology", "Chemistry", "Statistics"] },
  { category: "Fast Food & Spots", words: ["Nando's", "KFC", "McDonald's", "Steers", "Chicken Licken", "Debonairs", "Roman's Pizza", "Wimpy", "Spur", "Rocomamas", "Galito's", "Burger King", "Pedros", "Mugg & Bean", "Kauai", "Ocean Basket"] },
  { category: "Movies & Series", words: ["Lion King", "Black Panther", "Squid Game", "Money Heist", "Stranger Things", "Avatar", "Titanic", "Shrek", "Spider-Man", "Fast & Furious", "Frozen", "Skeem Saam", "Blood & Water", "Tsotsi", "Harry Potter", "Toy Story"] }
];

const NEW_HERD = [
  "What is the #1 greatest South African party anthem of all time?",
  "What is the most annoying thing drivers do on South African roads?",
  "What is the best ice-cream flavour?",
  "If you could only keep ONE app on your phone forever, which one is it?",
  "What is the best day of the week?",
  "Which South African holiday destination is the ultimate flex?",
  "What is the #1 best street food in Mzansi?",
  "Which celebrity (dead or alive) would you invite to Sunday braai?"
];

/* ==========================================================================
   3. EXPAND games-chaos.json
   ========================================================================== */
const NEW_FETCH_SPRINT = [
  { item: "A sock with a pattern or stripes on it", twist: "Plain black or plain white socks do NOT count!" },
  { item: "Something with an expiry date printed on it", twist: "Bonus respect if it's NOT expired!" },
  { item: "A pillow or couch cushion", twist: "First runner hugging a cushion in front of the TV wins!" },
  { item: "Something with a working zipper", twist: "You must zip it up and down in front of the Host." },
  { item: "A mug or cup with writing or a logo on it", twist: "No glass—plastic or ceramic only so nobody breaks anything!" },
  { item: "A belt, scarf, or shoelace", twist: "Tie it around your wrist before crossing the finish line." },
  { item: "Something heavier than a 2-litre bottle", twist: "Carry it safely—no dropping it on toes!" },
  { item: "A pen AND a piece of paper (write your team name on it!)", twist: "Hand the signed paper to the Host to win." }
];

const NEW_MIC_DROP = [
  { word: "GHOST / GHOSTING", vibe: "2K Pop / R&B / Hip-Hop", example: "Justin Bieber, Ella Mai, or spooky classics." },
  { word: "STAY / HLALA", vibe: "Ballads / Afro-Pop / R&B", example: "Rihanna, Kid LAROI, or SA soul." },
  { word: "DREAM / PHUPHO", vibe: "Gospel / Pop / Hip-Hop", example: "Sing a full line with the word dream!" },
  { word: "SUN / SUMMER", vibe: "Feel-Good Holiday Tracks", example: "Here Comes the Sun, December hits..." },
  { word: "CRY / TEARS", vibe: "Emotional Sing-Off", example: "Maximum drama required!" },
  { word: "PARTY / GROOVE", vibe: "Club & December Anthems", example: "Get the room bouncing!" },
  { word: "ANGEL / NGELOSI", vibe: "Gospel / R&B / Pop", example: "Any genre or language counts." },
  { word: "BACK / BUYELA", vibe: "Throwbacks & 2K Hits", example: "I Want It That Way, Back in Black, SA classics..." }
];

const NEW_RAGE_BAIT = [
  { take: "Cold leftover pizza straight from the fridge tastes BETTER than hot fresh pizza.", role: "DEFEND COLD PIZZA" },
  { take: "Replying with just a single 'K' or 👍 is efficient and people who get mad are too sensitive.", role: "DEFEND DRY TEXTING" },
  { take: "People who play TikToks or take calls on speakerphone in public should get an instant R500 fine.", role: "PROSECUTE SPEAKERPHONE USERS" },
  { take: "Watching every movie and series with subtitles ON is the only correct way to watch TV.", role: "DEFEND SUBTITLES ALWAYS" },
  { take: "Tea completely destroys coffee—coffee drinkers are just addicted to bitter bean water.", role: "DEFEND TEA OVER COFFEE" },
  { take: "After age 21, throwing a massive birthday party is cringe—just go for a quiet dinner.", role: "DEFEND QUIET BIRTHDAYS" },
  { take: "Breakfast is the most overrated meal of the day and skipping straight to lunch is superior.", role: "DEFEND SKIPPING BREAKFAST" },
  { take: "If you borrow someone's phone charger and leave the room with it, you're basically a criminal.", role: "PROSECUTE CHARGER THIEVES" }
];

const NEW_NUMBER_PANIC = [
  { submode: "MATH PANIC (Distract Allowed!)", question: "A restaurant bill is R500 and you leave a 20% tip. What is the TOTAL you pay?", answer: "R600", explain: "20% of R500 is R100 → R500 + R100 = R600." },
  { submode: "CLOSEST NUMBER", question: "How many permanent teeth does a typical adult human have (including wisdom teeth)?", answer: "32", explain: "Adults have 32 permanent teeth: 8 incisors, 4 canines, 8 premolars, and 12 molars." },
  { submode: "MATH PANIC (Distract Allowed!)", question: "What is (12 × 12) − 44?", answer: "100", explain: "12 × 12 = 144, minus 44 = 100." },
  { submode: "CLOSEST NUMBER", question: "How many degrees are inside every triangle?", answer: "180°", explain: "The three interior angles of any flat triangle always sum to 180 degrees." },
  { submode: "MATH PANIC (Distract Allowed!)", question: "What is (9 × 9) + 19?", answer: "100", explain: "81 + 19 = 100." },
  { submode: "CLOSEST NUMBER", question: "How many meters tall is the Burj Khalifa in Dubai?", answer: "828 m", explain: "Standing 828 meters (2,717 ft), it has been the world's tallest building since 2009." },
  { submode: "MATH PANIC (Distract Allowed!)", question: "Three friends split R180 equally, then each adds R15 for a tip. How much does ONE person pay?", answer: "R75", explain: "180 ÷ 3 = R60, plus R15 = R75." },
  { submode: "CLOSEST NUMBER", question: "In what year did Nelson Mandela walk free from Victor Verster Prison?", answer: "1990", explain: "Mandela was released on 11 February 1990 after 27 years in prison." }
];

const NEW_BRAIN_CELL = [
  { tag: "2K FINANCE", question: "What is a 'credit score', and why does missing even one store-account payment hurt you years later?", answer: "A numerical rating of how reliably you repay debt—late payments stay on your record and raise interest rates on cars/homes.", explain: "Paying on time and keeping credit utilization low saves tens of thousands of Rands over time." },
  { tag: "CYBERSECURITY", question: "Why is Two-Factor Authentication (2FA) using an authenticator app safer than using SMS OTPs?", answer: "SIM-swap fraud can hijack SMS texts, whereas authenticator apps generate codes locally on your device.", explain: "Always lock banking and email accounts with app-based 2FA or passkeys." },
  { tag: "ASTRONOMY", question: "Why do we add an extra day (February 29) every 4 years in a leap year?", answer: "Earth takes ~365.25 days to orbit the Sun, so the leftover quarters add up to 1 full day every 4 years.", explain: "Without leap years, our seasons would drift by about 24 days every century!" },
  { tag: "BIOLOGY", question: "Why do you get a fever when fighting a flu virus?", answer: "Your brain deliberately raises body temperature to slow down pathogens and speed up immune cells.", explain: "A mild fever is a defense mechanism—not just a random malfunction." },
  { tag: "TECH", question: "What is the main difference between 'Wi-Fi' and 'Mobile Data (4G/5G)'?", answer: "Wi-Fi connects locally to a nearby router/fibre line; 4G/5G connects over long-range cellular towers.", explain: "Both carry internet packets, just over different radio networks." },
  { tag: "ECONOMICS", question: "What does 'GDP' stand for when economists compare countries?", answer: "Gross Domestic Product — the total value of all goods and services produced inside a country in a year.", explain: "South Africa is consistently one of Africa's largest economies by GDP." },
  { tag: "PHYSICS", question: "Why does metal feel colder than wood when both have been sitting in the exact same room all day?", answer: "Metal conducts heat away from your warm hand much faster than wood does.", explain: "Both objects are actually the exact same temperature!" },
  { tag: "SOUTH AFRICA", question: "Which South African desert is actually one of the oldest deserts on Earth—and extends along the southwest African coast?", answer: "The Namib Desert (bordering SA's Northern Cape / Richtersveld)", explain: "Estimated at 55–80 million years old, coastal fog sustains unique desert wildlife there." }
];

const NEW_VIBE_CHECK = [
  { mission: "START-UP PITCH DUO", prompt: "Invent a chaotic South African business together and pitch it to the room in 20 seconds (both must speak!)." },
  { mission: "SYNCED CLAP", prompt: "Count '3, 2, 1' in your heads WITHOUT looking at each other—if you clap at the exact same moment within 3 tries, you both win!" },
  { mission: "COMPLIMENT TENNIS", prompt: "Volley 6 genuine compliments back and forth (3 each) in 20 seconds—no repeating words!" },
  { mission: "ROCK-PAPER-SCISSORS TELEPATHY", prompt: "Instead of trying to beat each other, try to throw the EXACT SAME sign twice in 20 seconds!" },
  { mission: "HUM THAT TUNE", prompt: "One player silently picks a famous song and hums it; if their rival guesses it within 20 seconds, BOTH teams score!" },
  { mission: "MOVIE TRAILER VOICE", prompt: "Together, narrate a 15-second dramatic movie trailer about what happened in this room tonight!" }
];

/* ==========================================================================
   APPLY UPDATES SAFELY
   ========================================================================== */
// 1. data.json
const dataFile = readJSON("data.json");
const ffAdded = appendUnique(dataFile.data.familyFeud, NEW_FAMILY_FEUD, (x) => x.question.toLowerCase());
const lyAdded = appendUnique(dataFile.data.saLyrics, NEW_SA_LYRICS, (x) => x.title.toLowerCase());
let gkAdded = 0;
for (const cat of dataFile.data.generalKnowledge) {
  const extras = NEW_GK_BY_CATEGORY[cat.category];
  if (extras) {
    gkAdded += appendUnique(cat.questions, extras, (x) => x.question.toLowerCase());
  }
}
writeJSON(dataFile.fullPath, dataFile.data);

// 2. games-extra.json
const extraFile = readJSON("games-extra.json");
const tsAdded = appendUnique(extraFile.data.thirtySeconds, NEW_THIRTY_SECONDS, (x) => x.category.toLowerCase());
const emAdded = appendUnique(extraFile.data.emojiMovies, NEW_EMOJI_MOVIES, (x) => x.answer.toLowerCase());
const hlAdded = appendUnique(extraFile.data.higherLower, NEW_HIGHER_LOWER, (x) => `${x.a.name}|${x.b.name}`.toLowerCase());
const fpAdded = appendUnique(extraFile.data.flagsPlates, NEW_FLAGS_PLATES, (x) => x.answer.toLowerCase());
const blAdded = appendUnique(extraFile.data.bluff, NEW_BLUFF, (x) => x.answer.toLowerCase());
const chAdded = appendUnique(extraFile.data.chameleon, NEW_CHAMELEON, (x) => x.category.toLowerCase());
const heAdded = appendUnique(extraFile.data.herd, NEW_HERD, (x) => x.toLowerCase());
writeJSON(extraFile.fullPath, extraFile.data);

// 3. games-chaos.json
const chaosFile = readJSON("games-chaos.json");
const feAdded = appendUnique(chaosFile.data.fetchSprint, NEW_FETCH_SPRINT, (x) => x.item.toLowerCase());
const miAdded = appendUnique(chaosFile.data.micDrop, NEW_MIC_DROP, (x) => x.word.toLowerCase());
const raAdded = appendUnique(chaosFile.data.rageBait, NEW_RAGE_BAIT, (x) => x.take.toLowerCase());
const nuAdded = appendUnique(chaosFile.data.numberPanic, NEW_NUMBER_PANIC, (x) => x.question.toLowerCase());
const brAdded = appendUnique(chaosFile.data.brainCell, NEW_BRAIN_CELL, (x) => x.question.toLowerCase());
const viAdded = appendUnique(chaosFile.data.vibeCheck, NEW_VIBE_CHECK, (x) => x.mission.toLowerCase());
writeJSON(chaosFile.fullPath, chaosFile.data);

console.log("\n=== QUESTION PACK INSTALLED ===");
console.log(`data.json:        +${ffAdded} Feud, +${lyAdded} SA Lyrics, +${gkAdded} General Knowledge`);
console.log(`games-extra.json: +${tsAdded} 30s, +${emAdded} Emoji, +${hlAdded} Higher/Lower, +${fpAdded} Flags/Plates, +${blAdded} Bluff, +${chAdded} Chameleon, +${heAdded} Herd`);
console.log(`games-chaos.json: +${feAdded} Fetch, +${miAdded} Mic Drop, +${raAdded} Rage Bait, +${nuAdded} Number Panic, +${brAdded} Brain Cell, +${viAdded} Vibe Check\n`);