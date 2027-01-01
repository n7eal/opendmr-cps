// RadioFoundry's CSV files (js/codeplug/radiofoundry.js) converted, then imported as the CPS does; and a D-STAR
// channel's repeater in the CPS's own CSV (column D-STAR RPT1).
import assert from 'node:assert/strict';
import {Codeplug} from '../../../js/codeplug/codeplug.js';
import {exportCsv, importCsv} from '../../../js/codeplug/csv.js';
import {convertRadioFoundry, isRadioFoundry, noteText} from '../../../js/codeplug/radiofoundry.js';

const newChannel = (n) => Codeplug.newChannel(n);
const csv = (name, ...lines) => ({name, text: '\uFEFF' + lines.join('\r\n') + '\r\n'});
const run = (files, options) => {
    const r = convertRadioFoundry(files, options);
    const cp = new Codeplug();
    const report = importCsv(cp, r.files, {replace: true, newChannel});
    assert.deepEqual(report.errors, []);
    return {...r, cp, report, text: r.notes.map(noteText).join('\n')};
};
const HEAD = 'Number,Name,Mode,RX Frequency (MHz),TX Frequency (MHz),Power,Timeout (s),Bandwidth (kHz),RX Tone,TX Tone,' +
    'Squelch,Color Code,Timeslot,RX NAC,TX NAC,RX RAN,TX RAN,YSF DT,RX DG-ID,TX DG-ID,D-STAR RPT1,TX Contact,' +
    'RX Group List,DMR ID,RX Only,Use Location,Latitude,Longitude';

let r = run([
    csv('channels.csv', HEAD,
        '1,Rpt,DMR,446.080,441.080,High,180,12.5,,,0,0,2,,,,,,,,,#2,Main,1234567,No,Yes,33.5,-118.25',
        '2,Rpt,FM,446.580,441.580,2,0,25,100.0,D073N,5,0,1,,,,,,,,,,,,No,No,0.128,0.0336',
        '3,Pea,P25,439.300,439.300,Min,0,12.5,,,0,1,1,any,4CD,,,,,,,Net,,7654321,No,No,,',
        '4,PeaRx,P25,439.300,439.300,Min,0,12.5,,,0,1,1,any,293,,,,,,,,,,Yes,No,,',
        '5,Nex,NXDN 4800,438.800,438.800,Max,0,12.5,,,0,1,1,,,0,,,,,,,,,Yes,No,,',
        '6,Nex96,NXDN 9600,438.800,438.800,Max,0,12.5,,,0,1,1,,,3,7,,,,,,,,No,No,,',
        '7,Fusion,YSF,430.400,430.400,Low,0,12.5,,,0,1,1,,,,,VW,0,12,,,,,No,No,,',
        '8,Star,D-STAR,445.855,440.855,Default,0,12.5,,,0,1,1,,,,,,,,N0CALL B,,,,No,No,,',
        '9,Star2,D-STAR,445.855,440.855,Default,0,12.5,,,0,1,1,,,,,,,,N0CALL C,,,,No,No,,',
        '10,Direct,D-STAR,445.855,445.855,Default,0,12.5,,,0,1,1,,,,,,,,DIRECT,,,,No,No,,',
        '11,Trunk,P25T,851.0125,806.0125,Min,0,12.5,,,0,1,1,,,,,,,,,,,,No,No,,',
        '12,Odd,dPMR,446.100,446.100,Min,0,12.5,,,0,1,1,,,,,,,,,,,,No,No,,',
        '13,Tower,FM,118.300,118.300,Min,0,25,,,0,0,1,,,,,,,,,,,,No,No,,'),
    csv('contacts.csv', 'Number,Name,ID,Call Type,Timeslot', '1,Net,91,Group,1', '2,Net,91,Group,2', '3,Echo,9990,Private,', '4,Any,16777215,All,'),
    csv('rx-group-lists.csv', 'Number,Name,Contacts', '1,Main,#1|#2|Echo', '2,Empty,'),
    csv('zones.csv', 'Name,Channels', 'A,#2|Pea|Odd|#1', 'B,Star'),
    csv('aprs.csv', 'Number,Name,SSID,Path 1,Path 2,Symbol Table,Symbol,Comment,TX Frequency (MHz),300 Baud,Fixed Position,Latitude,Longitude,QSY,Silent,Ambiguity',
        '1,One,9,WIDE1-1,WIDE2-2,\\,>,"Hi, all",144.390,No,Yes,33.5,-118.25,Yes,No,2'),
    csv('dtmf-contacts.csv', 'Number,Name,Code'),
]);
const ch = Object.fromEntries(r.cp.channels.map((c) => [c.number, c]));
assert.deepEqual(r.report.warnings, [], 'every reference found');
assert.deepEqual(Object.keys(ch).map(Number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13]); // 11 out of band, 12 dPMR

// names used twice, and the "#n" references to them
assert.deepEqual(r.cp.contacts.map((c) => [c.name, c.timeslot, c.callType]),
    [['Net', 1, 'group'], ['Net 2', 2, 'group'], ['Echo', 0, 'private'], ['Any', 0, 'all']]);
