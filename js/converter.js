// The RadioFoundry converter page (converter.html; build_converter.py makes radiofoundry-converter.html of it)

import {Codeplug} from './codeplug/codeplug.js';
import {decodeCsvBytes, importCsv, parseCsv} from './codeplug/csv.js';
import {convertRadioFoundry, isRadioFoundry, POWER_DEFAULT, POWER_NAMES, powerLabel} from './codeplug/radiofoundry.js';
import {isZip, makeZip, readZip} from './codeplug/zip.js';

const $ = (id) => document.getElementById(id);
const power = [...POWER_DEFAULT];
let source = [];
let converted = null;

function make(tag, text, ...children) {
    const e = document.createElement(tag);
    e.append(text, ...children);
    return e;
}

function problem(text) {
    $('problem').textContent = text;
    $('problem').hidden = text === '';
}

async function open(fileList) {
    problem('');
    const files = [];
    try {
        for (const f of fileList) {
            const bytes = new Uint8Array(await f.arrayBuffer());
            if (isZip(bytes)) {
                for (const z of await readZip(bytes)) {
                    if (/\.csv$/i.test(z.name)) {
                        files.push({name: z.name.split('/').pop(), text: decodeCsvBytes(z.data)});
                    }
                }
            } else {
                files.push({name: f.name, text: decodeCsvBytes(bytes)});
            }
        }
    } catch (e) {
        $('result').hidden = true;
        problem(`This file could not be read: ${e.message}`);
        return;
    }
    if (!isRadioFoundry(files)) {
        $('result').hidden = true;
        problem('No RadioFoundry CSV file found here. In its Codeplug Editor, save all tables as a zip of CSV files, and choose that zip.');
        return;
    }
    source = files;
    $('chosen').textContent = `Loaded ${[...fileList].map((f) => f.name).join(', ')}`;
    show();
}

function show() {
    converted = convertRadioFoundry(source, {power});
    // as the CPS will import them: into an empty codeplug
    const cp = new Codeplug();
    const report = importCsv(cp, converted.files, {replace: true, newChannel: (n) => Codeplug.newChannel(n)});
    const c = converted.counts;
    const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
    $('summary').textContent = [['channels', 'channel'], ['zones', 'zone'], ['contacts', 'contact'], ['tgLists', 'TG list'],
        ['aprs', 'APRS setup']].filter(([k]) => c[k] !== undefined).map(([k, one]) => count(c[k], one)).join(', ') + ' ready';
    $('errors').replaceChildren(...report.errors.map((t) => make('li', t)));
    $('errorBox').hidden = report.errors.length === 0;
    $('save').disabled = report.errors.length > 0;
    // a file without the others it refers to is judged by the CPS, with its own codeplug
    const alone = !c.contacts || !c.tgLists || !c.aprs || !c.channels;
    $('notes').replaceChildren(
        ...converted.notes.map((n) => make('li', n.text, ...(n.names.length ? [make('span', n.names.join(', '))] : []))),
        ...(alone ? [] : report.warnings.map((t) => make('li', t))));
    $('noteBox').hidden = $('notes').children.length === 0;
    $('powers').replaceChildren(...converted.powers.map((p) => {
        const s = document.createElement('select');
        s.id = `power${p}`;
        for (let level = 0; level <= 9; level++) {
            s.append(new Option(powerLabel(level), level, false, level === power[p]));
        }
        s.addEventListener('change', () => {
            power[p] = Number(s.value);
            show();
            $(`power${p}`).focus();
        });
        return make('label', `RadioFoundry ${POWER_NAMES[p]}`, s);
    }));
    $('powerBox').hidden = converted.powers.length === 0;
    const file = converted.files.find((f) => f.name === 'Channels.csv');
    const [head, ...rows] = file ? parseCsv(file.text) : [[]];
    const at = ['Channel Number', 'Channel Name', 'Channel Type', 'Rx Frequency', 'Tx Frequency', 'Power', 'Contact'].map((h) => head.indexOf(h));
    const rxOnly = head.indexOf('Rx Only');
    $('channels').replaceChildren(...rows.map((r) => make('tr', '', ...at.map((i, k) => make('td',
        k === 2 ? ({Analogue: 'FM', Digital: 'DMR'}[r[i]] ?? r[i]) : (k === 4 && r[rxOnly] === 'Yes') ? 'Receive only' :
            k === 5 ? powerLabel(r[i] === 'Master' ? 0 : Number(r[i].slice(1))) : (k === 6 && r[i] === 'None') ? '' : r[i])))));
    $('channelBox').hidden = rows.length === 0;
    $('result').hidden = false;
}

$('pick').addEventListener('change', (e) => {
    const files = [...e.target.files];
    e.target.value = ''; // the same file again is a change too
    if (files.length) {
        open(files);
    }
});
for (const type of ['dragover', 'dragleave', 'drop']) {
    document.addEventListener(type, (e) => {
        e.preventDefault();
        $('drop').classList.toggle('over', type === 'dragover');
        if (type === 'drop' && e.dataTransfer.files.length) {
            open([...e.dataTransfer.files]);
        }
    });
}
$('save').addEventListener('click', () => {
    const enc = new TextEncoder();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(makeZip(converted.files.map((f) => ({name: f.name, data: enc.encode(f.text)}))));
    a.download = 'opendmr-from-radiofoundry.zip';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});
