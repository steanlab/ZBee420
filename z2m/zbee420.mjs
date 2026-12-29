import * as m from 'zigbee-herdsman-converters/lib/modernExtend';
import * as exposes from 'zigbee-herdsman-converters/lib/exposes';
import * as reporting from 'zigbee-herdsman-converters/lib/reporting';
import {Zcl} from 'zigbee-herdsman';

const e = exposes.presets;
const ea = exposes.access;

const ZBEE_PANEL_CLUSTER = 'manuSpecificZBeePanel';
const SEND_OPTS = {sendPolicy: 'keep-payload'};
const MAX_TEXT_BYTES = 108;
const MAX_QR_BYTES = 106;
const MAX_WRITE_BYTES = 58;
const IMG_MAX_BYTES = 16384;
const IMG_CHUNK_SIZE = 52;
const IMG_RAW_BYTES = 30000;
const activeUploads = new Set();

const ICONS = [
    'none', 'thermometer', 'humidity', 'door_open', 'door_closed', 'window_open',
    'lock', 'unlock', 'sun', 'cloud', 'rain', 'snow', 'trash', 'washer',
    'water_drop', 'flame', 'wifi', 'battery_low', 'alert', 'check', 'cross',
    'bell', 'lightbulb', 'plug', 'home', 'battery_full', 'motion', 'garage',
    'fan', 'air', 'moon', 'mail', 'energy',
];

const ACCENTS = {normal: 0, yellow: 2, red: 2};
const ACCENT_REV = {0: 'normal', 1: 'red', 2: 'red'};
const LEDS = {off: 0, red: 1, green: 2, blue: 3, yellow: 4};
const LED_REV = {0: 'off', 1: 'red', 2: 'green', 3: 'blue', 4: 'yellow'};
const LAYOUTS = {classic: 0, sensor: 1, alert: 2, qr: 3, chart: 4, custom: 5, dashboard: 6};
const LAYOUT_REV = {0: 'classic', 1: 'sensor', 2: 'alert', 3: 'qr', 4: 'chart', 5: 'custom', 6: 'dashboard'};
const STATUS_REV = {
    0: 'ok',
    1: 'refreshing',
    2: 'low_battery_skip',
    3: 'busy_timeout',
    4: 'qr_error',
    5: 'waveform_bad',
    6: 'image_error',
};

const CRC32_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        tbl[i] = c >>> 0;
    }
    return tbl;
})();

function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) c = CRC32_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

function truncateUtf8(str, maxBytes) {
    const buf = Buffer.from(String(str ?? ''), 'utf8');
    if (buf.length <= maxBytes) return buf.toString('utf8');
    let n = maxBytes;
    while (n > 0 && (buf[n] & 0xC0) === 0x80) n--;
    return buf.subarray(0, n).toString('utf8');
}

function encodeInlineIcon(text) {
    const s = String(text ?? '');
    const match = s.match(/^\[(?:mdi:)?([a-z0-9_-]+)\]\s*(.*)$/i);
    if (!match) return s;
    const name = match[1].toLowerCase().replace(/-/g, '_');
    const id = ICONS.indexOf(name);
    if (id <= 0 || id >= ICONS.length) return s;
    return String.fromCharCode(0x1C, 0x40 + id) + match[2];
}

function decodeInlineIcon(raw) {
    const s = String(raw ?? '');
    if (s.length >= 2 && s.charCodeAt(0) === 0x1C) {
        const id = s.charCodeAt(1) - 0x40;
        const name = ICONS[id];
        if (name && name !== 'none') {
            const rest = s.slice(2);
            return rest ? `[${name}] ${rest}` : `[${name}]`;
        }
    }
    return s;
}

function parseChartInput(val) {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
        const s = val.trim();
        if (s.startsWith('[') && s.endsWith(']')) {
            try {
                const parsed = JSON.parse(s);
                if (Array.isArray(parsed)) return parsed;
            } catch {
                // ignore malformed JSON
            }
        }
        if (/^[\d\s.,+-]+$/.test(s) && s.includes(',')) {
            return s.split(',').map((x) => Number(x.trim()));
        }
    }
    return null;
}