assert.equal(ch[1].contact, 2);
assert.deepEqual(r.cp.rxGroups.map((g) => g.contacts), [[1, 2, 3], []]);
assert.deepEqual(r.cp.zones.map((z) => z.channels), [[2, 3, 1], [8]]);
assert.equal(ch[2].name, 'Rpt 2');

// the values of each mode
assert.deepEqual([ch[1].mode, ch[1].colourCode, ch[1].timeslot, ch[1].tot, ch[1].power, ch[1].dmrId, ch[1].useLocation],
    ['DMR', 0, 2, 180, 7, 1234567, true]);
assert.deepEqual([ch[2].mode, ch[2].wide, ch[2].rxTone, ch[2].txTone, ch[2].squelch, ch[2].power, ch[2].latitude],
    ['FM', true, '100.0', 'D073N', 5, 2, null]); // 0.128, 0.0336: no place
assert.deepEqual([ch[3].nac, ch[3].dmrId, ch[3].p25Key], [0x4CD, 0, 0]); // an own ID has the bytes of the key ID
assert.deepEqual([ch[4].nac, ch[4].rxOnly], [0xF7E, true]);
assert.deepEqual([ch[5].ran, ch[5].nxdn96, ch[5].power], [0, false, 9]);
assert.deepEqual([ch[6].ran, ch[6].nxdn96], [7, true]);
assert.deepEqual([ch[7].dgid, ch[7].ysfVw], [12, true]);
assert.deepEqual([ch[13].mode, ch[13].rxOnly], ['AM', true]);
assert.deepEqual([8, 9, 10].map((n) => [ch[n].dstarRepeater, ch[n].dstarRepeaterNumber]), [[true, 1], [true, 2], [false, 0]]);
assert.deepEqual(r.cp.dstarRepeaters.slice(0, 2), [{call: 'N0CALL', module: 'B'}, {call: 'N0CALL', module: 'C'}]);
const a = r.cp.aprsConfigs[0];
assert.deepEqual([a.name, a.ssid, a.via1, a.via1Ssid, a.via2Ssid, a.iconTable, a.icon, a.comment, a.usePosition, a.qsy, a.txFrequency],
    ['One', 9, 'WIDE1', 1, 2, 1, 29, 'Hi, all', true, true, 144390000]);

// what is left out is told
for (const part of ['"dPMR" mode', 'bands, so these channels were left out: Trunk', 'one NAC', 'one RAN', 'one DG-ID',
    'own ID outside DMR, so the channel\'s ID was left out: Pea', 'without encryption', 'renamed']) {
    assert.ok(r.text.includes(part), part);
}

// it all fits in the image: stored and read back
r.cp.store?.();

// other powers; Channels alone: the names stay, to be found in the codeplug
r = convertRadioFoundry([csv('c.csv', 'Name,Mode,RX Frequency (MHz),Power,TX Contact', 'X,DMR,446.5,High,Somebody')],
    {power: [0, 1, 1, 1, 1, 1, 1, 1, 1, 9, 9]});
assert.match(r.files[0].text, /,Somebody,/);
assert.match(r.files[0].text, /,P9,/);
// an older version's talk group column
r = run([csv('c.csv', 'Name,Mode,RX Frequency (MHz),Talkgroup', 'X,P25,446.5,10200', 'Y,P25 Trunk,446.5,10200')]);
assert.deepEqual(r.cp.contacts.map((c) => [c.name, c.id]), [['TG 10200', 10200]]);
assert.deepEqual(r.cp.channels.map((c) => [c.contact, c.p25Trunk]), [[1, false], [1, true]]);

// the CPS's own files and OpenGD77's are not taken for RadioFoundry's, a list edited by hand neither
const own = new Codeplug();
own.dstarRepeaters[2] = {call: 'N0CALL', module: 'B'};
own.channels = [Object.assign(newChannel(1), {name: 'D', mode: 'D-STAR', rx: 445e6, tx: 440e6, dstarRepeater: true, dstarRepeaterNumber: 3})];
assert.equal(isRadioFoundry(exportCsv(own)), false);
assert.equal(isRadioFoundry([csv('c.csv', 'Name,Mode,Rx Frequency,Power', 'X,Digital,446.5,P7')]), false);

// D-STAR RPT1 in the CPS's own CSV: out and in; empty: the settings' repeater; an error changes nothing
const back = new Codeplug();
let report = importCsv(back, exportCsv(own), {replace: true, newChannel});
assert.deepEqual([report.errors, back.channels[0].dstarRepeaterNumber, back.dstarRepeaters[0]], [[], 1, {call: 'N0CALL', module: 'B'}]);
report = importCsv(own, exportCsv(own), {replace: true, newChannel});
assert.equal(own.channels[0].dstarRepeaterNumber, 3, 'the one of the list, not added again');
const before = JSON.stringify(own.dstarRepeaters);
report = importCsv(own, [csv('Channels.csv', 'Channel Name,Channel Type,Rx Frequency,D-STAR Repeater,D-STAR RPT1',
    'A,D-STAR,445,Yes,K1ABC A', 'B,D-STAR,445,Yes,nonsense')], {replace: true, newChannel});
assert.equal(report.errors.length, 1);
assert.equal(JSON.stringify(own.dstarRepeaters), before);

console.log('RadioFoundry CSV: ok');
