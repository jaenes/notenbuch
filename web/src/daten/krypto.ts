// Ende-zu-Ende-Verschlüsselung: Schlüssel wird aus deinem Notenbuch-Passwort abgeleitet
// (PBKDF2-SHA256, 310 000 Runden) und verlässt nie das Gerät. Der Server sieht nur Chiffretext.

const ITERATIONEN = 310_000
const PRUEFTEXT = 'notenbuch-schluessel-ok'

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s)
}
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export function neuesSalz(): string {
  return b64(crypto.getRandomValues(new Uint8Array(16)))
}

export async function schluesselAus(passwort: string, salz: string): Promise<CryptoKey> {
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(passwort), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: unb64(salz), iterations: ITERATIONEN, hash: 'SHA-256' },
    basis,
    { name: 'AES-GCM', length: 256 },
    false, // nicht exportierbar
    ['encrypt', 'decrypt'],
  )
}

export interface Chiffre { iv: string; daten: string }

export async function verschluesseln(key: CryptoKey, klartext: string): Promise<Chiffre> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(klartext))
  return { iv: b64(iv), daten: b64(ct) }
}

export async function entschluesseln(key: CryptoKey, c: Chiffre): Promise<string> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(c.iv) }, key, unb64(c.daten))
  return new TextDecoder().decode(pt)
}

/** Prüfwert, mit dem auf einem neuen Gerät getestet wird, ob das Passwort stimmt. */
export const pruefwertErzeugen = (key: CryptoKey) => verschluesseln(key, PRUEFTEXT)

export async function passwortStimmt(key: CryptoKey, pruef: Chiffre): Promise<boolean> {
  try {
    return (await entschluesseln(key, pruef)) === PRUEFTEXT
  } catch {
    return false
  }
}
