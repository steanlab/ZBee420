import * as m from 'zigbee-herdsman-converters/lib/modernExtend';
import * as exposes from 'zigbee-herdsman-converters/lib/exposes';
import {Zcl} from 'zigbee-herdsman';

const e = exposes.presets;
const ea = exposes.access;

const ICONS = [
    'none', 'thermometer', 'humidity', 'door_open', 'door_closed', 'window_open',
    'lock', 'unlock', 'sun', 'cloud', 'rain', 'snow', 'trash', 'washer',
    'water_drop', 'flame', 'wifi', 'battery_low', 'alert', 'check', 'cross',
    'bell', 'lightbulb', 'plug', 'home',
];

const ACCENTS = {normal: 0, yellow: 2, red: 2};
const ACCENT_REV = {0: 'normal', 1: 'red', 2: 'red'};
const LEDS = {off: 0, red: 1, green: 2, blue: 3, yellow: 4};
const LAYOUTS = {classic: 0, sensor: 1, alert: 2, qr: 3, chart: 4};
const STATUSES = {0: 'ok', 1: 'refreshing', 2: 'low_battery_skip', 3: 'busy_timeout', 4: 'qr_error'};

function chunkUtf8(str, maxBytes = 64) {
    const buf = Buffer.from(String(str ?? ''), 'utf8');
    if (buf.length <= maxBytes) return buf.toString('utf8');
    let n = maxBytes;
    while (n > 0 && (buf[n] & 0xC0) === 0x80) n--;
    return buf.subarray(0, n).toString('utf8');
}

const fzLocal = {
    zbee420_panel: {
        cluster: 'manuSpecificZBee154Panel',
        type: ['attributeReport', 'readResponse'],
        convert: (model, msg) => {
            const res = {};
            const d = msg.data;
            if (d.line1 !== undefined) res.line1 = d.line1;
            if (d.line2 !== undefined) res.line2 = d.line2;
            if (d.line3 !== undefined) res.line3 = d.line3;
            if (d.line4 !== undefined) res.line4 = d.line4;
            if (d.accent !== undefined) res.accent = ACCENT_REV[d.accent] ?? 'normal';
            if (d.panelTimeouts !== undefined) res.panel_timeouts = d.panelTimeouts;
            if (d.panelTempRaw !== undefined) {
                res.panel_temp_raw = d.panelTempRaw;
                res.panel_temp = Math.round((d.panelTempRaw / 256) * 10) / 10;
            }
            if (d.invert !== undefined) res.invert = Boolean(d.invert);
            if (d.icon !== undefined) res.icon = ICONS[d.icon] ?? 'none';
            if (d.layout !== undefined) res.layout = Object.keys(LAYOUTS).find((k) => LAYOUTS[k] === d.layout) ?? 'classic';
            if (d.refreshSeq !== undefined) res.refresh_seq = d.refreshSeq;
            if (d.panelStatus !== undefined) res.panel_status = STATUSES[d.panelStatus] ?? 'ok';
            if (d.rotation !== undefined) res.rotation = String(d.rotation * 90);
            return res;
        },
    },
};

const tzLocal = {
    zbee420_panel: {
        key: ['line1', 'line2', 'line3', 'line4', 'accent', 'notify_led', 'invert', 'icon', 'layout', 'rotation'],
        convertSet: async (entity, key, value) => {
            const payload = {};
            if (key === 'line1' || key === 'line2' || key === 'line3') {
                payload[key] = chunkUtf8(value, 106);
            } else if (key === 'line4') {
                if (Array.isArray(value)) {
                    const pts = value.slice(0, 44).map((v) => String.fromCharCode(32 + Math.max(0, Math.min(92, Math.round(Number(v) || 0))))).join('');
                    payload.line4 = pts;
                } else {
                    payload.line4 = chunkUtf8(value, 64);
                }
            } else if (key === 'accent') {
                payload.accent = ACCENTS[String(value).toLowerCase()] ?? 0;
            } else if (key === 'notify_led') {
                payload.notifyLed = LEDS[String(value).toLowerCase()] ?? 0;
            } else if (key === 'invert') {
                payload.invert = value ? 1 : 0;
            } else if (key === 'icon') {
                const name = String(value).replace(/^mdi:/, '').replace(/-/g, '_');
                const idx = ICONS.indexOf(name);
                payload.icon = idx >= 0 ? idx : (Number(value) || 0);
            } else if (key === 'layout') {
                payload.layout = LAYOUTS[String(value).toLowerCase()] ?? 0;
            } else if (key === 'rotation') {
                const deg = Number(value);
                payload.rotation = [0, 90, 180, 270].includes(deg) ? deg / 90 : (Number(value) & 3);
            }
            await entity.write('manuSpecificZBee154Panel', payload);
            return {state: {[key]: value}};
        },
    },
};

export default {
    zigbeeModel: ['ZBee420'],
    model: 'ZBee420',
    vendor: 'steanlab',
    description: 'Hanshow Stellar-XL-3N@ 4.2" BWR e-paper tag (ZBee420)',
    extend: [
        m.battery({voltage: true, percentage: true}),
        m.identify(),
        m.commandsOnOff({commands: ['toggle'], bind: true}),
        m.deviceAddCustomCluster('manuSpecificZBee154Panel', {
            ID: 0xFC00,
            attributes: {
                line1: {ID: 0x0000, type: Zcl.DataType.CHAR_STR},
                line2: {ID: 0x0001, type: Zcl.DataType.CHAR_STR},
                line3: {ID: 0x0002, type: Zcl.DataType.CHAR_STR},
                line4: {ID: 0x0003, type: Zcl.DataType.CHAR_STR},
                accent: {ID: 0x0004, type: Zcl.DataType.UINT8},
                panelTimeouts: {ID: 0x0005, type: Zcl.DataType.UINT8},
                notifyLed: {ID: 0x0006, type: Zcl.DataType.UINT8},
                panelTempRaw: {ID: 0x0007, type: Zcl.DataType.UINT16},
                invert: {ID: 0x0008, type: Zcl.DataType.BOOLEAN},
                icon: {ID: 0x0009, type: Zcl.DataType.UINT16},
                layout: {ID: 0x000A, type: Zcl.DataType.UINT8},
                refreshSeq: {ID: 0x000B, type: Zcl.DataType.UINT16},
                panelStatus: {ID: 0x000C, type: Zcl.DataType.UINT8},
                rotation: {ID: 0x000D, type: Zcl.DataType.UINT8},
            },
            commands: {},
            commandsResponse: {},
        }),
    ],
    fromZigbee: [fzLocal.zbee420_panel],
    toZigbee: [tzLocal.zbee420_panel],
    exposes: [
        e.enum('layout', ea.ALL, Object.keys(LAYOUTS)),
        e.enum('icon', ea.ALL, ICONS),
        e.text('line1', ea.ALL),
        e.text('line2', ea.ALL),
        e.text('line3', ea.ALL),
        e.text('line4', ea.ALL),
        e.enum('accent', ea.ALL, ['normal', 'red']),
        e.binary('invert', ea.ALL, true, false),
        e.enum('rotation', ea.ALL, ['0', '90', '180', '270']),
        e.enum('notify_led', ea.SET, Object.keys(LEDS)),
        e.enum('panel_status', ea.STATE, Object.values(STATUSES)),
        e.numeric('panel_timeouts', ea.STATE),
        e.numeric('panel_temp', ea.STATE).withUnit('°C'),
        e.numeric('panel_temp_raw', ea.STATE),
        e.numeric('refresh_seq', ea.STATE),
    ],
    ota: true,
};
