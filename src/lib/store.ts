import "server-only";
import { randomInt } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRoom, type Room } from "./engine";

// ХРАНИЛИЩЕ КОМНАТ. Сейчас: память сервера + файл .data/rooms.json, чтобы игра пережила перезапуск.
// На этапе публикации заменим только этот файл на Supabase, остальной код не изменится.

const file = path.join(process.cwd(), ".data", "rooms.json");
const g = globalThis as unknown as { __rooms?: Map<string, Room>; __save?: NodeJS.Timeout };

function rooms() {
  if (!g.__rooms) {
    g.__rooms = new Map();
    try {
      for (const r of JSON.parse(fs.readFileSync(file, "utf8")) as Room[])
        if (Date.now() - r.created < 24 * 3600e3) {
          // После перезапуска игра ждёт на паузе, а не убегает вперёд.
          if (r.phase !== "lobby" && r.phase !== "final" && !r.pausedAt) r.pausedAt = Date.now();
          g.__rooms.set(r.code, r);
        }
    } catch { /* файла ещё нет */ }
  }
  return g.__rooms;
}

export function save() {
  g.__save ??= setTimeout(() => {
    g.__save = undefined;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + ".tmp", JSON.stringify([...rooms().values()]));
      fs.renameSync(file + ".tmp", file);
    } catch (e) { console.error("Не удалось сохранить игру:", e); }
  }, 400);
}

export const getRoom = (code: string) => rooms().get(code);

export function newRoom(base: string) {
  const all = rooms();
  let code: string;
  do code = String(randomInt(1000, 10000)); while (all.has(code));
  const r = createRoom(code, base);
  all.set(code, r); save();
  return r;
}

/** Адреса этого компьютера в домашней сети, самый вероятный — первый. */
export function lanAddresses() {
  const out: { ip: string; w: number }[] = [];
  for (const [name, list] of Object.entries(os.networkInterfaces()))
    for (const n of list ?? []) {
      if (n.family !== "IPv4" || n.internal || n.address.startsWith("169.254.")) continue;
      let w = n.address.startsWith("192.168.") ? 0 : n.address.startsWith("10.") ? 1 : 2;
      if (/vethernet|virtual|vmware|vbox|docker|wsl|hyper|tailscale|vpn|tun|tap|bluetooth/i.test(name)) w += 5;
      if (/wi-?fi|wlan|беспровод|ethernet/i.test(name)) w -= 0.5;
      out.push({ ip: n.address, w });
    }
  return out.sort((a, b) => a.w - b.w).map((x) => x.ip);
}

export function baseFor(req: Request) {
  const h = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") ?? "http";
  const [name, port] = h.split(":");
  if (name !== "localhost" && name !== "127.0.0.1") return `${proto}://${h}`;
  const ip = lanAddresses()[0];
  return `http://${ip ?? "localhost"}:${port ?? 80}`;
}