function encodeChartPoints(arr) {
    const pts = arr.slice(0, 44).map((v) => Number(v)).filter((v) => Number.isFinite(v));
    if (pts.length === 0) return '';
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const span = max - min;
    return pts
        .map((v) => {
            const scaled = span > 0 ? Math.round(8 + ((v - min) / span) * 82) : 46;
            return String.fromCharCode(32 + Math.max(0, Math.min(92, scaled)));
        })
        .join('');
}

function zbeeXorLines(raw, rowBytes) {
    const out = Buffer.alloc(raw.length);
    for (let i = 0; i < raw.length; i++) {
        out[i] = i < rowBytes ? raw[i] : raw[i] ^ raw[i - rowBytes];
    }
    return out;
}

function zbeeLzCompress(src) {
    const WIN = 2048;
    const out = [];
    let pos = 0;
    let anchor = 0;

    const pushLen = (n) => {
        while (n >= 255) {
            out.push(255);
            n -= 255;
        }
        out.push(n);
    };

    while (pos < src.length) {
        let bestLen = 0;
        let bestOff = 0;
        const start = Math.max(0, pos - WIN);
        if (pos + 4 <= src.length) {
            for (let cand = pos - 1; cand >= start; cand--) {
                if (
                    src[cand] !== src[pos] ||
                    src[cand + 1] !== src[pos + 1] ||
                    src[cand + 2] !== src[pos + 2] ||
                    src[cand + 3] !== src[pos + 3]
                ) {
                    continue;
                }
                let mlen = 4;
                while (pos + mlen < src.length && src[cand + mlen] === src[pos + mlen]) {
                    mlen++;
                }
                if (mlen > bestLen) {
                    bestLen = mlen;
                    bestOff = pos - cand;
                    if (mlen >= 255) break;
                }
            }
        }
        if (bestLen >= 4) {
            const litLen = pos - anchor;
            const mlCode = bestLen - 4;
            out.push(((litLen >= 15 ? 15 : litLen) << 4) | (mlCode >= 15 ? 15 : mlCode));
            if (litLen >= 15) pushLen(litLen - 15);
            for (let i = anchor; i < pos; i++) out.push(src[i]);
            out.push(bestOff & 0xFF, (bestOff >> 8) & 0xFF);
            if (mlCode >= 15) pushLen(mlCode - 15);
            pos += bestLen;
            anchor = pos;
        } else {
            pos++;
        }
    }

    const remLit = src.length - anchor;
    if (remLit > 0) {
        out.push((remLit >= 15 ? 15 : remLit) << 4);
        if (remLit >= 15) pushLen(remLit - 15);
        for (let i = anchor; i < src.length; i++) out.push(src[i]);
    }
    return Buffer.from(out);
}

