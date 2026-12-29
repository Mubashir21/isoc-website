// Fetch prayer times from JAKIM e-Solat and convert them to the site's format.
//
//   node scripts/fetch-prayer-times.js           compare with the saved file, or
//                                                create it if there isn't one
//   node scripts/fetch-prayer-times.js --write   overwrite the saved file
//   node scripts/fetch-prayer-times.js --zone SGR04
//
// e-Solat's yearly feed only returns the CURRENT year, so a new year can't be
// fetched before 1 January.
//
// Zone: the campus (Semenyih) is in the Hulu Langat district. Selangor moved
// from three zones to one per district on 1 Jan 2027: Hulu Langat was part of
// SGR01 and is now SGR04. SGR01 now means Hulu Selangor, so don't use it.

const fs = require("fs");
const path = require("path");

const DEFAULT_ZONE = "SGR04";
const PRAYERS = {
  Fajr: "fajr",
  Dhuhr: "dhuhr",
  Asr: "asr",
  Maghrib: "maghrib",
  Isha: "isha",
};
const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
// e-Solat uses Malay month names, e.g. "01-Mac-2027"
const MALAY_MONTHS = { Mac: "Mar", Mei: "May", Ogo: "Aug", Okt: "Oct", Dis: "Dec" };
// "Rmdn." is matched in lib/utils.ts to turn on Ramadan times: keep it as is
const HIJRI_MONTHS = [
  "Mhrm", "Safr.", "Rab.I", "Rab.II", "Jmd.I", "Jmd.II",
  "Rajb.", "Shbn.", "Rmdn.", "Shwl.", "Dhu'l Q.", "Dhu'l H.",
];

function toDateKey(date) {
  const [day, name, year] = date.split("-");
  const short = name.slice(0, 3);
  const month = MALAY_MONTHS[short] || short;
  if (!MONTHS.includes(month)) throw new Error(`Unknown month in "${date}"`);
  return `${day.padStart(2, "0")} ${month} ${year}`;
}

function toHijri(hijri) {
  const [year, month, day] = hijri.split("-");
  const name = HIJRI_MONTHS[Number(month) - 1];
  if (!name) throw new Error(`Unknown Hijri month in "${hijri}"`);
  return `${day.padStart(2, "0")} ${name} ${year}`;
}

function transform(rows) {
  const result = {};
  for (const row of rows) {
    const prayerTimes = {};
    for (const [name, field] of Object.entries(PRAYERS)) {
      if (!/^\d{2}:\d{2}/.test(row[field] || "")) {
        throw new Error(`Bad ${field} time on ${row.date}: "${row[field]}"`);
      }
      prayerTimes[name] = row[field].slice(0, 5);
    }
    result[toDateKey(row.date)] = {
      prayerTimes,
      info: { hijri: toHijri(row.hijri), day: row.day },
    };
  }
  return result;
}

function getYear(data) {
  const keys = Object.keys(data);
  const year = Number(keys[0].split(" ")[2]);
  const expected = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? 366 : 365;
  if (keys.length !== expected || keys.some((k) => !k.endsWith(` ${year}`))) {
    throw new Error(`Expected ${expected} days of ${year}, got ${keys.length}`);
  }
  return year;
}

function compare(saved, fetched) {
  const differences = [];
  for (const [date, entry] of Object.entries(fetched)) {
    const old = saved[date];
    if (!old) {
      differences.push(`${date}: missing from the saved file`);
      continue;
    }
    for (const name of Object.keys(PRAYERS)) {
      if (old.prayerTimes[name] !== entry.prayerTimes[name]) {
        differences.push(
          `${date} ${name}: saved ${old.prayerTimes[name]}, e-Solat ${entry.prayerTimes[name]}`,
        );
      }
    }
    if (old.info.hijri !== entry.info.hijri) {
      differences.push(
        `${date} Hijri: saved ${old.info.hijri}, e-Solat ${entry.info.hijri}`,
      );
    }
  }
  return differences;
}

async function main() {
  const args = process.argv.slice(2);
  const zoneIndex = args.indexOf("--zone");
  const zone = zoneIndex === -1 ? DEFAULT_ZONE : args[zoneIndex + 1];
  if (!/^[A-Z]{3}\d{2}$/.test(zone || "")) throw new Error("Usage: --zone SGR04");

  const url = `https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=year&zone=${zone}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`e-Solat returned HTTP ${response.status}`);
  const body = await response.json();
  if (!Array.isArray(body.prayerTime) || body.prayerTime.length === 0) {
    throw new Error(`e-Solat has no data for ${zone} yet (${body.status})`);
  }

  const data = transform(body.prayerTime);
  const year = getYear(data);
  const file = path.join(__dirname, `../public/data/prayertimes_${year}.json`);
  const name = path.basename(file);

  if (fs.existsSync(file) && !args.includes("--write")) {
    const differences = compare(JSON.parse(fs.readFileSync(file, "utf8")), data);
    if (differences.length === 0) {
      console.log(`✓ ${name} matches e-Solat ${zone}.`);
      return;
    }
    differences.forEach((d) => console.log("  ✗ " + d));
    console.log(
      `\n${differences.length} differences between ${name} and e-Solat ${zone}. Nothing was changed; use --write to overwrite.`,
    );
    process.exitCode = 1;
    return;
  }

  fs.writeFileSync(file, JSON.stringify(data, null, 4) + "\n");
  console.log(`Saved ${name} from e-Solat ${zone}.`);
  console.log(`Next: node scripts/test-prayer-times.js ${year}`);
  console.log(`Then make sure lib/utils.ts imports ${name}.`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error("Error: " + error.message);
    process.exitCode = 1;
  });
}

module.exports = { transform, compare, getYear };
