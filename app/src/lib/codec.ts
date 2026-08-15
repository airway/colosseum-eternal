import { Buffer } from "buffer";
import bs58 from "bs58";

export function encodeString(value: string): Buffer {
  const bytes = Buffer.from(value, "utf8");
  const out = Buffer.alloc(4 + bytes.length);
  out.writeUInt32LE(bytes.length, 0);
  bytes.copy(out, 4);
  return out;
}

export function encodeU64(value: bigint): Buffer {
  const out = Buffer.alloc(8);
  out.writeBigUInt64LE(value);
  return out;
}

export function readPubkey(buf: Buffer, offset: number): [string, number] {
  const slice = buf.subarray(offset, offset + 32);
  return [encodeBase58(slice), offset + 32];
}

export function readU64(buf: Buffer, offset: number): [bigint, number] {
  return [buf.readBigUInt64LE(offset), offset + 8];
}

export function readI64(buf: Buffer, offset: number): [bigint, number] {
  return [buf.readBigInt64LE(offset), offset + 8];
}

export function readBytes(buf: Buffer, offset: number, len: number): [Buffer, number] {
  return [buf.subarray(offset, offset + len), offset + len];
}

export function readString(buf: Buffer, offset: number): [string, number] {
  const len = buf.readUInt32LE(offset);
  const start = offset + 4;
  return [buf.subarray(start, start + len).toString("utf8"), start + len];
}

export function encodeBase58(bytes: Uint8Array): string {
  return bs58.encode(bytes);
}
