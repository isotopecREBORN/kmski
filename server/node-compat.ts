import crypto from "node:crypto";
import type { BinaryLike } from "node:crypto";

type CryptoWithHash = typeof crypto & {
  hash?: (algorithm: string, data: BinaryLike, outputEncoding?: string) => string | Buffer;
};

const cryptoCompat = crypto as CryptoWithHash;

if (typeof cryptoCompat.hash !== "function") {
  cryptoCompat.hash = ((algorithm: string, data: BinaryLike, outputEncoding?: string) => {
    const hash = crypto.createHash(algorithm);
    hash.update(data);
    return outputEncoding ? hash.digest(outputEncoding as never) : hash.digest();
  }) as typeof cryptoCompat.hash;
}
