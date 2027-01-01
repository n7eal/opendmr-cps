// The CSV files of the RadioFoundry Codeplug Editor and its forks (channels.csv, zones.csv, contacts.csv,
// rx-group-lists.csv, aprs.csv; a header row of fixed names, references by name or "#number", member lists in one cell
// with "|" between), made into the OpenGD77 format files csv.js imports. Used by Import CSV and by the converter page
// (converter.html). What OpenDMR has no place for is left out and told in the notes.

import {csvText, FILES, parseCsv} from './csv.js';
import {DCS, frequencyCanTransmit, frequencyValid, POWER_LEVELS} from './codeplug.js';

const norm = (s) => String(s).toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9#]/g, '');
const SEP = '|';

// RadioFoundry's power byte (0 the radio's, 1 - 10) by the names its editor writes; the others are written as numbers
const POWER_WORDS = {default: 0, min: 1, low: 3, mid: 6, high: 9, max: 10};
export const POWER_NAMES = ['Default', 'Min', '2', 'Low', '4', '5', 'Mid', '7', '8', 'High', 'Max'];
// ... and OpenDMR's level for each (1 - 9: 50 mW - 10 W; 0: the radio's setting). The DM-32 has five levels there: bytes
// 1 - 2 500 mW, 3 - 4 1 W, 5 - 6 2.5 W, 7 - 8 5 W, 9 - 10 its full power
export const POWER_DEFAULT = [0, 2, 2, 3, 3, 4, 4, 7, 7, 7, 9];
export const powerLabel = (level) => (level === 0 ? 'Radio setting' : POWER_LEVELS[level - 1]);

// Which RadioFoundry file a header row is, null: none of them (the OpenGD77 format's have "Channel Name", "Zone Name"...)
export function radioFoundryTable(header) {
    const h = new Set(header.map(norm));
    const has = (...names) => names.every((n) => h.has(n));
    if (has('name', 'mode') && header.some((x) => x.trim().toLowerCase() === 'rx frequency (mhz)')) {
        return 'channels';
    }
    if (has('name', 'encryptionalgorithm')) {
        return 'privacy';
    }
    if (has('name', 'channels')) {
        return 'zones';
    }
    if (has('name', 'contacts')) {
        return 'lists';
    }
    if (has('name', 'id', 'calltype')) {
        return 'contacts';
    }
    if (has('name', 'ssid', 'path1')) {
        return 'aprs';
    }
    if (has('number', 'name', 'code')) {
        return 'dtmf';
    }
    return null;
}

export function isRadioFoundry(files) {
    return files.some((f) => {
        const rows = parseCsv(f.text);
        return rows.length > 0 && radioFoundryTable(rows[0]) !== null;
    });
}

// The rows as objects: cell(names...) the first of these columns with something in it, else ''
function table(rows) {
    const header = rows[0].map(norm);
    return rows.slice(1).map((r) => ({
        cell: (...names) => {
            for (const n of names) {
                const v = r[header.indexOf(norm(n))] ?? '';
                if (v !== '') {
                    return v;
                }
            }
            return '';
        },
    }));
}

const yes = (s) => ['yes', 'y', 'true', '1', 'on', 'x'].includes(s.toLowerCase());
const yesNo = (v) => (v ? 'Yes' : 'No');
const megahertz = (s) => (/^\d+([.,]\d*)?$/.test(s) ? Math.round(parseFloat(s.replace(',', '.')) * 1e5) * 10 : 0);
const coordinate = (s) => (s === '' ? 0 : (Number(s.replace(',', '.')) || 0));
// A place: both parts, and not the few hundredths of a degree from 0, 0 an empty record of an older codeplug reads as
const place = (lat, lon) => ((lat !== 0 && lon !== 0 && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 &&
    !(Math.abs(lat) < 1 && Math.abs(lon) < 1)) ? [lat, lon] : null);

