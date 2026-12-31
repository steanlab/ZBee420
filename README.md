# ZBee420: Zigbee 3.0 Firmware for 4.2" Hanshow Stellar E-Ink Price Tags

[![GitHub release](https://img.shields.io/github/v/release/steanlab/ZBee420?style=flat-square)](https://github.com/steanlab/ZBee420/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Zigbee 3.0](https://img.shields.io/badge/Zigbee-3.0-red.svg?style=flat-square&logo=zigbee)](https://csa-iot.org/)
[![Zigbee2MQTT](https://img.shields.io/badge/Zigbee2MQTT-26.146.0%2B_built--in-brightgreen?style=flat-square)](https://github.com/Koenkk/zigbee-herdsman-converters/pull/14238)
[![Home Assistant ZHA](https://img.shields.io/badge/Home%20Assistant-ZHA-41BDF5.svg?style=flat-square&logo=home-assistant)](zha/quirk_zbee420.py)
[![Tag](https://img.shields.io/badge/Tag-Hanshow%204.2%22%20400x300%20BWR-orange.svg?style=flat-square)](#firmware-targets)
[![SoC](https://img.shields.io/badge/SoC-Telink%20TLSR825x%20%2F%20TLSR8359-purple.svg?style=flat-square)](docs/HARDWARE.md)

Standalone **Zigbee 3.0** custom firmware for surplus **Hanshow 4.2"** electronic shelf labels (`400×300`, 3-color BWR and 4-color BWRY, based on the Telink `TLSR825x` / `TLSR8359` / `HS9118` SoC family). Originally derived from [steanlab/ZBee154](https://github.com/steanlab/ZBee154) and adapted for large-format `4.2"` panels, hardware reed switches, and both dual `CR2450-2P3.0V` battery bays (`4× CR2450`) and `CF332267` (`1050 mAh`) packs.

> **Project pages:** [Hackaday.io](https://hackaday.io/project/207886-zbee350-zbee420-35-bwry-42-zigbee-esls) | [HA Community](https://community.home-assistant.io/t/zbee-open-source-zigbee-3-0-firmware-for-15-hanshow-e-ink-price-tags-1-54-to-4-37-native-z2m-merged-zha-blueprints/1040825) | [Reddit](https://www.reddit.com/r/homeassistant/comments/1yqxkcw/a_comment_here_convinced_me_to_finish_the_42/) | [Releases & OTA](https://github.com/steanlab/ZBee420/releases) | [Flashing Guide](docs/FLASHING.md) | [Hardware Reference](docs/HARDWARE.md)

<img src="docs/images/zbee420_demo.jpg" alt="Hanshow Stellar 4.2&quot; tag running ZBee420 Zigbee 3.0 firmware" width="100%">

## Why 4.2"?

| Metric | Compact ESL Tags (`1.54"`) | Medium ESL Tags (`2.13"`) | Hanshow Stellar `4.2"` (`ZBee420`) |
| :--- | :--- | :--- | :--- |
| **Display Area & Density** | `200×200` (~`7.6 cm²`, `184 DPI`) | `250×122` (~`11.8 cm²`, `130 DPI`) | `400×300` (~`53.9 cm²`, `~120 DPI`) |
| **Battery Capacity** | `1× CR2450` / `2× CR2430` | `2× CR2450` (`600+ mAh`) | Dual `CR2450-2P3.0V` bays (`4× CR2450` total) |
| **Ideal Use Case** | Single-metric tiles, door/window alerts | Compact room dashboards | Full-room dashboards, weather charts, QR panels |
| **Unique Hardware** | RGB LED, NFC tap | RGB LED, NFC tap | **Hardware Reed Switch** (`XL3N`), NFC tap |

## ZBee Firmware Family

Part of the unified **ZBee** open-source Zigbee 3.0 firmware series for surplus Hanshow e-paper ESL tags:

| Repository | Size | Resolution & Colors | SoC | Supported Tag Models | Protocol Engine |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **[ZBee154](https://github.com/steanlab/ZBee154)** | 1.54" / 1.60" | `200×200` (BWRY / BWR) | `TLSR8359` | Nebular 154Q-N / Plus / Pro, Nebular 154R-N, Stellar Pro-154R-N, Polaris 160SQ-NP | `0xFC00` v1 (5 layouts, 24 icons) |
| **[ZBee213](https://github.com/steanlab/ZBee213)** | 2.13" / 2.30" | `250×122` BWR/BWRY, `212×104` BW | `TLSR8359` | Stellar Pro-213R-N, Stellar-M3N@ (`JD79656`/`SSD1680`/`UC`), Stellar-MN@, Stellar-MFN@, Polaris Pro 230SQ-N | `0xFC00` v2 (7 layouts, `dashboard`, LZ4 + `ZBS1`, 32 icons) |
| **[ZBee350](https://github.com/steanlab/ZBee350)** | 3.50" | `480×232` (BWRY) | `TLSR8258` / `TLSR8359` | Polaris Pro 350EQ-HN (`HSEL40_03_50M_46`) | `0xFC00` v2 (7 layouts, `dashboard`, 20 KiB LZ4 + `ZBS1`, 32 icons) |
| **[ZBee420](https://github.com/steanlab/ZBee420)** *(this repo)* | 4.20" | `400×300` (BWR / BWRY) | `TLSR825x` / `TLSR8359` | Stellar-XL-3N@ E31PA *(reed switch)*, Stellar Pro 420R-N D5LW, Polaris Pro 420 QN (`HSEL3_04_20M_32`) | `0xFC00` v2 (7 layouts, `dashboard`, 16 KiB LZ4 + `ZBS1`, 32 icons) |
| **[ZBee437](https://github.com/steanlab/ZBee437)** | 4.37" | `480×176` (BWRY) | `TLSR8258` | Nebular Pro 437Q-N (`HSEL4Q_04_37M_32`) | `0xFC00` v2 (7 layouts, `dashboard`, 12 KiB LZ4 + `ZBS1`, 32 icons) |

> **Hardware warning:** Flash memory layouts, `SWS` unlock sequences, and pinouts differ significantly even *within* the `4.2"` lineup (`USB-UART` on `XL3N` vs `RP2040 SWire` on `420RN`). Always verify your exact PCB revision before flashing.

## Firmware Targets

| Firmware Target | OTA `IMAGE_TYPE` | Tag Model & PCB | Display Controller | Flashing Method & Key Hardware |
| :--- | :--- | :--- | :--- | :--- |
| `Zbee420-XL3N` | `0x8420` | **Stellar-XL-3N@** (`E31PA`, green `HSEL5104_2M_69_01`) | `UC8176` / `IL0398` (`400×300` BWR) | **USB-UART** (`TLSR825xComFlasher.py`), 512 KB flash (`TLSR8359`), **Reed Switch (`PC5`)**, Red LED (`PD2`), 10-pin `NT082C` NFC (`ST25DV` on some units) |
| `ZBee420RN` | `0x8421` | **Stellar Pro 420R-N** (`D5LW`, black `HSEL5_04_20M_33`) | `SSD1683` (`400×300` BWR) | **RP2040 SWire** (`tools/flash_zbee.py`), 1 MB flash (`HS9118` single IC), shared `PB4` (`EPD_CS` / `LED_RED`), optional `PD6` NOR and NFC support |
| `ZBee420QN` | `0x8422` | **Polaris Pro 420 QN** (`HSEL3_04_20M_32`) | `JD79668` (`400×300` **BWRY**) | **RP2040 SWire** (`tools/flash_zbee.py`), 1 MB flash (MAC/Cal remapped to `0x76000`/`0x77000`, `0xFE000..0xFFFFF` preserved), `CF332267` `1050 mAh` pack, `PD6` SPI NOR (`0xB9` DPD), `ST25DV` NFC, `PC5` reed/btn |

## Key Capabilities

**Direct Zigbee 3.0 End Device:** pairs directly with Zigbee2MQTT or Home Assistant ZHA over your existing Zigbee mesh without a vendor gateway or OpenEPaperLink AP (~15 s full BWR refresh).

**Band-cached upper-SRAM renderer:** renders `400×300` BWR graphics via an upper-SRAM 40-row band cache (`4,000 B`) and `2 KB` LZ4 window alongside the `32 KB` deep-sleep retention RAM architecture.

**7 built-in layouts via custom Zigbee cluster `0xFC00` + `ZBS1` 24h Sparklines:** supports `classic`, `sensor`, `alert`, `qr`, `chart`, `custom` (full-screen `400×300` LZ+XOR `custom_image` or compact ~220–300 B `ZBS1` 1–4 sensor 24h sparkline scenes retained across deep sleep in `zbs1_ret[512]` with auto-`custom` switching and hash deduplication), and `dashboard`, plus runtime orientation (`0° / 90° / 180° / 270°`) for landscape (`400×300`) and portrait (`300×400`) mounting.

**32 icons (`48×48` / `32×32` + inline `[icon]` tags) & packed UTF-8 fonts:** crisp weather and sensor icons scaled for the `4.2"` canvas, covering ASCII, German/French/Polish/Lithuanian, and Cyrillic.

**Magnetic Reed Switch (`PC5` on `XL3N`) & NFC Tap:** detects magnet open/close edges on `XL3N` and supports NFC wake-up on `PC4` IRQ (`NT082C` / `ST25DV` on populated PCBs), blinking the blue LED twice and emitting a Zigbee `Toggle` (`0x0006` / Z2M `action: "toggle"`).

**Battery monitoring (`PB0` ADC) & brownout protection:** prevents coin-cell brownout resets during e-paper updates, supporting Zigbee OTA and NV state persistence.

## Quick Start & Flashing

> **CRITICAL:** `Stellar-XL-3N@` (`E31PA`) and `Stellar Pro 420R-N` (`D5LW`) expose their pads directly inside the battery bay without opening the shell, whereas `Polaris Pro 420 QN` (`HSEL3_04_20M_32`) uses a hermetically welded enclosure with programming pads facing the solid rear plastic wall. Do not mix tools, binaries, or wiring across PCB revisions.

<p align="center">
  <img src="docs/images/xl3n-wiring.jpg" alt="Hanshow Stellar-XL-3N@ (E31PA) wiring" width="420">
  <img src="docs/images/420rn-wiring.jpg" alt="Hanshow Stellar Pro 420R-N (D5LW) wiring" width="420">
</p>

1. **Read [`docs/FLASHING.md`](docs/FLASHING.md)** to identify your tag PCB (`E31PA` green `HSEL5104_2M_69_01` vs `D5LW` black `HSEL5_04_20M_33`) and follow the matching wiring diagram.
2. **Back up the stock flash** before writing anything (`512 KB` on `XL3N` via `TLSR825xComFlasher.py`, or `1024 KB` on `420RN`/`420 QN` via `tools/flash_zbee.py --dump`). On initial flash from stock firmware, clear the MAC (`0x76000` on `XL3N`/`420 QN`, `0xFF000` on `420RN`) and NV (`0x34000`, `0x7A000`) sectors while preserving factory calibration/config (`0x77000` on `XL3N`, `0xFE000` on `420RN`, and `0x0FE000..0x0FFFFF` on `420 QN`—handled automatically by `tools/flash_zbee.py`).
3. **Flash** the matching binary from [Releases](https://github.com/steanlab/ZBee420/releases): for `Stellar-XL-3N@` (`E31PA`), flash `Zbee420-XL3N.bin` via USB-UART and `TLSR825xComFlasher.py`; for `Stellar Pro 420R-N` (`D5LW`) or `Polaris Pro 420 QN` (`HSEL3_04_20M_32`), flash `ZBee420RN.bin` or `ZBee420QN.bin` via RP2040-Zero SWire bridge (`v1.6`) and [`tools/flash_zbee.py`](tools/flash_zbee.py) with `--erase-mac --erase-nv`.
4. **Disconnect `SWS` (`PA7`)** and **pair** with your Zigbee coordinator (power-cycle the tag when factory-new, trigger the `PC5` reed switch on `XL3N`, or power-cycle 5x to factory reset on `420RN`), then configure Zigbee2MQTT or ZHA below.

### Polaris Pro 420 QN Drilling & Pogo Jig

Unlike `XL3N` and `420RN`, the `Polaris Pro 420 QN` (`HSEL3_04_20M_32`) enclosure is ultrasonically welded and places its programming pads (`NRST`, `TXD`, `RXD`, `SWS`, `VCC`, and `GND`) face-down against the 1.9 mm ABS rear shell rather than inside the removable battery bay. To access `NRST`, `SWS`, `VCC`, and `GND` without cracking the bezel or risking the e-ink glass, use the parametric 3D-printed drilling and pogo jig in [`cad/polaris-420qn-jig/`](cad/polaris-420qn-jig/).

The jig uses a rigid outer cradle keyed to the 88 x 100 mm housing and the 30.5 mm battery compartment step, paired with top-drop inserts so you can drill and flash without shifting the tag. Two split drilling inserts (`drill_a` for `NRST` + `VCC` at 9.0 mm spacing, and `drill_b` for `SWS` + `GND` at 4.5 mm spacing) accommodate 14G or 15G blunt needle steel bushings despite the tight 2.25 mm pad pitch, while a dedicated `pogo` insert (`11.0 mm` height) aligns standard 16.5 mm `P50` or `P75` pogo pins to the pads recessed roughly 4.0 mm beneath the rear wall. Always remove the `CF332267` 3.0 V battery first, use a hard depth stop set around 14.1 to 14.2 mm from the top of the 12.0 mm drilling guide (preferably with a manual pin vise or flat-bottom carbide PCB endmill so a twist bit cannot grab and tear the pads), or use the `slot` insert to cut a single 3.2 mm window. Full assembly notes and STL files are documented in [`cad/polaris-420qn-jig/README.md`](cad/polaris-420qn-jig/README.md).

## Home Assistant & Zigbee2MQTT Setup

### Zigbee2MQTT (Recommended)

> **Native support merged ([#14238](https://github.com/Koenkk/zigbee-herdsman-converters/pull/14238)):** `ZBee420` is built into `zigbee-herdsman-converters >= 26.146.0` (live on Z2M `dev` and arriving in the next stable Z2M release). If your Z2M build already includes it, skip step 1 below.

1. On older Zigbee2MQTT 2.x releases, copy [`z2m/zbee420.mjs`](z2m/zbee420.mjs) into your Zigbee2MQTT `external_converters/` directory and enable external converters in `configuration.yaml`:

```yaml
advanced:
  enable_external_js: true
```

2. Restart Zigbee2MQTT, pair the tag, and publish display updates to `zigbee2mqtt/<device>/set`:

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

> **OTA Updates:** `.zigbee` OTA images are attached to each release in [Releases](https://github.com/steanlab/ZBee420/releases).

### Home Assistant ZHA & Blueprints

Copy [`zha/quirk_zbee420.py`](zha/quirk_zbee420.py) into your ZHA `custom_zha_quirks` directory and add `zha: custom_quirks_path: ...` to `configuration.yaml`. Ready-to-import Blueprints are provided in [`ha/zbee420_sparklines.yaml`](ha/zbee420_sparklines.yaml), [`ha/zbee420_sensor.yaml`](ha/zbee420_sensor.yaml), [`ha/zbee420_alert.yaml`](ha/zbee420_alert.yaml), and [`ha/zbee420_nfc_actions.yaml`](ha/zbee420_nfc_actions.yaml) (and CLI `ZBS1` test generator in [`tools/zbs1_test.py`](tools/zbs1_test.py)).

## Documentation

| Document | Contents |
| :--- | :--- |
| [Hardware & Pinouts](docs/HARDWARE.md) | `E31PA` (`HSEL5104_2M_69_01`) vs `D5LW` (`HSEL5_04_20M_33`) PCB identification, `UC8176` & `SSD1683`, `PC5` reed, `NT082C` / `ST25DV` NFC, `PB4` shared CS/LED |
| [Flashing & Backup](docs/FLASHING.md) | USB-UART (`TLSR825xComFlasher.py`) & RP2040 SWire (`tools/flash_zbee.py`) wiring, flash backup, `D5LW` internals, OTA updates |
| [Recovery & Troubleshooting](docs/RECOVERY.md) | `PA7` / `SWS` lock-out recovery, `PB4` bus collision fixes, deep-sleep recovery |
| [Recovery Script](tools/unlock_wipe.py) | Standalone Pico MicroPython SWire unlock and BootROM multi-slot wipe utility |
| [RP2040 SWire Flasher](tools/flash_zbee.py) | CLI flasher for `Stellar Pro 420R-N` (`D5LW`) with `< 0x40000` protection, `--dump`, `--erase-mac`, and `--erase-nv` |
| [ZBS1 Sparkline Test Tool](tools/zbs1_test.py) | Generates or publishes compact `ZBS1` 1–4 sensor 24h sparkline `custom_image` payloads |
| [Z2M Converter](z2m/zbee420.mjs) | Zigbee2MQTT external converter for older Z2M builds (`26.146.0+` includes native built-in support) |
| [ZHA Quirk](zha/quirk_zbee420.py) | Home Assistant ZHA quirk (`0xFC00` + `0x10..0x13` image commands) |
| [Polaris Pro 420 QN Jig](cad/polaris-420qn-jig/) | OpenSCAD source, STL files, and rear-wall drilling/pogo guide for sealed `Polaris Pro 420 QN` (`HSEL3_04_20M_32`) enclosures |

## License & Credits

Derived from [ZBee154](https://github.com/steanlab/ZBee154) and built on [ZigbeeTLc](https://github.com/pvvx/ZigbeeTLc) / Telink Zigbee SDK. Project code and documentation are released under the [MIT License](LICENSE). See [NOTICE.md](NOTICE.md) for upstream attributions.