function encodeZBeeCustomImage(val, rowBytes) {
    let rawInput = val;
    let objFmt = 2;
    if (val && typeof val === 'object' && !Buffer.isBuffer(val)) {
        if (val.format !== undefined) {
            objFmt = Number(val.format);
            if (objFmt !== 1 && objFmt !== 2) throw new Error(`Unsupported custom_image format: ${objFmt}`);
        }
        rawInput = val.data;
    }
    if (typeof rawInput !== 'string' || !rawInput.trim()) {
        throw new Error('custom_image must be a non-empty base64 string');
    }
    const raw = Buffer.from(rawInput.trim(), 'base64');
    if (raw.length === 0) throw new Error('custom_image invalid base64');

    if (raw.length > 7 && raw[0] === 0x5A && raw[1] === 0x42 && (raw[2] === 1 || raw[2] === 2)) {
        const format = raw[2];
        if (format !== 1 && format !== 2) throw new Error(`Unsupported pre-compressed format: ${format}`);
        const expectedCrc = raw.readUInt32LE(3);
        const payload = raw.subarray(7);
        if (payload.length === 0 || payload.length > IMG_MAX_BYTES) {
            throw new Error(`custom_image payload size ${payload.length} exceeds ${IMG_MAX_BYTES} bytes`);
        }
        if (crc32(payload) !== expectedCrc) throw new Error('custom_image CRC32 mismatch');
        return {payload, crc32: expectedCrc, format};
    }

    if (raw.length > 0 && raw.length <= IMG_MAX_BYTES) {
        return {payload: raw, crc32: crc32(raw), format: objFmt};
    }
    if (raw.length !== IMG_RAW_BYTES) {
        throw new Error(`custom_image raw buffer must be ${IMG_RAW_BYTES} bytes (got ${raw.length})`);
    }
    const xored = zbeeXorLines(raw, rowBytes);
    const payload = zbeeLzCompress(xored);
    if (payload.length === 0 || payload.length > IMG_MAX_BYTES) {
        throw new Error(`Compressed image (${payload.length} B) exceeds ${IMG_MAX_BYTES} B limit`);
    }
    return {payload, crc32: crc32(payload), format: 2};
}

function parseRotationVal(v) {
    const clean = String(v ?? '0').replace(/°/g, '').trim();
    const deg = Number(clean);
    if (!Number.isFinite(deg)) return 0;
    return [0, 90, 180, 270].includes(deg) ? deg / 90 : (deg & 3);
}

async function uploadCustomImage(entity, img) {
    const lockKey = `${entity.deviceIeeeAddress}:${entity.ID}`;
    if (activeUploads.has(lockKey)) {
        throw new Error('custom_image upload already in progress');
    }
    activeUploads.add(lockKey);
    try {
        await entity.command(
            ZBEE_PANEL_CLUSTER,
            'imgBegin',
            {totalLen: img.payload.length, crc32: img.crc32, format: img.format},
            {...SEND_OPTS, timeout: 10000},
        );
        for (let off = 0; off < img.payload.length; off += IMG_CHUNK_SIZE) {
            const chunk = Array.from(img.payload.subarray(off, off + IMG_CHUNK_SIZE));
            let ok = false;
            let lastErr;
            for (let attempt = 0; attempt < 3; attempt++) {
                try {
                    await entity.command(
                        ZBEE_PANEL_CLUSTER,
                        'imgData',
                        {offset: off, data: chunk},
                        {...SEND_OPTS, timeout: 10000},
                    );
                    ok = true;
                    break;
                } catch (err) {
                    lastErr = err;
                    await new Promise((r) => setTimeout(r, 200));
                }
            }
            if (!ok) throw lastErr;
        }
        await entity.command(ZBEE_PANEL_CLUSTER, 'imgEnd', {}, {...SEND_OPTS, timeout: 10000});
    } catch (err) {
        try {
            await entity.command(ZBEE_PANEL_CLUSTER, 'imgAbort', {}, {...SEND_OPTS, timeout: 5000});
        } catch {
            // ignore abort error
        }
        throw err;
    } finally {
        activeUploads.delete(lockKey);
    }
}