// The channel's mode: [Channel Type, more], null for one OpenDMR doesn't have
function modeOf(text, rx) {
    const t = text.toLowerCase().replace(/[\s_-]/g, '');
    if (['', 'fm', 'analog', 'analogue'].includes(t)) {
        // the air band is AM there, shown so by its editor though some versions write FM
        return [(rx >= 108e6 && rx < 137e6) ? 'AM' : 'Analogue', {}];
    }
    return {
        am: ['AM', {}], dmr: ['Digital', {}], digital: ['Digital', {}],
        p25: ['P25', {}], p25t: ['P25', {trunk: true}], p25trunk: ['P25', {trunk: true}],
        nxdn: ['NXDN', {rate: '96'}], nxdn96: ['NXDN', {rate: '96'}], nxdn9600: ['NXDN', {rate: '96'}],
        nxdn48: ['NXDN', {rate: '48'}], nxdn4800: ['NXDN', {rate: '48'}],
        ysf: ['YSF', {}], c4fm: ['YSF', {}], fusion: ['YSF', {}], systemfusion: ['YSF', {}],
        yaesusystemfusion: ['YSF', {}],
        m17: ['M17', {}], dstar: ['D-STAR', {}],
        tetra: ['TETRA', {}], tetratmo: ['TETRA', {}], tetradmo: ['TETRA', {}], tmo: ['TETRA', {}], dmo: ['TETRA', {}],
    }[t] ?? null;
}

// Notes of the same kind together, with the channels (or other records) each is for
function notebook() {
    const notes = new Map();
    return {
        add: (text, name = null) => {
            const names = notes.get(text) ?? [];
            if (name !== null) {
                names.push(name);
            }
            notes.set(text, names);
        },
        list: () => [...notes].map(([text, names]) => ({text, names})),
    };
}

export const noteText = ({text, names}) => (names.length ? `${text}: ${names.join(', ')}` : text);

// A record's name in the files made: references go by name alone there, so a name used twice gets a number
function uniqueNames(records, what, notes) {
    const used = new Set();
    const given = new Set(records.map((r) => r.name));
    for (const r of records) {
        let name = r.name;
        for (let k = 2; used.has(name) || (name !== r.name && given.has(name)); k++) {
            name = `${r.name.slice(0, 16 - 1 - String(k).length)} ${k}`;
        }
        if (name !== r.name) {
            notes.add(`Two ${what} had the same name, so one was renamed`, `"${r.name}" is now "${name}"`);
            r.name = name;
        }
        used.add(name);
    }
}

// As the editor's own import: "#n" by number, else the exact name, else any case. original: the name in the file
function finder(records) {
    return (text) => {
        const t = text.trim();
        const number = /^#(\d+)$/.exec(t);
        if (number) {
            return records.find((r) => r.number === number[1]) ?? null;
        }
        return records.find((r) => r.original === t) ??
            records.find((r) => r.original.toLowerCase() === t.toLowerCase()) ?? null;
    };
}

