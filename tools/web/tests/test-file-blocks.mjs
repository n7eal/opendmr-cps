// The custom data blocks the channels refer to go to the radio with them, though unchanged since the file was opened
// (the bug: D-STAR channels chose repeaters the radio did not have).
import assert from 'node:assert/strict';
import {Codeplug} from '../../../js/codeplug/codeplug.js';

const copy = (cp) => new Codeplug(Uint8Array.from(cp.img)); // as Open file
// a write: store, the blocks queued, put into the radio's image; what the radio then has
const write = (cp, radio, fromFile) => {
    cp.store();
    const image = Uint8Array.from(radio.img);
    cp.queueRecordBlocks(image, fromFile);
    cp.applyCustomBlocks(image);
    return new Codeplug(image);
};

const source = new Codeplug();
source.dstarRepeaters[0] = {call: 'N0CALL', module: 'A'};
source.dstarRepeaters[1] = {call: 'N0CALL', module: 'B'};
source.dstarContacts = [{name: 'Echo', your: '       E'}];
source.dstar.repeater = 'N0CALL';
source.general.nxdnId = 1234;
source.contacts = Array.from({length: 40}, (_, i) => ({index: i + 1, name: `C${i}`, id: i + 1, callType: 'group', timeslot: 0, raw: null}));
source.rxGroups = [{number: 1, name: 'Long', contacts: source.contacts.map((c) => c.index)}];
source.store();

const empty = new Codeplug();
empty.store();

// an opened file, nothing changed, into an empty radio
let file = copy(source);
let radio = write(file, empty, true);
assert.deepEqual(radio.dstarRepeaters.slice(0, 3), [{call: 'N0CALL', module: 'A'}, {call: 'N0CALL', module: 'B'}, {call: '', module: ''}]);
assert.deepEqual(radio.dstarContacts, source.dstarContacts);
assert.deepEqual([radio.dstar.repeater, radio.general.nxdnId], ['N0CALL', 1234]);
const tgBlock = radio.findCustomBlock(0x44540010);
assert.ok(tgBlock && radio.img[tgBlock.data + 4] === 33, 'the contacts after the 32nd');

// the same again: nothing to send
file = copy(source);
file.store();
file.queueRecordBlocks(radio.img, true);
assert.equal(file.pendingBlocks.size, 0);

// over other lists in the radio: the file's
const other = new Codeplug();
other.dstarRepeaters[0] = {call: 'K1ABC', module: 'C'};
other.dstar.repeater = 'K1ABC';
other.general.nxdnId = 99;
other.store();
radio = write(copy(source), other, true);
assert.deepEqual([radio.dstarRepeaters[0].call, radio.dstar.repeater, radio.general.nxdnId], ['N0CALL', 'N0CALL', 1234]);

// a file without the blocks leaves the radio's
radio = write(copy(empty), other, true);
assert.deepEqual([radio.dstarRepeaters[0].call, radio.dstar.repeater, radio.general.nxdnId], ['K1ABC', 'K1ABC', 99]);

// nor do empty lists of a file wipe the radio's; emptied here, they do
const blank = copy(source);
blank.dstarRepeaters.forEach((r) => Object.assign(r, {call: '', module: ''}));
blank.dstarContacts = [];
blank.general.nxdnId = 0;
radio = write(blank, source, true);
assert.deepEqual([radio.dstarRepeaters[0].call, radio.dstarContacts.length, radio.general.nxdnId], ['', 0, 0]);
radio = write(copy(blank), source, true);
assert.deepEqual([radio.dstarRepeaters[0].call, radio.dstarContacts.length, radio.general.nxdnId], ['N0CALL', 1, 1234]);

// read from a radio: its D-STAR settings and NXDN ID changed on the radio since stay, the lists go
const read = copy(source);
radio = write(read, other, false);
assert.deepEqual([radio.dstarRepeaters[0].call, radio.dstar.repeater, radio.general.nxdnId], ['N0CALL', 'K1ABC', 99]);

// changed here meanwhile: what is here now
file = copy(source);
file.dstarRepeaters[0] = {call: 'W1AW', module: 'B'};
radio = write(file, other, true);
assert.equal(radio.dstarRepeaters[0].call, 'W1AW');

// a list cut to 32: the radio's places after them emptied
const short = copy(source);
short.rxGroups[0].contacts.length = 32;
short.store();
radio = write(copy(short), source, true);
const more = radio.findCustomBlock(0x44540010);
assert.ok(radio.img.subarray(more.data + 4, more.data + more.length).every((v) => v === 0));

console.log('blocks of an opened file: ok');
