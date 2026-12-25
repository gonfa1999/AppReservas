import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const derive = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) =>
    scrypt(pw.normalize("NFKC"), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) =>
      e ? no(e) : ok(k)));

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await derive(pw, salt)).toString("base64")}`;
}
export async function checkPassword(pw: string, stored: string) {
  const [salt, key] = stored.split(".").map((x) => Buffer.from(x, "base64"));
  return timingSafeEqual(await derive(pw, salt), key);
}
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
