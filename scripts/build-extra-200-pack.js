const fs = require("fs");
const path = require("path");
const yazl = require("yazl");
const simpleIcons = require("simple-icons");

const OUT_ROOT = path.join(__dirname, "..", "dist", "extra-pack-200");
const BRANDS_DIR = path.join(OUT_ROOT, "brands");
const LANDMARKS_DIR = path.join(OUT_ROOT, "landmarks");
const ZIP_PATH = path.join(__dirname, "..", "dist", "extra-200-trivia-images.zip");

fs.mkdirSync(BRANDS_DIR, { recursive: true });
fs.mkdirSync(LANDMARKS_DIR, { recursive: true });

// 130 brands NOT in data.json
const NEW_BRAND_SLUGS = [
  "puma", "underarmour", "newbalance", "reebok", "fila", "jordan", "asics", "vans", "converse", "crocs",
  "burgerking", "kfc", "starbucks", "dominos", "pizzahut", "subway", "tacobell", "wendys", "dunkin", "krispykreme",
  "cocacola", "pepsi", "redbull", "monster", "nespresso", "heineken", "guinness", "uber", "ubereats", "bolt",
  "apple", "samsung", "sony", "lg", "huawei", "xiaomi", "nokia", "motorola", "hp", "dell",
  "lenovo", "asus", "acer", "intel", "amd", "nvidia", "microsoft", "google", "android", "ibm",
  "disneyplus", "hbo", "primevideo", "twitch", "tiktok", "instagram", "facebook", "whatsapp", "x", "snapchat",
  "pinterest", "reddit", "discord", "telegram", "linkedin", "zoom", "slack", "dropbox", "notion", "trello",
  "airbnb", "bookingdotcom", "tripadvisor", "expedia", "amazon", "ebay", "shopify", "aliexpress", "walmart", "ikea",
  "zara", "hm", "gucci", "louisvuitton", "chanel", "prada", "rolex", "lego", "barbie", "hotwheels",
  "xbox", "nintendo", "steam", "epicgames", "ea", "ubisoft", "activision", "rockstargames", "roblox", "minecraft",
  "bmw", "audi", "volkswagen", "toyota", "honda", "ford", "ferrari", "lamborghini", "porsche", "tesla",
  "hyundai", "kia", "nissan", "mazda", "subaru", "volvo", "jeep", "landrover", "chevrolet", "suzuki",
  "visa", "americanexpress", "paypal", "stripe", "wise", "revolut", "bitcoin", "ethereum", "binance", "coinbase"
];

// 70 world & South African landmarks NOT in data.json
const NEW_LANDMARK_TITLES = [
  "Petra", "Angkor_Wat", "Stonehenge", "Acropolis_of_Athens", "Parthenon",
  "Sagrada_Família", "Alhambra", "Neuschwanstein_Castle", "Brandenburg_Gate", "Tower_Bridge",
  "Buckingham_Palace", "Louvre", "Arc_de_Triomphe", "Notre-Dame_de_Paris", "St._Peter's_Basilica",
  "Trevi_Fountain", "St._Basil's_Cathedral", "Hagia_Sophia", "Blue_Mosque,_Istanbul", "Burj_Al_Arab",
  "Sheikh_Zayed_Grand_Mosque", "Mount_Fuji", "Tokyo_Tower", "Fushimi_Inari-taisha", "Forbidden_City",
  "Petronas_Towers", "Marina_Bay_Sands", "Golden_Gate_Bridge", "Empire_State_Building", "Mount_Rushmore",
  "Hollywood_Sign", "White_House", "CN_Tower", "Chichen_Itza", "Easter_Island",
  "Victoria_Falls", "Mount_Kilimanjaro", "Kruger_National_Park", "Robben_Island", "Cape_of_Good_Hope",
  "Voortrekker_Monument", "Union_Buildings", "FNB_Stadium", "Moses_Mabhida_Stadium", "Blyde_River_Canyon",
  "Sossusvlei", "Great_Sphinx_of_Giza", "Uluru", "Mount_Everest", "Matterhorn",
  "Mont-Saint-Michel", "Palace_of_Versailles", "Edinburgh_Castle", "Windsor_Castle", "Grand_Canal_(Venice)",
  "Florence_Cathedral", "Milan_Cathedral", "Museo_del_Prado", "Park_Güell", "Atomium",
  "The_Little_Mermaid_(statue)", "Santorini", "Mount_Vesuvius", "Pompeii", "Niagara_Falls",
  "Grand_Canyon", "Statue_of_Unity", "Borobudur", "Hạ_Long_Bay", "Table_Bay"
];

