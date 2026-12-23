/**
 * Converts case content written before encryption. Safe to run more than once: only values that
 * aren't already sealed are touched, and each is checked to decrypt back to the same text before it's written.
 * Prints counts only. Usage: DATABASE_URL=… HOLDLINE_DATA_KEY=… npx tsx scripts/seal-cases.mts
 */
import postgres from "postgres";
import { decrypt, encrypt } from "../src/lib/crypto";
import { SEALED_COLUMNS } from "../src/db/sealed-columns";

const db = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
let total = 0;
for (const [table, cols] of Object.entries(SEALED_COLUMNS)) {
  for (const col of cols) {
    const rows = await db.unsafe(`select ctid::text as id, "${col}" as v from "${table}" where "${col}" is not null and "${col}" not like 'v1.%'`);
    for (const r of rows) {
      const aad = `sealed:${table}.${col}`;
      const box = encrypt(r.v, aad);
      if (decrypt(box, aad) !== r.v) throw new Error(`round trip failed in ${table}.${col}`);
      await db.unsafe(`update "${table}" set "${col}" = $1 where ctid = $2::tid and "${col}" = $3`, [box, r.id, r.v]);
    }
    if (rows.length) console.log(JSON.stringify({ table, col, sealed: rows.length }));
    total += rows.length;
  }
}
console.log(JSON.stringify({ sealed: total }));
await db.end();
