import { writeFileSync } from "node:fs";
import { allLines, clipId } from "../src/lib/lines";
writeFileSync(process.argv[2], JSON.stringify(allLines().map((t) => ({ id: clipId(t), t })), null, 1));
