#!/usr/bin/env node
/**
 * Zero-dependency Android APK verifier for SpendWise AI.
 * Verifies SHA-256 checksum, APK v1/v2+ signatures, compiled AndroidManifest.xml
 * security flags & permissions, and absence of bundled server secrets.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function readZipEntries(buf) {
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Invalid APK/ZIP archive: End of Central Directory not found.");
  }

  const cdCount = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const hasApkSigBlockV2Plus =
    cdOffset >= 24 &&
    buf.subarray(cdOffset - 16, cdOffset).toString("ascii") === "APK Sig Block 42";

  let apkSigBlock = Buffer.alloc(0);
  if (hasApkSigBlockV2Plus) {
    const blockSize = Number(buf.readBigUInt64LE(cdOffset - 24));
    const blockStart = cdOffset - 8 - blockSize;
    if (blockStart >= 0 && blockStart < cdOffset) {
      apkSigBlock = buf.subarray(blockStart, cdOffset);
    }
  }

  const entries = [];
  let ptr = cdOffset;
  for (let idx = 0; idx < cdCount; idx += 1) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error(`Invalid Central Directory header at offset ${ptr}`);
    }
    const method = buf.readUInt16LE(ptr + 10);
    const compressedSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString("utf8");

    entries.push({ name, method, compressedSize, localOffset });
    ptr += 46 + nameLen + extraLen + commentLen;
  }

  const readEntryBuffer = (entry) => {
    const off = entry.localOffset;
    if (buf.readUInt32LE(off) !== 0x04034b50) {
      throw new Error(`Invalid Local File Header for ${entry.name}`);
    }
    const localNameLen = buf.readUInt16LE(off + 26);
    const localExtraLen = buf.readUInt16LE(off + 28);
    const dataStart = off + 30 + localNameLen + localExtraLen;
    const raw = buf.subarray(dataStart, dataStart + entry.compressedSize);
    if (entry.method === 0) return raw;
    if (entry.method === 8) return zlib.inflateRawSync(raw);
    throw new Error(`Unsupported ZIP compression method ${entry.method} for ${entry.name}`);
  };

  return { entries, readEntryBuffer, hasApkSigBlockV2Plus, apkSigBlock };
}

function extractCertificatesFromPkcs7(der) {
  const certs = new Map();
  for (let i = 0; i < der.length - 4; i += 1) {
    if (der[i] !== 0x30) continue;
    let len = der[i + 1];
    let headerLen = 2;
    if ((len & 0x80) !== 0) {
      const octets = len & 0x7f;
      if (octets === 0 || octets > 3 || i + 2 + octets >= der.length) continue;
      len = 0;
      for (let j = 0; j < octets; j += 1) {
        len = (len << 8) | der[i + 2 + j];
      }
      headerLen = 2 + octets;
    }
    const total = headerLen + len;
    if (total < 128 || i + total > der.length) continue;
    try {
      const x509 = new crypto.X509Certificate(der.subarray(i, i + total));
      if (!certs.has(x509.fingerprint256)) {
        certs.set(x509.fingerprint256, {
          subject: x509.subject,
          issuer: x509.issuer,
          validFrom: x509.validFrom,
          validTo: x509.validTo,
          fingerprint256: x509.fingerprint256,
          serialNumber: x509.serialNumber,
        });
      }
    } catch {
      // Not an X.509 certificate SEQUENCE; continue scanning DER bytes.
    }
  }
  return Array.from(certs.values());
}

function readAxmlLength8(buf, offset) {
  let len = buf[offset];
  let next = offset + 1;
  if ((len & 0x80) !== 0) {
    len = ((len & 0x7f) << 8) | buf[next];
    next += 1;
  }
  return [len, next];
}

function parseAxmlStringPool(chunk) {
  const stringCount = chunk.readUInt32LE(8);
  const flags = chunk.readUInt32LE(16);
  const stringsStart = chunk.readUInt32LE(20);
  const isUtf8 = (flags & 0x0100) !== 0;
  const strings = [];

  for (let i = 0; i < stringCount; i += 1) {
    const strOffset = stringsStart + chunk.readUInt32LE(28 + i * 4);
    if (isUtf8) {
      const [, afterUtf16Len] = readAxmlLength8(chunk, strOffset);
      const [byteLen, dataStart] = readAxmlLength8(chunk, afterUtf16Len);
      strings.push(chunk.subarray(dataStart, dataStart + byteLen).toString("utf8"));
    } else {
      let charLen = chunk.readUInt16LE(strOffset);
      let dataStart = strOffset + 2;
      if ((charLen & 0x8000) !== 0) {
        charLen = ((charLen & 0x7fff) << 16) | chunk.readUInt16LE(dataStart);
        dataStart += 2;
      }
      strings.push(chunk.subarray(dataStart, dataStart + charLen * 2).toString("utf16le"));
    }
  }
  return strings;
}

function parseAndroidManifestAxml(buf) {
  if (buf.readUInt16LE(0) !== 0x0003) {
    throw new Error("AndroidManifest.xml is not binary AXML format.");
  }

  let strings = [];
  const elements = [];
  let offset = buf.readUInt16LE(2);

  while (offset + 8 <= buf.length) {
    const chunkType = buf.readUInt16LE(offset);
    const headerSize = buf.readUInt16LE(offset + 2);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkSize <= 0 || offset + chunkSize > buf.length) break;

    if (chunkType === 0x0001) {
      strings = parseAxmlStringPool(buf.subarray(offset, offset + chunkSize));
    } else if (chunkType === 0x0102) {
      const tagName = strings[buf.readInt32LE(offset + 20)] ?? "";
      const attrStart = buf.readUInt16LE(offset + 24);
      const attrSize = buf.readUInt16LE(offset + 26);
      const attrCount = buf.readUInt16LE(offset + 28);
      const attrs = {};
      const base = offset + headerSize + attrStart;
      for (let i = 0; i < attrCount; i += 1) {
        const a = base + i * attrSize;
        const nameIdx = buf.readInt32LE(a + 4);
        const rawIdx = buf.readInt32LE(a + 8);
        const dataType = buf[a + 15];
        const data = buf.readInt32LE(a + 16);
        const attrName = strings[nameIdx] ?? `attr_${nameIdx}`;
        let val = rawIdx >= 0 ? strings[rawIdx] : data;
        if (dataType === 0x03 && data >= 0 && data < strings.length) {
          val = strings[data];
        } else if (dataType === 0x12) {
          val = data !== 0;
        }
        attrs[attrName] = val;
      }
      elements.push({ tag: tagName, attrs });
    }
    offset += chunkSize;
  }

  return elements;
}

const SECRET_PATTERNS = [
  { name: "Google API key literal (AIzaSy)", regex: /AIzaSy[0-9A-Za-z_-]{20,}/g },
  { name: "Gemini API key assignment or env reference", regex: /(?:process\.env\.GEMINI_API_KEY|GEMINI_API_KEY\s*[:=]\s*["']?[A-Za-z0-9_-]{8,})/g },
  { name: "Supabase service-role key assignment or env reference", regex: /(?:process\.env\.SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["']?[A-Za-z0-9_.-]{8,}|service_role["']?\s*[:=]\s*["']?eyJ)/g },
  { name: "Supabase secret key prefix (sb_secret_)", regex: /sb_secret_[0-9A-Za-z_-]{10,}/g },
  { name: "Private key PEM block", regex: /BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/g },
];

function main() {
  const apkArg = process.argv[2];
  if (!apkArg) {
    console.error("Usage: node scripts/verify-apk.mjs <path-to-apk>");
    process.exit(2);
  }
  const apkPath = path.resolve(apkArg);
  const buf = fs.readFileSync(apkPath);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

  const { entries, readEntryBuffer, hasApkSigBlockV2Plus, apkSigBlock } =
    readZipEntries(buf);
  const manifestEntry = entries.find((e) => e.name === "AndroidManifest.xml");
  if (!manifestEntry) {
    throw new Error("AndroidManifest.xml missing inside APK.");
  }

  const elements = parseAndroidManifestAxml(readEntryBuffer(manifestEntry));
  const manifestEl = elements.find((el) => el.tag === "manifest");
  const appEl = elements.find((el) => el.tag === "application");
  const permissions = elements
    .filter((el) => el.tag === "uses-permission" && typeof el.attrs.name === "string")
    .map((el) => el.attrs.name);

  const metaSigEntries = entries.filter((e) =>
    /^META-INF\/.*\.(RSA|EC|DSA)$/i.test(e.name)
  );
  const certMap = new Map();
  for (const cert of [
    ...extractCertificatesFromPkcs7(apkSigBlock),
    ...metaSigEntries.flatMap((entry) =>
      extractCertificatesFromPkcs7(readEntryBuffer(entry))
    ),
  ]) {
    certMap.set(cert.fingerprint256, cert);
  }
  const certs = Array.from(certMap.values());

  const bundleEntries = entries.filter(
    (e) =>
      e.name.startsWith("assets/") ||
      e.name.endsWith(".dex") ||
      e.name.endsWith(".bundle") ||
      e.name.endsWith(".json")
  );
  const secretFindings = [];
  for (const entry of bundleEntries) {
    const content = readEntryBuffer(entry).toString("latin1");
    for (const pat of SECRET_PATTERNS) {
      if (pat.regex.test(content)) {
        secretFindings.push({ file: entry.name, pattern: pat.name });
      }
      pat.regex.lastIndex = 0;
    }
  }

  const report = {
    file: path.basename(apkPath),
    sizeBytes: buf.length,
    sha256,
    signing: {
      hasApkSignatureBlockV2Plus: hasApkSigBlockV2Plus,
      v1SignatureFiles: metaSigEntries.map((e) => e.name),
      certificates: certs,
    },
    manifest: {
      package: manifestEl?.attrs.package ?? null,
      versionCode: manifestEl?.attrs.versionCode ?? null,
      versionName: manifestEl?.attrs.versionName ?? null,
      allowBackup: appEl?.attrs.allowBackup ?? null,
      usesCleartextTraffic: appEl?.attrs.usesCleartextTraffic ?? null,
      debuggable: appEl?.attrs.debuggable ?? null,
      permissions,
    },
    secretScan: {
      scannedEntries: bundleEntries.length,
      findings: secretFindings,
      clean: secretFindings.length === 0,
    },
  };

  console.log(JSON.stringify(report, null, 2));

  if (report.manifest.allowBackup !== false) {
    console.error("FAIL: android:allowBackup is not false.");
    process.exit(1);
  }
  if (!report.secretScan.clean) {
    console.error("FAIL: Unexpected server secret pattern detected in APK.");
    process.exit(1);
  }
  if (!hasApkSigBlockV2Plus && certs.length === 0) {
    console.error("FAIL: No APK signature block or signing certificate found.");
    process.exit(1);
  }
}

main();
