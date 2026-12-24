// Prints the English keys a language is missing: npx tsx scripts/i18n-missing.mts es
import { allKeys } from "../tests/i18n/collect";
import { es } from "../src/lib/i18n/es";
import { hi } from "../src/lib/i18n/hi";
const lang = process.argv[2] ?? "es";
const dict = lang === "hi" ? hi : es;
const keys = await allKeys();
const missing = keys.filter((k) => !(k in dict));
console.log(JSON.stringify(missing, null, 1));
console.error(`${missing.length} of ${keys.length} missing for ${lang}`);
