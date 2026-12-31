// P25's AES-256 keys (OpenDMR src/services/p25_keys.h, custom data block "DT" 12): version 1, how many, then 32 places
// of (key ID 16 bits big endian, algorithm ID 0x84, key length 32, key 32 octets). A channel names its key by the ID
// (readChannel() p25Key), so the order here is free. Stored as they are: a codeplug file has the keys in it.

export const TYPE = 0x4454000C;
export const KEYS_MAX = 32;
export const KID_MAX = 0xFFFF;
const RECORD = 36;
export const LENGTH = 2 + (KEYS_MAX * RECORD);
const VERSION = 1;
export const ALGID_AES256 = 0x84; // the tag of a channel's key ID too (codeplug.h CODEPLUG_P25_KEY_TAG)
const KEY_LENGTH = 32;

// [{kid, key}], key 64 hex digits; no block or another version: none
export function read(b) {
    const list = [];
    if (!b || b.length !== LENGTH || b[0] !== VERSION) {
        return list;
    }
    for (let i = 0; i < Math.min(b[1], KEYS_MAX); i++) {
        const r = b.subarray(2 + (i * RECORD), 2 + ((i + 1) * RECORD));
        const kid = (r[0] << 8) | r[1];
        if (kid && r[2] === ALGID_AES256 && r[3] === KEY_LENGTH) {
            list.push({kid, key: [...r.subarray(4)].map((v) => v.toString(16).toUpperCase().padStart(2, '0')).join('')});
        }
    }
    return list;
}

export function write(list) {
    const b = new Uint8Array(LENGTH);
    b[0] = VERSION;
    b[1] = Math.min(list.length, KEYS_MAX);
    list.slice(0, KEYS_MAX).forEach(({kid, key}, i) => {
        b.set([kid >> 8, kid & 0xFF, ALGID_AES256, KEY_LENGTH,
            ...key.match(/../g).map((v) => parseInt(v, 16))], 2 + (i * RECORD));
    });
    return b;
}

// A key ID typed: decimal, or hex as 0x4D2, $4D2 or 4D2h (key loaders show it in hex); null: not 1 - 65535
export function parseKid(text) {
    const s = text.trim();
    const hex = /^(?:0x|\$)([0-9a-f]{1,4})$/i.exec(s) ?? /^([0-9a-f]{1,4})h$/i.exec(s);
    const v = hex ? parseInt(hex[1], 16) : /^\d{1,5}$/.test(s) ? Number(s) : 0;
    return (v >= 1 && v <= KID_MAX) ? v : null;
}

// In both: "1234 (0x04D2)"
export function kidText(kid) {
    return kid + ' (0x' + kid.toString(16).toUpperCase().padStart(4, '0') + ')';
}

// A key typed or pasted: 64 hex digits, spaces, colons and dashes between them left out; null: it isn't one
export function parseKey(text) {
    const s = text.replace(/^\s*0x/i, '').replace(/[\s:-]/g, '');
    return /^[0-9a-f]{64}$/i.test(s) ? s.toUpperCase() : null;
}

export function randomKey() {
    return [...crypto.getRandomValues(new Uint8Array(KEY_LENGTH))]
        .map((v) => v.toString(16).toUpperCase().padStart(2, '0')).join('');
}

// A list as a string to compare, whatever its order
export function signature(list) {
    return JSON.stringify(list.map(({kid, key}) => [kid, key]).sort((a, b) => a[0] - b[0]));
}

// Two lists by key ID, in its order: [{kid, status}]: 'same', 'different' (another key with that ID), 'ours', 'radio'
// (only there)
export function compare(ours, radio) {
    const [a, b] = [ours, radio].map((list) => new Map(list.map((k) => [k.kid, k.key])));
    return [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x - y).map((kid) => ({kid,
        status: !b.has(kid) ? 'ours' : !a.has(kid) ? 'radio' : (a.get(kid) === b.get(kid)) ? 'same' : 'different'}));
}
