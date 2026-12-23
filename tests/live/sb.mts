// Manual: npx tsx --env-file=.env.local tests/live/sb.mts — Google's published test page must be found.
import { safeBrowsingLookup } from "../../src/lib/check/safebrowsing";
const r = await safeBrowsingLookup(["http://testsafebrowsing.appspot.com/s/phishing.html", "https://example.com/"]);
console.log(JSON.stringify(r));
