// The digital modes' microphone gains: the block as the firmware's src/services/mic_gains.c reads it, none until one is
// changed, each its own from then on, and an opened file's against the radio's.
import assert from 'node:assert/strict';
import {Codeplug} from '../../../js/codeplug/codeplug.js';
import * as MIC from '../../../js/codeplug/mic_gains.js';
import {RadioSettings, SETTINGS} from '../../../js/codeplug/settings.js';

const make = (dmr) => {
    const cp = new Codeplug();
    cp.store();
    cp.img.set([0x7B, 0x47, 0, 0], SETTINGS); // settings the radio wrote
    cp.img[SETTINGS + 69] = dmr;
    return new Codeplug(cp.img);
};
const gains = (cp) => ['micDmr', ...MIC.MODES.map((m) => 'mic_' + m)].map((id) => cp.settings.get(id));
const block = (cp) => {
    const b = cp.findCustomBlock(MIC.TYPE);
    return b && [...cp.img.subarray(b.data, b.data + b.length)];
};

{ // no block: DMR's, and none made by a store
    const cp = make(13);
    assert.deepEqual(gains(cp), [13, 13, 13, 13, 13, 13]);
    cp.settings.set('mic_p25', 13); // the same value
    cp.store();
    assert.equal(block(cp), null);
}

{ // one changed: the others stay
    const cp = make(13);
    cp.settings.set('mic_p25', '4');
    assert.equal(cp.settings.changed.size, 0, 'the settings themselves are not changed');
    cp.settings.set('micDmr', 16);
    cp.store();
    assert.deepEqual(block(cp), [1, 4, 13, 13, 13, 13, 0, 0]);
    assert.deepEqual(gains(new Codeplug(cp.img)), [16, 4, 13, 13, 13, 13]);
    cp.pendingBlocks.clear();
    cp.store();
    assert.equal(cp.pendingBlocks.size, 0, 'stored once');
}

{ // DMR's changed alone doesn't move the others
    const cp = make(13);
    cp.settings.set('micDmr', 20);
    cp.store();
    assert.deepEqual(gains(new Codeplug(cp.img)), [20, 13, 13, 13, 13, 13]);
}

{ // the D-STAR TX tone, in the same block: the gains stay
    const cp = make(13);
    assert.equal(cp.settings.get('dstarTone'), 0);
    cp.settings.set('dstarTone', '1');
    cp.store();
    assert.deepEqual(block(cp), [1, 13, 13, 13, 13, 13, 1, 0]);
    const again = new Codeplug(cp.img);
    assert.equal(again.settings.get('dstarTone'), 1);
    again.settings.set('mic_p25', 4);
    again.store();
    assert.deepEqual(block(again), [1, 4, 13, 13, 13, 13, 1, 0]);
    assert.equal(MIC.read(new Uint8Array([1, 1, 2, 3, 4, 5, 9, 0]), 16).tone, 0, 'out of range: Normal');
}

// every mode in its own byte; damaged and unknown blocks
assert.deepEqual([...MIC.write({p25: 1, nxdn: 2, ysf: 3, dstar: 4, m17: 5})], [1, 1, 2, 3, 4, 5, 0, 0]);
assert.deepEqual(MIC.read(new Uint8Array([1, 1, 255, 3, 21, 20, 0, 0]), 16), {p25: 1, nxdn: 16, ysf: 3, dstar: 16, m17: 20, tone: 0});
assert.equal(MIC.read(new Uint8Array([2, 1, 2, 3, 4, 5, 0, 0]), 16), null, 'another version');
assert.equal(MIC.read(null, 16), null);

{ // an opened file against the radio
    const file = make(16);
    file.settings.set('mic_ysf', 9);
    const target = make(16).img;
    const radio = new RadioSettings(target);
    radio.micGains = file.readMicGains(target, radio);
    const differ = file.settings.fileDifferences(radio);
    assert.deepEqual(differ.map((d) => [d.item.id, d.file, d.radio]), [['mic_ysf', 9, 16]]);
    differ.forEach((d) => radio.set(d.item.id, d.file));
    assert.deepEqual(radio.micGains, {p25: 16, nxdn: 16, ysf: 9, dstar: 16, m17: 16, tone: 0});
}
console.log('ok');