function buildBrands() {
  let count = 0;
  const missing = [];
  const bySlug = new Map(Object.values(simpleIcons).map((ic) => [ic.slug, ic]));

  for (const slug of NEW_BRAND_SLUGS) {
    const icon = bySlug.get(slug);
    if (!icon) {
      missing.push(slug);
      continue;
    }
    const coloredSvg = icon.svg.replace("<svg ", `<svg fill="#${icon.hex}" `);
    fs.writeFileSync(path.join(BRANDS_DIR, `${slug}.svg`), coloredSvg, "utf8");
    count++;
  }
  console.log(`Saved ${count} new brand SVGs`);
  if (missing.length) console.warn(`Skipped brand slugs missing from Simple Icons: ${missing.join(", ")}`);
  return count;
}

async function downloadLandmarks() {
  let count = 0;
  for (const title of NEW_LANDMARK_TITLES) {
    try {
      const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const existing = fs.readdirSync(LANDMARKS_DIR).find((file) => path.parse(file).name === safeName);
      if (existing) {
        count++;
        continue;
      }

      const apiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
      const res = await fetch(apiUrl, { headers: { "User-Agent": "FamilyTVTriviaApp/1.0" } });
      if (!res.ok) {
        console.warn(`Could not fetch landmark summary for ${title}: HTTP ${res.status}`);
        continue;
      }
      const json = await res.json();
      const imgUrl = json.originalimage?.source || json.thumbnail?.source;
      if (!imgUrl) {
        console.warn(`No image available for landmark ${title}`);
        continue;
      }

      const imgRes = await fetch(imgUrl, { headers: { "User-Agent": "FamilyTVTriviaApp/1.0" } });
      if (!imgRes.ok) {
        console.warn(`Could not download landmark image for ${title}: HTTP ${imgRes.status}`);
        continue;
      }

      const ext = path.extname(new URL(imgUrl).pathname).split("?")[0] || ".jpg";
      fs.writeFileSync(path.join(LANDMARKS_DIR, `${safeName}${ext}`), Buffer.from(await imgRes.arrayBuffer()));
      count++;
    } catch (error) {
      console.warn(`Could not download landmark image for ${title}: ${error.message}`);
    }
  }
  console.log(`Saved ${count} new landmark photos`);
  return count;
}

function addDirectoryToZip(archive, sourcePath, archivePath) {
  for (const entry of fs.readdirSync(sourcePath, { withFileTypes: true })) {
    const fullPath = path.join(sourcePath, entry.name);
    const zipPath = path.posix.join(archivePath, entry.name);
    if (entry.isDirectory()) addDirectoryToZip(archive, fullPath, zipPath);
    else archive.addFile(fullPath, zipPath);
  }
}

function createZip() {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(ZIP_PATH);
    const archive = new yazl.ZipFile();

    output.on("close", () => {
      const mb = (fs.statSync(ZIP_PATH).size / (1024 * 1024)).toFixed(2);
      console.log(`Created ${ZIP_PATH} (${mb} MB)`);
      resolve();
    });
    output.on("error", reject);
    archive.outputStream.on("error", reject);

    archive.outputStream.pipe(output);
    addDirectoryToZip(archive, BRANDS_DIR, "brands");
    addDirectoryToZip(archive, LANDMARKS_DIR, "landmarks");
    archive.end();
  });
}

(async () => {
  const b = buildBrands();
  const l = await downloadLandmarks();
  console.log(`Total new images: ${b + l}`);
  await createZip();
})();