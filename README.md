# ZBee420 — Zigbee 3.0 E-Paper Tag Firmware

[![Build and Release](https://github.com/steanlab/ZBee420/actions/workflows/build.yml/badge.svg)](https://github.com/steanlab/ZBee420/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Custom open-source **Zigbee 3.0 End Device** firmware for 4.2-inch 400x300 BWR (black, white, red) Hanshow electronic shelf labels (**Stellar-XL-3N@ E31PA** and **Stellar Pro 420R-N D5LW**), built on [pvvx/ZigbeeTLc](https://github.com/pvvx/ZigbeeTLc) and derived from [steanlab/ZBee154](https://github.com/steanlab/ZBee154).

It turns proprietary ESL tags into ultra-low-power, battery-operated smart-home displays and wireless triggers for **Home Assistant**, **Zigbee2MQTT**, and **ZHA**, with zero-framebuffer row streaming and no external base station required.

---

## Supported Hardware

| Board Name | Label Model | Display Controller | Flash | Special Hardware | Firmware Binary |
|---|---|---|---|---|---|
| `BOARD_STELLAR_XL_420` | **Hanshow Stellar-XL-3N@** (E31PA) | UC8176 (OTP LUT, busy LOW) | 512 KB | ST25DV NFC (`PC4`/`PC6`), **Reed Switch (`PC5`)**, RGB LED (`PD2`/`PD3`/`PA7`) | `Zbee420-XL3N.bin` / `.zigbee` |
| `BOARD_STELLAR_PRO_420R` | **Hanshow Stellar Pro 420R-N** (D5LW) | SSD1683 (busy HIGH) | 1024 KB | ST25DV NFC (`PC4`/`PC6`), 1 MB internal flash + external SPI NOR (`PD6`), RGB LED (`PB4`/`PD3`/`PA7`) | `ZBee420RN.bin` / `.zigbee` |

> **4.2-inch Display Advantage:** At 400x300 pixels (~53.9 cm²), the canvas is **7.1x larger** than 1.54" tags and readable from 3 to 5 meters across a room.

---

## Features & Engine v2

* **Zero-Framebuffer Streaming:** Streams both 15,000-byte BWR planes directly over bit-banged SPI within the Telink TLSR8359's 32 KB deep-sleep retention RAM limit.
* **7 Built-in & Custom Layouts:**
  * `classic` — 4-row instrument table with automatic `Key: Value` or `Key|Value` left/right split and dotted dividers.
  * `sensor` — Top 48x48 icon and room title (`line2`), large 56 px bracketed hero readout (`line1`), and dual-column footer (`line3` / `line4`).
  * `alert` — Framed annunciator header with a 5-px left bar and compact colored icon badge to avoid full-width red ghosting.
  * `qr` — Asymmetric split card in landscape with a framed QR Code (Versions 1 to 5 EC-L from `line1`) and 3 metadata lines (`line2`–`line4`).
  * `chart` — Telemetry bar sparkline with 25/50/75% dotted reference lines and red peak/latest markers (array or CSV input in `line4`).
  * `custom` — Full-screen 400x300 BWR image upload (`custom_image` in Z2M via LZ+XOR compression over ZCL commands `0x10`–`0x13`).
  * `dashboard` — Header + 2 bracketed telemetry cards (`line2`, `line3`) + bottom status bar (`line4`).
* **32 Built-in Icons & Inline Tags:** Supports `icon` selection (`none`, `thermometer`, `humidity`, `door_open`, `door_closed`, `window_open`, `lock`, `unlock`, `sun`, `cloud`, `rain`, `snow`, `trash`, `washer`, `water_drop`, `flame`, `wifi`, `battery_low`, `alert`, `check`, `cross`, `bell`, `lightbulb`, `plug`, `home`, `battery_full`, `motion`, `garage`, `fan`, `air`, `moon`, `mail`, `energy`) plus inline `[icon_name]` prefixes inside text lines.
* **Typography & Rotation:** Proportional DejaVu Sans bitmap fonts (`17 px`, `20 px` bold, `56 px` hero digits) covering ASCII, German/French/Polish/Lithuanian characters, and Cyrillic, with full `0°`, `90°`, `180°`, and `270°` rotation.
* **Smart Hardware Guards:** Checks battery voltage (`PB0`) before refreshing (skipping below `2.55 V` to prevent brownouts), prevents identical-hash redraws, and reports panel temperature and busy timeouts over Zigbee.

---

## Physical Triggers: ST25DV NFC & Reed Switch (`PC5`)

* **ST25DV NFC Tap:** Both tags wake from deep sleep on RF field/activity, check `ST25DV` over I2C, blink the blue LED twice, trigger a 30-second fast-poll window + ZCL check-in, and emit a Zigbee `On/Off Toggle` command (`action: "toggle"` in Zigbee2MQTT).
* **Magnetic Reed Switch (`PC5`, Stellar-XL-3N@ only):** Moving a magnet near the casing triggers on state edge changes and emits the same Zigbee `On/Off Toggle` (`action: "toggle"` in Z2M) without spamming while held closed. Ideal for doors, mailboxes, gates, or contactless wall acknowledgments.

---

## Quick Start & Flashing

* **Full Flashing Guide:** [`docs/FLASHING.md`](docs/FLASHING.md) (`TLSR825xComFlasher.py` for XL-3N@, `tools/flash_zbee.py` + RP2040-Zero bridge for 420R-N)
* **Hardware Pinout & Disassembly:** [`docs/HARDWARE.md`](docs/HARDWARE.md)
* **Unbricking / Recovery:** [`docs/RECOVERY.md`](docs/RECOVERY.md)

### Zigbee2MQTT Setup

1. Copy [`z2m/zbee420.mjs`](z2m/zbee420.mjs) to your Zigbee2MQTT `data/external_converters/` directory (or list it under `external_converters:` in `configuration.yaml` for older Z2M 1.x).
2. Restart Zigbee2MQTT.
3. On initial flash from stock Hanshow firmware, ensure the MAC sector (`0x76000` on XL-3N@, `0xFF000` on 420R-N) and NV sectors were cleared (see [`docs/FLASHING.md`](docs/FLASHING.md)), then enable **Permit join** and power-cycle the tag.

Example MQTT payload (`zigbee2mqtt/<TAG_NAME>/set`):

```json
{
  "layout": "sensor",
  "line1": "23.4 °C",
  "line2": "Greenhouse",
  "line3": "RH: 62%",
  "line4": "Door: Closed",
  "icon": "thermometer",
  "accent": "red",
  "rotation": "0"
}
```

### Home Assistant ZHA & Blueprints

* **ZHA Quirk:** Place [`zha/quirk_zbee420.py`](zha/quirk_zbee420.py) in your ZHA custom quirks folder and enable `custom_quirks_path` in `configuration.yaml`.
* **Ready-to-Use Blueprints:** Import [`ha/zbee420_sensor.yaml`](ha/zbee420_sensor.yaml), [`ha/zbee420_alert.yaml`](ha/zbee420_alert.yaml), or [`ha/zbee420_nfc_actions.yaml`](ha/zbee420_nfc_actions.yaml).

### OTA Firmware Updates

Once flashed and paired with a valid unicast IEEE MAC address, future firmware updates can be applied over Zigbee using the `.zigbee` files published in [GitHub Releases](https://github.com/steanlab/ZBee420/releases).

---

## Comparison with Other ZBee Firmwares

| Feature | ZBee154 | ZBee213 | ZBee420 |
|---|---|---|---|
| Display Size | 1.54" (200x200) | 2.13" (250x122) | **4.2" (400x300)** |
| Physical Switch | None | None | **Reed Switch (`PC5` on XL-3N@)** |
| NFC IC | FM11NT083V | ST25DV | **ST25DV (`K`/`KC` + `LPD`)** |
| Protocol Engine | `0xFC00` v1 (5 layouts, 24 icons) | `0xFC00` v2 (7 layouts, 32 icons) | **`0xFC00` v2 (7 layouts, 32 icons, `custom_image`)** |

---

## Building & Credits

All overlay patches, fonts, icons, and source code are licensed under MIT (`LICENSE`). See [`NOTICE.md`](NOTICE.md) for third-party attributions (`pvvx/ZigbeeTLc`, DejaVu Sans, `hanshow-rp2040-programmer`).
