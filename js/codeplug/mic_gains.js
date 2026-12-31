// The microphone gains of the digital modes but DMR (OpenDMR src/services/mic_gains.h, custom data block "DT" 18):
// version 1, a byte each (0 - 20 dB), 2 of 0. No block: the radio takes the DMR one (settings_t.mic_gain_dmr) for all

export const TYPE = 0x44540012;
export const LENGTH = 8;
export const MODES = ['p25', 'nxdn', 'ysf', 'dstar', 'm17']; // in the block's order
export const GAIN_MAX = 20;
const VERSION = 1;

// {p25, ...}, one out of range: dmr, as the radio; null: no block
export function read(b, dmr) {
    if (!b || b.length !== LENGTH || b[0] !== VERSION) {
        return null;
    }
    return Object.fromEntries(MODES.map((m, i) => [m, b[1 + i] <= GAIN_MAX ? b[1 + i] : dmr]));
}

export function write(gains) {
    return new Uint8Array([VERSION, ...MODES.map((m) => gains[m]), 0, 0]);
}