// files: [{name, text}]; power: OpenDMR's level for each of RadioFoundry's 0 - 10.
// Returns {files: [{name, text}] for importCsv(), notes: [{text, names}], counts, powers: the bytes the channels use}.
// A file that isn't RadioFoundry's is handed on as it is.
export function convertRadioFoundry(files, {power = POWER_DEFAULT} = {}) {
    const notes = notebook();
    const tables = {};
    const out = [];
    for (const f of files) {
        const rows = parseCsv(f.text);
        const kind = rows.length ? radioFoundryTable(rows[0]) : null;
        if (kind === null) {
            out.push(f);
        } else if (kind === 'privacy') {
            notes.add('Encryption settings are not converted, so set the keys in the OpenDMR CPS', f.name);
        } else if (kind === 'dtmf') {
            if (rows.length > 1) {
                notes.add('DTMF contacts are not converted', f.name);
            }
        } else if (tables[kind]) {
            notes.add('A second file of the same kind was left out', f.name);
        } else {
            tables[kind] = table(rows);
        }
    }

    // every record with its number and name first, so that references find them
    const named = (rows) => (rows ?? []).map((r) => {
        const name = r.cell('Name', 'Channel Name', 'Contact Name', 'Zone Name');
        return {r, number: r.cell('Number', 'No', '#', 'Index'), original: name, name};
    }).filter((x) => x.name !== '');
    const contacts = named(tables.contacts);
    const lists = named(tables.lists);
    const aprs = named(tables.aprs);
    const zones = named(tables.zones);
    let channels = named(tables.channels);

    for (const c of contacts) {
        c.id = c.r.cell('ID', 'DMR ID');
        c.type = ({private: 'Private', all: 'AllCall', allcall: 'AllCall'})[norm(c.r.cell('Call Type', 'Type'))] ?? 'Group';
        const ts = c.r.cell('Timeslot', 'TS');
        c.timeslot = ['1', '2'].includes(ts) ? ts : 'Disabled';
    }
    uniqueNames(contacts, 'contacts', notes);
    uniqueNames(lists, 'TG lists', notes);
    uniqueNames(zones, 'zones', notes);
    for (const a of aprs) {
        a.name = a.name.slice(0, 8);
    }

    // the channels OpenDMR can have
    const leftOut = new Set();
    channels = channels.filter((c) => {
        c.rx = megahertz(c.r.cell('RX Frequency', 'RX Freq', 'RX'));
        const mode = c.r.cell('Mode', 'Channel Mode', 'Channel Type');
        const m = modeOf(mode, c.rx);
        if (!m) {
            notes.add(`OpenDMR has no "${mode}" mode, so these channels were left out`, c.name);
        } else if (!frequencyValid(c.rx)) {
            notes.add('The receive frequency is missing or outside OpenDMR\'s bands, so these channels were left out', c.name);
        } else {
            [c.type, c.more] = m;
            return true;
        }
        leftOut.add(c);
        return false;
    });
    uniqueNames(channels, 'channels', notes);

    const findContact = finder(contacts);
    const findList = finder(lists);
    const findAprs = finder(aprs);
    const contactFiles = tables.contacts !== undefined;
    // A reference to a record of a file not given keeps its name: it may be in the codeplug imported into
    const refer = (text, find, given, what, channel) => {
        if (text === '') {
            return 'None';
        }
        const hit = find(text);
        if (!hit && (given || text.startsWith('#'))) {
            notes.add(`The ${what} is not in the files, so none is set`, `${channel} (${text})`);
            return 'None';
        }
        return hit ? hit.name : text;
    };

    // a P25 or NXDN talk group written as a number (older versions): a contact of it, made when there is none
    const talkGroup = (id) => {
        let hit = contacts.find((c) => c.type === 'Group' && c.id === id);
        if (!hit) {
            let name = `TG ${id}`;
            while (contacts.some((c) => c.name === name)) {
                name += '+';
            }
            hit = {number: '', original: name, name, id, type: 'Group', timeslot: 'Disabled'};
            contacts.push(hit);
            notes.add('A contact was added for a channel\'s talk group', name);
        }
        return hit.name;
    };

    const powers = new Set();
    const channelRows = channels.map((c) => {
        const {r, type, more, name} = c;
        const cell = r.cell;
        const fm = type === 'Analogue';
        const analog = fm || type === 'AM';
        const dmr = type === 'Digital';
        const noteIf = (when, text) => {
            if (when) {
                notes.add(text, name);
            }
        };

        let rxOnly = yes(cell('RX Only', 'Forbid TX')) || type === 'TETRA' || type === 'AM' || more.trunk === true;
        const txText = cell('TX Frequency', 'TX Freq', 'TX');
        let tx = txText === '' ? c.rx : megahertz(txText);
        if (!frequencyValid(tx)) {
            notes.add('The transmit frequency is outside OpenDMR\'s bands, so these channels are receive only', name);
            tx = c.rx;
            rxOnly = true;
        } else if (!rxOnly && !frequencyCanTransmit(tx)) {
            notes.add('The radio does not transmit there, so these channels are receive only', name);
            rxOnly = true;
        }

        const p = cell('Power', 'TX Power').toLowerCase();
        let level = p === '' ? 0 : (POWER_WORDS[p] ?? (/^\d+$/.test(p) && Number(p) <= 10 ? Number(p) : null));
        if (level === null) {
            notes.add('The power was not understood, so the radio\'s setting is used', `${name} (${p})`);
            level = 0;
        }
        powers.add(level);

        const dcs = (column, t) => {
            const code = /^D(\d{3})[NI]?$/i.exec(t);
            if (code && !DCS.includes(parseInt(code[1], 16))) {
                notes.add(`The ${column} tone is a DCS code OpenDMR does not have, so none is set`, `${name} (${t})`);
                return 'None';
            }
            return t || 'None';
        };

        const sq = cell('Squelch');
        let squelch = 'Disabled';
        if (/^open$/i.test(sq) || Number(sq) > 21) {
            squelch = 'Open';
        } else if (/^\d+$/.test(sq) && Number(sq) > 0) {
            squelch = `${(Number(sq) - 1) * 5}%`;
        }

        // one code to receive and transmit in OpenDMR: the one transmitted, unless the channel only receives
        const one = (what, rx, tx, any) => {
            const v = rxOnly ? (rx || tx) : (tx || rx);
            if (!rxOnly && rx !== '' && tx !== '' && rx !== tx) {
                notes.add(`OpenDMR has one ${what} for receive and transmit, so the transmit one is used`,
                    `${name} (${rx === any ? 'any' : rx} / ${tx})`);
            }
            return v;
        };
        const nacText = (v) => {
            const t = v.replace(/^0x/i, '').toUpperCase();
            return (t === 'ANY' || t === 'F7F') ? 'F7E' : (/^[0-9A-F]{1,3}$/.test(t) ? t.padStart(3, '0') : '');
        };
        const nac = type === 'P25' ? one('NAC', nacText(cell('RX NAC', 'NAC RX')), nacText(cell('TX NAC', 'NAC TX', 'NAC')), 'F7E') : '';
        const ranText = (v) => (/^any$/i.test(v) ? '0' : ((/^\d+$/.test(v) && Number(v) <= 63) ? String(Number(v)) : ''));
        const ran = type === 'NXDN' ? one('RAN', ranText(cell('RX RAN', 'Receive RAN', 'RAN RX', 'NXDN RX RAN')),
            ranText(cell('TX RAN', 'Transmit RAN', 'RAN TX', 'NXDN TX RAN', 'RAN')), '0') : '';
        const dgText = (v) => ((/^\d+$/.test(v) && Number(v) <= 99) ? String(Number(v)) : '');
        const dgid = type === 'YSF' ? one('DG-ID', dgText(cell('RX DG-ID', 'Receive DG-ID', 'YSF RX DG-ID')),
            dgText(cell('TX DG-ID', 'Transmit DG-ID', 'YSF TX DG-ID')), '0') : '';
        const voice = cell('YSF DT', 'YSF Data Type', 'Data Type').toUpperCase();

        // D-STAR: RPT1's callsign and module; URCALL is chosen on the radio
        const rpt1 = type === 'D-STAR' ? cell('D-STAR RPT1', 'RPT1').toUpperCase() : '';
        const repeater = rpt1 !== '' && rpt1 !== 'DIRECT';
        const urcall = type === 'D-STAR' ? cell('D-STAR URCALL', 'URCALL').toUpperCase() : '';
        noteIf(urcall !== '' && urcall !== 'CQCQCQ', 'The D-STAR URCALL is not kept for each channel, so set it on the radio');

        let contact = 'None';
        if (!analog) {
            contact = refer(cell('TX Contact', 'Contact'), findContact, contactFiles, 'contact', name);
            const tg = cell('Talkgroup', 'Group ID', 'TGID');
            if (contact === 'None' && /^[1-9]\d{0,7}$/.test(tg)) {
                contact = talkGroup(tg);
            }
        }

        const where = place(coordinate(cell('Latitude')), coordinate(cell('Longitude')));
        const useLocation = where !== null && yes(cell('Use Location'));
        const id = cell('DMR ID', 'Channel DMR ID', 'Unit ID', 'Radio ID');
        const ownId = /^[1-9]\d*$/.test(id);
        const tot = Number(cell('Timeout', 'TOT')) || 0;
        const ta = (v) => ['Off', 'APRS', 'Text', 'APRS+Text'][Number(v) || 0] ?? 'Off';

        // what has no place in OpenDMR
        noteIf(!dmr && ownId, 'OpenDMR uses the radio\'s own ID outside DMR, so the channel\'s ID was left out');
        noteIf(more.trunk, 'P25 trunking is receive only in OpenDMR; it reads the system from the control channel');
        noteIf(type === 'P25' && !more.trunk && Number(cell('AES key slot')) > 0, 'This channel was encrypted: choose its key in the OpenDMR CPS');
        noteIf(fm && yes(cell('Tone Burst')), 'The 1750 Hz tone burst setting was left out');
        noteIf(dmr && yes(cell('SFR')), 'Single frequency repeater (SFR) was left out');
        noteIf(yes(cell('Roaming')), 'Roaming was left out');
        noteIf(fm && cell('MDC ID', 'MDC-1200 ID') !== '', 'The MDC-1200 ID was left out');
        noteIf(type === 'YSF' && /^narrow$/i.test(cell('Deviation', 'YSF Deviation')), 'The YSF narrow deviation was left out');
        noteIf(type === 'YSF' && cell('YSF Room ID', 'YSF Room') !== '', 'The YSF room was left out');
        noteIf(type === 'YSF' && !['', 'DN', 'VW'].includes(voice), 'The YSF voice mode is not DN or VW, so DN is set');
        noteIf(type === 'YSF' && cell('Destination', 'YSF Destination') !== '', 'The YSF destination was left out');
        noteIf(type === 'M17' && cell('M17 Destination') !== '', 'The M17 destination was left out');

        return [/^\d+$/.test(c.number) ? c.number : '', name, type, (c.rx / 1e6).toFixed(5), (tx / 1e6).toFixed(5),
            fm ? (/^25/.test(cell('Bandwidth', 'BW')) ? '25' : '12.5') : '',
            dmr ? (cell('Color Code', 'Colour Code', 'CC') || '1') : '',
            dmr ? (cell('Timeslot', 'TS', 'Time Slot', 'Slot').replace(/\D/g, '') || '1') : '',
            contact, analog ? 'None' : refer(cell('RX Group List', 'Group List', 'RX List'), findList, tables.lists !== undefined, 'TG list', name),
            dmr && ownId ? id : 'None',
            dmr ? ta(cell('Talker Alias TS1')) : '', dmr ? ta(cell('Talker Alias TS2')) : '',
            fm ? dcs('receive', cell('RX Tone')) : '', fm ? dcs('transmit', cell('TX Tone')) : '',
            analog ? squelch : '', power[level] === 0 ? 'Master' : `P${power[level]}`,
            yesNo(rxOnly), yesNo(yes(cell('Zone Skip'))), yesNo(yes(cell('All Skip', 'Scan Skip'))),
            Math.min(3825, Math.ceil(tot / 15) * 15), yes(cell('VOX')) ? 'On' : 'Off',
            yesNo(yes(cell('No Beep'))), yesNo(yes(cell('No Eco'))),
            refer(cell('APRS', 'APRS Configuration'), findAprs, tables.aprs !== undefined, 'APRS configuration', name),
            where ? where[0] : 0, where ? where[1] : 0, yesNo(useLocation),
            nac, dmr ? yesNo(yes(cell('DMO'))) : '', ran,
            type === 'M17' ? (/^\d+$/.test(cell('M17 CAN')) ? cell('M17 CAN') : '0') : '', dgid,
            type === 'P25' ? yesNo(more.trunk) : '', type === 'D-STAR' ? yesNo(repeater) : '',
            repeater ? rpt1 : '', type === 'NXDN' ? more.rate : '', type === 'YSF' ? (voice === 'VW' ? 'VW' : 'DN') : '',
            type === 'P25' ? 'None' : ''];
    });
    if (channels.some((c) => c.type === 'P25')) {
        notes.add('P25 channels come over without encryption, so add keys and choose them in the OpenDMR CPS');
    }

    const counts = {};
    const put = (kind, header, rows) => {
        counts[kind] = rows.length;
        out.push({name: FILES[kind], text: csvText([header, ...rows])});
    };
    const members = (text) => text.split(SEP).map((m) => m.trim()).filter((m) => m !== '');
    const wide = (prefix, rows) => Array.from({length: Math.max(1, ...rows.map((r) => r.length - 1))}, (_, i) => `${prefix}${i + 1}`);

    if (tables.channels) {
        put('channels', ['Channel Number', 'Channel Name', 'Channel Type', 'Rx Frequency', 'Tx Frequency', 'Bandwidth (kHz)',
            'Colour Code', 'Timeslot', 'Contact', 'TG List', 'DMR ID', 'TS1_TA_Tx', 'TS2_TA_Tx ID', 'RX Tone', 'TX Tone',
            'Squelch', 'Power', 'Rx Only', 'Zone Skip', 'All Skip', 'TOT', 'VOX', 'No Beep', 'No Eco', 'APRS', 'Latitude',
            'Longitude', 'Use Location', 'NAC', 'Force DMO', 'RAN', 'CAN', 'DG-ID', 'P25 Trunk', 'D-STAR Repeater',
            'D-STAR RPT1', 'NXDN Rate', 'YSF Voice', 'P25 Key ID'], channelRows);
    }
    if (tables.zones) {
        const findChannel = finder([...channels, ...leftOut]);
        const rows = zones.map((z) => [z.name, ...members(z.r.cell('Channels', 'Members')).map((m) => {
            const hit = findChannel(m);
            if (!hit && (tables.channels || m.startsWith('#'))) {
                notes.add('A zone\'s channel is not in the files and was left out', `${z.name} (${m})`);
                return '';
            }
            return hit ? (leftOut.has(hit) ? '' : hit.name) : m;
        }).filter((m) => m !== '')]);
        put('zones', ['Zone Name', ...wide('Channel', rows)], rows);
    }
    if (tables.contacts || contacts.length) {
        put('contacts', ['Contact Name', 'ID', 'ID Type', 'TS Override'], contacts.map((c) => [c.name, c.id, c.type, c.timeslot]));
    }
    if (tables.lists) {
        const rows = lists.map((l) => [l.name, ...members(l.r.cell('Contacts', 'Members'))
            .map((m) => refer(m, findContact, contactFiles, 'contact of a TG list', l.name)).filter((m) => m !== 'None')]);
        put('tgLists', ['TG List Name', ...wide('Contact', rows)], rows);
    }
    if (tables.aprs) {
        put('aprs', ['APRS config Name', 'SSID', 'Via1', 'Via1 SSID', 'Via2', 'Via2 SSID', 'Icon table', 'Icon', 'Comment text',
            'Ambiguity', 'Use position', 'Latitude', 'Longitude', 'TX Frequency', 'Transmit QSY', 'Baud rate setting'],
        aprs.map(({r, name}) => {
            const via = (n) => {
                const [call, ssid] = r.cell(`Path ${n}`).split('-');
                return [call, ssid ?? 0];
            };
            const symbol = r.cell('Symbol', 'Symbol Code');
            const known = /^[!-~]$/.test(symbol);
            if (!known) {
                notes.add('The APRS symbol could not be read, so the person symbol is set', name);
            }
            const where = place(coordinate(r.cell('Latitude')), coordinate(r.cell('Longitude')));
            const fixed = yes(r.cell('Fixed Position', 'Use Fixed Position'));
            if (fixed && !where) {
                notes.add('The fixed APRS position is not complete, so the GPS position is used', name);
            }
            if (yes(r.cell('Silent'))) {
                notes.add('The silent APRS setting was left out', name);
            }
            const tx = megahertz(r.cell('TX Frequency', 'Frequency'));
            return [name, r.cell('SSID') || 0, ...via(1), ...via(2),
                known && !['/', ''].includes(r.cell('Symbol Table')) ? 1 : 0, known ? symbol.charCodeAt(0) - 33 : 58,
                r.cell('Comment'), r.cell('Ambiguity', 'Position Ambiguity') || 0, fixed && where ? 'True' : 'False',
                where ? where[0] : 0, where ? where[1] : 0, tx ? (tx / 1e6).toFixed(5) : '',
                yes(r.cell('QSY')) ? 'True' : 'False', yes(r.cell('300 Baud')) ? 1 : 0];
        }));
    }
    return {files: out, notes: notes.list(), counts, powers: [...powers].sort((a, b) => a - b)};
}