const fzLocal = {
    zbee_panel: {
        cluster: ZBEE_PANEL_CLUSTER,
        type: ['attributeReport', 'readResponse'],
        convert: (model, msg) => {
            const res = {};
            const d = msg.data;
            for (const [k, v] of Object.entries(d)) {
                const id = Number(k);
                if (k === 'line1' || id === 0) res.line1 = decodeInlineIcon(v);
                else if (k === 'line2' || id === 1) res.line2 = decodeInlineIcon(v);
                else if (k === 'line3' || id === 2) res.line3 = decodeInlineIcon(v);
                else if (k === 'line4' || id === 3) res.line4 = decodeInlineIcon(v);
                else if (k === 'accent' || id === 4) res.accent = ACCENT_REV[Number(v)] ?? 'normal';
                else if (k === 'panelTimeouts' || id === 5) res.panel_timeouts = Number(v);
                else if (k === 'notifyLed' || id === 6) res.notify_led = LED_REV[Number(v)] ?? 'off';
                else if (k === 'panelTempRaw' || id === 7) {
                    const raw = Number(v);
                    const signed = raw > 0x7FFF ? raw - 0x10000 : raw;
                    res.panel_temp_raw = raw;
                    res.panel_temp = Math.round((signed / 256) * 10) / 10;
                } else if (k === 'invert' || id === 8) res.invert = Boolean(v);
                else if (k === 'icon' || id === 9) res.icon = ICONS[Number(v)] ?? 'none';
                else if (k === 'layout' || id === 10) res.layout = LAYOUT_REV[Number(v)] ?? 'classic';
                else if (k === 'refreshSeq' || id === 11) res.refresh_seq = Number(v);
                else if (k === 'panelStatus' || id === 12) res.panel_status = STATUS_REV[Number(v)] ?? 'ok';
                else if (k === 'rotation' || id === 13) res.rotation = String((Number(v) & 3) * 90);
            }
            return res;
        },
    },
};

const ALL_SET_KEYS = [
    'line1', 'line2', 'line3', 'line4', 'accent', 'notify_led',
    'invert', 'icon', 'layout', 'rotation', 'custom_image',
];

