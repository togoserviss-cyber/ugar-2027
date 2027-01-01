import { createHash } from "crypto"; import { writeFileSync } from "fs";
import { BOTS, LINES, NAMES } from "../src/lib/lines";
const id = (t: string) => createHash("sha1").update(t).digest("hex").slice(0, 12);
const all = [...Object.values(LINES).flat(), ...[...NAMES, ...BOTS].map((n) => n + "!")];
writeFileSync(process.argv[2], JSON.stringify([...new Set(all)].map((t) => ({ id: id(t), t }))));
