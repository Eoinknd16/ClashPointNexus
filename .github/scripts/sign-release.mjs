#!/usr/bin/env node
// Signs a Nexus release so the apps can tell it's genuinely ours before they install it.
//
//   node sign-release.mjs --product android-phone --version 0.2.300 --out nexus-release.sig.json file1.apk file2.apk
//   (optional: --channel beta|stable, --commit <sha>, --name <name in manifest>=<path>)
//
// The private key comes from the NEXUS_RELEASE_KEY environment variable (an Ed25519 key in PEM
// form, kept only in the repo's GitHub secrets). The output is one small JSON file:
//   { "signed": "<manifest as a JSON string>", "signature": "<base64>", "key": "<key id>" }
// where the manifest lists each file's SHA-512. The apps check the signature against the public
// keys built into them, then check the downloaded file's SHA-512 against the manifest.
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'

const args = process.argv.slice(2)
const opts = {}
const files = []
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a.startsWith('--')) opts[a.slice(2)] = args[++i]
  else files.push(a)
}
for (const k of ['product', 'version', 'out']) {
  if (!opts[k]) { console.error(`Missing --${k}`); process.exit(2) }
}
if (!files.length) { console.error('No files to sign'); process.exit(2) }

const pem = process.env.NEXUS_RELEASE_KEY
if (!pem || !pem.includes('PRIVATE KEY')) {
  console.error('NEXUS_RELEASE_KEY is not set. Add it under Settings > Secrets and variables > Actions.')
  process.exit(1)
}
const key = createPrivateKey(pem)
const pub = createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(12)
const keyId = createHash('sha256').update(pub).digest('hex').slice(0, 8)

const manifest = {
  product: opts.product,
  version: String(opts.version).replace(/^v/, ''),
  ...(opts.channel ? { channel: opts.channel } : {}),
  ...(opts.commit ? { commit: opts.commit } : {}),
  signedAt: new Date().toISOString(),
  files: {}
}
for (const f of files) {
  // "name=path" signs the file at path under another name (e.g. app/app.js as app.js).
  const [name, path] = f.includes('=') ? f.split('=') : [basename(f), f]
  manifest.files[name] = createHash('sha512').update(readFileSync(path)).digest('hex')
}
const signed = JSON.stringify(manifest)
const signature = sign(null, Buffer.from(signed, 'utf8'), key).toString('base64')
writeFileSync(opts.out, JSON.stringify({ signed, signature, key: keyId }, null, 2) + '\n')
console.log(`Signed ${Object.keys(manifest.files).length} file(s) for ${manifest.product} ${manifest.version} with key ${keyId}`)
