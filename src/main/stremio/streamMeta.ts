const RESOLUTION_PATTERNS: Array<[RegExp, string]> = [
  [/2160p|\b4k\b/i, '4K'],
  [/1440p/i, '1440p'],
  [/1080p/i, '1080p'],
  [/720p/i, '720p'],
  [/480p/i, '480p']
]

export function extractResolution(text: string): string | null {
  for (const [pattern, label] of RESOLUTION_PATTERNS) {
    if (pattern.test(text)) return label
  }
  return null
}

// Audio language badges for a source, from flag emojis and words in its title ("ITA", "French",
// "MULTI"...). Short codes like "IT"; empty when the title doesn't say. Same rules as the TV and phone.
const LANG_WORDS: Record<string, string> = {
  EN: 'eng english', IT: 'ita italian italiano', ES: 'spa spanish español espanol castellano latino esp',
  FR: 'fre fra french français francais vf vff vfq vfi truefrench vostfr', DE: 'ger deu german deutsch',
  PT: 'por portuguese português portugues dublado ptbr', RU: 'rus russian', UK: 'ukr ukrainian',
  HI: 'hin hindi', TA: 'tamil tam', TE: 'telugu tel', JA: 'jpn japanese jap', KO: 'kor korean',
  ZH: 'chi chinese mandarin cantonese', PL: 'pol polish polski lektor', NL: 'dut nld dutch', TR: 'tur turkish',
  AR: 'ara arabic', CS: 'cze czech', HU: 'hun hungarian', EL: 'gre greek', HE: 'heb hebrew', SV: 'swe swedish'
}
const LANG_FLAGS: Record<string, string> = {
  GB: 'EN', US: 'EN', AU: 'EN', CA: 'EN', IE: 'EN', IT: 'IT', ES: 'ES', MX: 'ES', AR: 'ES', FR: 'FR', DE: 'DE', PT: 'PT', BR: 'PT',
  RU: 'RU', UA: 'UK', IN: 'HI', JP: 'JA', KR: 'KO', CN: 'ZH', TW: 'ZH', HK: 'ZH', PL: 'PL', NL: 'NL', TR: 'TR', SA: 'AR', AE: 'AR', EG: 'AR',
  CZ: 'CS', HU: 'HU', GR: 'EL', IL: 'HE', SE: 'SV'
}
const LANG_INDEX: Record<string, string> = {}
for (const [code, words] of Object.entries(LANG_WORDS)) for (const w of words.split(' ')) LANG_INDEX[w] = code

export function extractLanguages(text: string): string[] {
  const out = new Set<string>()
  let multi = false
  for (const m of text.matchAll(/([\u{1F1E6}-\u{1F1FF}])([\u{1F1E6}-\u{1F1FF}])/gu)) {
    const cc = String.fromCharCode(m[1].codePointAt(0)! - 0x1f1e6 + 65, m[2].codePointAt(0)! - 0x1f1e6 + 65)
    if (LANG_FLAGS[cc]) out.add(LANG_FLAGS[cc])
  }
  if (/pt[-_ .]?br/i.test(text)) out.add('PT')
  for (const w of text.toLowerCase().split(/[^a-z0-9\u00c0-\u024f]+/)) {
    if (w === 'multi' || w === 'multilang' || w === 'dual') multi = true
    if (LANG_INDEX[w]) out.add(LANG_INDEX[w])
  }
  if (/[\u0400-\u04FF]/.test(text)) out.add('RU')
  const list = [...out]
  return multi || list.length > 2 ? [...list.slice(0, 3), 'MULTI'] : list
}