const tzLocal = {
    zbee_panel: {
        key: ALL_SET_KEYS,
        convertSet: async (entity, key, value, meta) => {
            const msg = meta.message ?? {};
            const presentKeys = ALL_SET_KEYS.filter((k) => msg[k] !== undefined);
            if (presentKeys.length > 0 && presentKeys[0] !== key) return;

            const payload = {};
            const newState = {};
            const curRot = parseRotationVal(meta.state?.rotation ?? '0');
            const rot = msg.rotation !== undefined ? parseRotationVal(msg.rotation) : curRot;
            const targetLayout = msg.custom_image !== undefined
                ? 'custom'
                : String(msg.layout ?? meta.state?.layout ?? 'classic').toLowerCase();

            let preparedImg = null;
            if (msg.custom_image !== undefined) {
                const rowBytes = (rot === 1 || rot === 3) ? 75 : 100;
                preparedImg = encodeZBeeCustomImage(msg.custom_image, rowBytes);
            }

            if (msg.rotation !== undefined) {
                payload.rotation = rot;
                newState.rotation = String(rot * 90);
            }

            if (preparedImg) {
                if (payload.rotation !== undefined && payload.rotation !== curRot) {
                    await entity.write(ZBEE_PANEL_CLUSTER, {rotation: payload.rotation}, SEND_OPTS);
                }
                delete payload.rotation;
                await uploadCustomImage(entity, preparedImg);
                payload.layout = LAYOUTS.custom;
                newState.layout = 'custom';
            } else if (msg.layout !== undefined) {
                const l = String(msg.layout).toLowerCase();
                if (LAYOUTS[l] === undefined) throw new Error(`Invalid layout: ${msg.layout}`);
                payload.layout = LAYOUTS[l];
                newState.layout = l;
            }

            if (msg.line1 !== undefined) {
                const enc = targetLayout === 'qr' ? String(msg.line1) : encodeInlineIcon(msg.line1);
                const s = truncateUtf8(enc, targetLayout === 'qr' ? MAX_QR_BYTES : MAX_TEXT_BYTES);
                payload.line1 = s;
                newState.line1 = decodeInlineIcon(s);
            }
            if (msg.line2 !== undefined) {
                const s = truncateUtf8(encodeInlineIcon(msg.line2), MAX_TEXT_BYTES);
                payload.line2 = s;
                newState.line2 = decodeInlineIcon(s);
            }
            if (msg.line3 !== undefined) {
                const s = truncateUtf8(encodeInlineIcon(msg.line3), MAX_TEXT_BYTES);
                payload.line3 = s;
                newState.line3 = decodeInlineIcon(s);
            }
            if (msg.line4 !== undefined) {
                const chartArr = targetLayout === 'chart' ? parseChartInput(msg.line4) : null;
                if (chartArr) {
                    payload.line4 = encodeChartPoints(chartArr);
                    newState.line4 = payload.line4;
                } else {
                    const s = truncateUtf8(encodeInlineIcon(msg.line4), MAX_TEXT_BYTES);
                    payload.line4 = s;
                    newState.line4 = decodeInlineIcon(s);
                }
            }

            if (msg.accent !== undefined) {
                const a = String(msg.accent).toLowerCase();
                if (ACCENTS[a] === undefined) throw new Error(`Invalid accent: ${msg.accent}`);
                payload.accent = ACCENTS[a];
                newState.accent = a === 'yellow' ? 'red' : a;
            }

            if (msg.notify_led !== undefined) {
                const l = String(msg.notify_led).toLowerCase();
                if (LEDS[l] === undefined) throw new Error(`Invalid notify_led: ${msg.notify_led}`);
                payload.notifyLed = LEDS[l];
            }

            if (msg.invert !== undefined) {
                payload.invert = msg.invert ? 1 : 0;
                newState.invert = Boolean(msg.invert);
            }

            if (msg.icon !== undefined) {
                const name = String(msg.icon).replace(/^mdi:/, '').replace(/-/g, '_');
                const idx = ICONS.indexOf(name);
                const iconId = idx >= 0 ? idx : Math.max(0, Math.min(ICONS.length - 1, Number(msg.icon) || 0));
                payload.icon = iconId;
                newState.icon = ICONS[iconId] ?? 'none';
            }

            const entries = Object.entries(payload);
            let batch = {};
            let batchBytes = 0;

            for (const [k, v] of entries) {
                const sz = typeof v === 'string' ? 4 + Buffer.byteLength(v, 'utf8') : (k === 'icon' ? 5 : 4);
                if (batchBytes > 0 && batchBytes + sz > MAX_WRITE_BYTES) {
                    await entity.write(ZBEE_PANEL_CLUSTER, batch, SEND_OPTS);
                    batch = {};
                    batchBytes = 0;
                }
                batch[k] = v;
                batchBytes += sz;
            }
            if (Object.keys(batch).length > 0) {
                await entity.write(ZBEE_PANEL_CLUSTER, batch, SEND_OPTS);
            }

            return {state: newState};
        },
        convertGet: async (entity, key) => {
            const attrMap = {
                line1: 'line1',
                line2: 'line2',
                line3: 'line3',
                line4: 'line4',
                accent: 'accent',
                panel_timeouts: 'panelTimeouts',
                panel_temp: 'panelTempRaw',
                panel_temp_raw: 'panelTempRaw',
                invert: 'invert',
                icon: 'icon',
                layout: 'layout',
                refresh_seq: 'refreshSeq',
                panel_status: 'panelStatus',
                rotation: 'rotation',
            };
            const attr = attrMap[key];
            if (attr) await entity.read(ZBEE_PANEL_CLUSTER, [attr], SEND_OPTS);
        },
    },
};

