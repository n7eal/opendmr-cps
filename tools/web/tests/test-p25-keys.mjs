// P25's AES-256 keys: the block as the firmware's src/services/p25_keys.c reads it, a channel's key ID in the bytes of
// its DMR ID (codeplug.h codeplug_p25_key()), both through a store and a new read, the check before a write, and CSV.
import assert from 'node:assert/strict';
import {Codeplug} from '../../../js/codeplug/codeplug.js';
import * as L from '../../../js/codeplug/layout.js';
import * as PK from '../../../js/codeplug/p25_keys.js';
import {validateCodeplug} from '../../../js/codeplug/validate.js';
import {exportCsv, importCsv} from '../../../js/codeplug/csv.js';

const KEY = [...Array(32).keys()].map((i) => i.toString(16).toUpperCase().padStart(2, '0')).join('');
const OTHER = 'FF'.repeat(32);

// 1. The block: version 1, how many, then (ID big endian, 0x84, 32, key)
{
    const b = PK.write([{kid: 0x1234, key: KEY}, {kid: 7, key: OTHER}]);
    assert.equal(b.length, 1154, 'the firmware\'s block length');
    assert.deepEqual([...b.subarray(0, 8)], [1, 2, 0x12, 0x34, 0x84, 32, 0, 1]);
    assert.deepEqual([...b.subarray(38, 43)], [0, 7, 0x84, 32, 0xFF], 'the second place');
    assert.deepEqual(PK.read(b), [{kid: 0x1234, key: KEY}, {kid: 7, key: OTHER}]);
    assert.deepEqual(PK.read(null), []);
    b[4] = 0x81; // another algorithm
    assert.deepEqual(PK.read(b).map((k) => k.kid), [7]);
    b[0] = 2;
    assert.deepEqual(PK.read(b), [], 'another version');
}

// 2. What is typed
{
    for (const [text, kid] of [['1234', 1234], [' 0x04d2 ', 1234], ['$4D2', 1234], ['04D2h', 1234], ['65535', 65535],
        ['0', null], ['65536', null], ['4D2', null], ['', null], ['-1', null], ['0x12345', null]]) {
        assert.equal(PK.parseKid(text), kid, text);
    }
    assert.equal(PK.kidText(1234), '1234 (0x04D2)');
    assert.equal(PK.parseKey(KEY.toLowerCase().match(/../g).join(' ')), KEY, 'spaces between');
    assert.equal(PK.parseKey('0x' + KEY), KEY);
    assert.equal(PK.parseKey(KEY.slice(1)), null);
    assert.equal(PK.parseKey(KEY.slice(1) + 'G'), null);
    assert.match(PK.randomKey(), /^[0-9A-F]{64}$/);
    assert.notEqual(PK.randomKey(), PK.randomKey());
}

const channel = (cp, over) => {
    const ch = Object.assign(Codeplug.newChannel(1), {mode: 'P25', rx: 440000000, tx: 440000000}, over);
    cp.channels.push(ch);
    return ch;
};
const bytes = (cp) => [...cp.img.subarray(L.channelAddress(1) + 38, L.channelAddress(1) + 42)];

// 3. A channel's key ID
{
    const cp = new Codeplug();
    const ch = channel(cp, {p25Key: 0xFEDC, dmrId: 1234567});
    cp.writeChannel(ch);
    assert.deepEqual(bytes(cp), [0, 0xFE, 0xDC, 0x84], 'the tag, and no DMR ID of its own');
    assert.equal(cp.readChannel(1).p25Key, 0xFEDC);
    assert.equal(cp.readChannel(1).dmrId, 0);
    const read = cp.readChannel(1);
    read.p25Key = 0;
    cp.writeChannel(read);
    assert.deepEqual(bytes(cp), [0, 0, 0x16, 0], 'taken off: as a new channel');
    ch.mode = 'DMR'; // to DMR with its own ID, and one that ends as the tag
    ch.dmrId = 0x123484;
    cp.writeChannel(ch);
    assert.deepEqual(bytes(cp), [0x80, 0x12, 0x34, 0x84]);
    ch.mode = 'P25';
    ch.p25Key = 0;
    cp.writeChannel(ch);
    assert.equal(cp.readChannel(1).p25Key, 0, 'a DMR ID is no key');
}

// 4. Keys and channel stored and read again
{
    const cp = new Codeplug();
    const pending = () => cp.pendingCustomBlocks().filter((b) => b.type === PK.TYPE).length;
    assert.equal(pending(), 0, 'nothing changed: no block');
    cp.p25Keys.push({kid: 1234, key: KEY});
    assert.equal(pending(), 1);
    channel(cp, {p25Key: 1234});
    cp.vfos[1].mode = 'P25';
    cp.vfos[1].p25Key = 1234;
    assert.deepEqual(validateCodeplug(cp).errors, []);
    cp.store();
    const again = new Codeplug(Uint8Array.from(cp.img));
    assert.deepEqual(again.p25Keys, [{kid: 1234, key: KEY}]);
    assert.equal(again.channels[0].p25Key, 1234);
    assert.equal(again.vfos[1].p25Key, 1234);
    assert.equal(again.pendingCustomBlocks().filter((b) => b.type === PK.TYPE).length, 0, 'read: not pending');
    again.p25Keys.length = 0;
    assert.deepEqual(validateCodeplug(again).errors.map((e) => [e.key, e.params.kid]),
        [['checkP25Key', 1234], ['checkP25Key', 1234]], 'the channel and the VFO');
    again.store();
    const block = again.findCustomBlock(PK.TYPE);
    assert.ok(again.img.subarray(block.data + 1, block.data + block.length).every((v) => v === 0), 'deleted: no key left');
}

// 5. CSV: the ID, never the key; a file without the column leaves an encrypted channel encrypted
{
    const cp = new Codeplug();
    cp.p25Keys.push({kid: 1234, key: KEY});
    channel(cp, {p25Key: 1234, name: 'SECRET'});
    const files = exportCsv(cp);
    assert.ok(files.every((f) => !f.text.includes(KEY)), 'no key in the files');
    const file = files.find((f) => f.name === 'Channels.csv');
    const go = (text) => {
        const report = importCsv(cp, [{name: 'Channels.csv', text}], {replace: true, newChannel: Codeplug.newChannel});
        assert.deepEqual(report.errors, []);
        return [cp.channels[0].p25Key, report.warnings.length];
    };
    assert.deepEqual(go(file.text), [1234, 0]);
    assert.deepEqual(go(file.text.replace('P25 Key ID', 'Something')), [1234, 1], 'an older file');
    const cell = (v) => file.text.replace(/([,;\t])"?1234"?(\s*)$/, `$1${v}$2`);
    assert.deepEqual(go(cell('0x04D2')), [1234, 0]);
    assert.deepEqual(go(cell('99')), [99, 1], 'not in the codeplug: told');
    assert.deepEqual(go(cell('None')), [0, 0]);
    const report = importCsv(cp, [{name: 'Channels.csv', text: cell('70000')}], {replace: true, newChannel: Codeplug.newChannel});
    assert.equal(report.errors.length, 1);
}
console.log('P25 keys: ok');