export default {
    fingerprint: [{modelID: 'ZBee420', manufacturerName: 'steanlab'}],
    model: 'ZBee420',
    vendor: 'steanlab',
    description: 'Hanshow 4.2" BWR e-paper tag (ZBee420 Zigbee 3.0 firmware)',
    extend: [
        m.battery({percentage: true, voltage: true, voltageReporting: false}),
        m.identify(),
        m.commandsOnOff({commands: ['toggle'], bind: true}),
        m.deviceAddCustomCluster(ZBEE_PANEL_CLUSTER, {
            name: ZBEE_PANEL_CLUSTER,
            ID: 0xFC00,
            attributes: {
                line1: {name: 'line1', ID: 0x0000, type: Zcl.DataType.CHAR_STR, write: true},
                line2: {name: 'line2', ID: 0x0001, type: Zcl.DataType.CHAR_STR, write: true},
                line3: {name: 'line3', ID: 0x0002, type: Zcl.DataType.CHAR_STR, write: true},
                line4: {name: 'line4', ID: 0x0003, type: Zcl.DataType.CHAR_STR, write: true},
                accent: {name: 'accent', ID: 0x0004, type: Zcl.DataType.UINT8, write: true, min: 0, max: 0xff},
                panelTimeouts: {name: 'panelTimeouts', ID: 0x0005, type: Zcl.DataType.UINT8, max: 0xff},
                notifyLed: {name: 'notifyLed', ID: 0x0006, type: Zcl.DataType.UINT8, write: true, min: 0, max: 0xff},
                panelTempRaw: {name: 'panelTempRaw', ID: 0x0007, type: Zcl.DataType.UINT16, max: 0xffff},
                invert: {name: 'invert', ID: 0x0008, type: Zcl.DataType.BOOLEAN, write: true},
                icon: {name: 'icon', ID: 0x0009, type: Zcl.DataType.UINT16, write: true, min: 0, max: 0xffff},
                layout: {name: 'layout', ID: 0x000A, type: Zcl.DataType.UINT8, write: true, min: 0, max: 0xff},
                refreshSeq: {name: 'refreshSeq', ID: 0x000B, type: Zcl.DataType.UINT16, max: 0xffff},
                panelStatus: {name: 'panelStatus', ID: 0x000C, type: Zcl.DataType.UINT8, max: 0xff},
                rotation: {name: 'rotation', ID: 0x000D, type: Zcl.DataType.UINT8, write: true, min: 0, max: 0xff},
            },
            commands: {
                imgBegin: {
                    name: 'imgBegin',
                    ID: 0x10,
                    parameters: [
                        {name: 'totalLen', type: Zcl.DataType.UINT32},
                        {name: 'crc32', type: Zcl.DataType.UINT32},
                        {name: 'format', type: Zcl.DataType.UINT8},
                    ],
                },
                imgData: {
                    name: 'imgData',
                    ID: 0x11,
                    parameters: [
                        {name: 'offset', type: Zcl.DataType.UINT32},
                        {name: 'data', type: Zcl.BuffaloZclDataType?.LIST_UINT8 ?? 1001},
                    ],
                },
                imgEnd: {name: 'imgEnd', ID: 0x12, parameters: []},
                imgAbort: {name: 'imgAbort', ID: 0x13, parameters: []},
            },
            commandsResponse: {},
        }),
    ],
    fromZigbee: [fzLocal.zbee_panel],
    toZigbee: [tzLocal.zbee_panel],
    exposes: [
        e.enum('layout', ea.ALL, Object.keys(LAYOUTS)),
        e.enum('icon', ea.ALL, ICONS),
        e.text('line1', ea.ALL),
        e.text('line2', ea.ALL),
        e.text('line3', ea.ALL),
        e.text('line4', ea.ALL),
        e.text('custom_image', ea.SET),
        e.enum('accent', ea.ALL, ['normal', 'red']),
        e.binary('invert', ea.ALL, true, false),
        e.enum('rotation', ea.ALL, ['0', '90', '180', '270']),
        e.enum('notify_led', ea.SET, Object.keys(LEDS)),
        e.enum('panel_status', ea.STATE_GET, Object.values(STATUS_REV)).withCategory('diagnostic'),
        e.numeric('panel_timeouts', ea.STATE_GET).withCategory('diagnostic'),
        e.numeric('panel_temp', ea.STATE_GET).withUnit('°C').withCategory('diagnostic'),
        e.numeric('panel_temp_raw', ea.STATE_GET).withCategory('diagnostic'),
        e.numeric('refresh_seq', ea.STATE_GET).withCategory('diagnostic'),
    ],
    configure: async (device, coordinatorEndpoint) => {
        const ep = device.getEndpoint(1);
        if (!ep) return;
        try {
            await reporting.bind(ep, coordinatorEndpoint, ['genPollCtrl', ZBEE_PANEL_CLUSTER]);
        } catch {
            // sleepy device may bind later
        }
    },
    ota: true,
};
