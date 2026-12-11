# ZBee420

Custom **Zigbee 3.0 End Device** firmware for **Hanshow Stellar-XL-3N@ E31PA** (`Zbee420-XL3N`) and **Hanshow Stellar Pro 420R-N (D5LW)** (`ZBee420RN`) 4.2-inch 400x300 black/white/red (BWR) electronic shelf labels, built on [pvvx/ZigbeeTLc](https://github.com/pvvx/ZigbeeTLc) and derived from [steanlab/ZBee154](https://github.com/steanlab/ZBee154).

The firmware exposes full display control over standard Zigbee clusters and custom cluster `0xFC00` with ready-to-use integrations for Zigbee2MQTT, Home Assistant ZHA, and OTA updates.

## Supported 4.2-inch Variants

| Firmware File | Tag Model | Display Controller | Special Hardware | OTA `IMAGE_TYPE` |
|---|---|---|---|---|
| `Zbee420-XL3N` | Hanshow Stellar-XL-3N@ E31PA | UC8176 / IL0398 (OTP) | Built-in reed switch (`PC5`), dedicated `LED_RED` (`PD2`) | `0x8420` |
| `ZBee420RN` | Hanshow Stellar Pro 420R-N (D5LW) | SSD1683 (OTP) | External SPI NOR flash (`PD6`), `PB4` shared between `EPD_CS` and `LED_RED` | `0x8421` |

## What Makes These 4.2-inch Tags Unique

Compared to compact 1.54-inch, 2.13-inch, and 2.9-inch shelf tags, the 4.2-inch Stellar family offers a distinct combination of display ergonomics and hardware inputs that turn a passive price tag into an interactive room terminal.

| Feature | Compact ESL Tags (1.54" / 2.13") | 4.2-inch Stellar Tags (`Zbee420-XL3N` / `ZBee420RN`) | Practical Advantage |
|---|---|---|---|
| Display Area and Density | 200x200 (~7.6 cm2, 184 DPI) | 400x300 (~53.9 cm2, 120 DPI) | 7.1x larger viewing area, clearly legible from 3 to 5 meters across a room |
| Aspect Ratio | 1:1 square or narrow strip | 4:3 landscape or 3:4 portrait | Accommodates key-value tables, dual-column footers, wide charts, and side-by-side QR cards |
| Physical Inputs | NFC tap only | ST25DV NFC IC (plus built-in Reed Switch `PC5` on `XL3N`) | Responds to smartphone NFC taps, and on `XL3N` also to any nearby magnet without touching a phone |
| NFC Subsystem | Legacy 13.56 MHz tag IC | STMicroelectronics ST25DV with `LPD` power gating | Reliable RF field interrupt (`PC4`) with minimal standby current |
| Power and Battery | Single CR2450 | High-capacity battery stage (`PB0` ADC) | Supports frequent 4.2-inch BWR refreshes alongside continuous NFC and sensor monitoring |

### Possibilities Enabled by the Built-in Reed Switch (`PC5` on Stellar-XL-3N@)

Most electronic shelf labels lack mechanical switches and can only wake up via radio polling or an NFC smartphone tap. The Stellar-XL-3N@ includes a magnetic reed switch wired directly to `PC5` with hardware deep-sleep GPIO wakeup, unlocking multiple standalone smart-home workflows.

| Use Case | Behavior |
|---|---|
| Door, Window, Gate, or Mailbox Sensor with Local Display | Mount the tag near a frame and place a small magnet on the moving part. Opening or closing wakes the MCU immediately via `PC5`, triggers an outgoing Zigbee `On/Off` `Toggle` command, opens a 30-second fast-poll window, and refreshes the 4.2-inch status display |
| Contactless Alert Acknowledgment or Scene Trigger | Keep a small magnetic fob or stylus next to the tag. Passing the magnet near the enclosure clears an active alert or triggers Home Assistant automations without unlocking a phone |
| Sealed or Behind-Glass Operation | Magnetic actuation passes cleanly through acrylic, wood, glass, and weatherproof enclosures for outdoor sheds, garages, greenhouses, or server cabinets |
| Dual-Input Room Controller | Combine magnetic contact events for physical triggers with ST25DV NFC taps for smartphone-initiated Zigbee check-ins and automations |

## Key Capabilities

The display engine renders five layouts (`classic`, `sensor`, `alert`, `qr`, `chart`) with 0/90/180/270 degree rotation and dark theme inversion (`invert`) using zero-framebuffer row streaming to fit inside the 32 KB deep-sleep retention RAM limit.

Text rendering uses proportional UTF-8 DejaVu Sans bitmap fonts (`17 px` regular, `20 px` bold, and `28 px` scaled `2x` to `56 px` bold digits) supporting English, Cyrillic (Russian, Ukrainian, Belarusian), Polish, Lithuanian, German/French basics, and UI symbols (`°`, `±`, `€`, `£`, `₴`, `₽`, arrows, checkmarks). Built-in `48x48` pixel-art icons (24 icons) and an on-device QR encoder (Versions 1 to 5 EC-L, up to 106 bytes) eliminate bitmap transfers over Zigbee.

On the Zigbee network, the device behaves as a sleepy Zigbee 3.0 End Device with Power Configuration (`voltage` and `battery`), Identify (green LED pulse), Poll Control, OTA Upgrade (`.zigbee`), RGB LED notifications (`red`, `green`, `blue`, `yellow`), NV flash persistence across battery swaps, and brownout protection below `2550 mV`.

## Complete Flashing Guide

Always remove the batteries before connecting a programmer and back up the full 512 KB stock flash before writing new firmware. Never run a full chip erase (`Erase All` / `ea`), as factory MAC and calibration data reside in upper sectors (`0x5E000..0x7FFFF` on `E31PA`) and board config resides in `0x0C000..0x0C28F` on `D5LW`.

### Wiring

Connect a bidirectional SWire/UART programmer (such as a Raspberry Pi Pico / RP2040-Zero running `TlsrComSwireWriter` or `hanshow-rp2040-programmer`) to the debug pads on the tag PCB.

| Tag Pad | `TlsrComSwireWriter` / RP2040-Zero | Notes |
|---|---|---|
| `SWS` (`PA7`) | `SWS` / `GP0` (via 1 kOhm) + `GP1` | Disconnect `SWS` before booting or use a 470 to 1000 Ohm series resistor because `PA7` also drives the active-low blue LED |
| `NRST` | `RST` / `RTS` / `GP2` | On `hanshow-rp2040-programmer`, `GP2` pulls `RST` low only while both `DTR` and `RTS` are asserted |
| `VCC` | `3V3` | Power target at 3.3 V with batteries removed |
| `GND` | `GND` | Common ground reference |

<img width="2664" height="1968" alt="case-back" src="https://github.com/user-attachments/assets/c05b6211-fc1f-4db8-b6c6-6478ca8421ae" />
<img width="2664" height="2160" alt="Untitled-2" src="https://github.com/user-attachments/assets/30bb2b38-893d-4428-878b-d443ebb2a2e0" />


### Flashing via `TLSR825xComFlasher.py` (`Stellar-XL-3N@ E31PA`)

Clone [pvvx/TlsrComSwireWriter](https://github.com/pvvx/TlsrComSwireWriter) and check your serial device path (for example `/dev/ttyACM4` or `COMx`). First read and verify two identical backups of the stock 512 KB flash:

```bash
python3 TLSR825xComFlasher.py -p /dev/ttyACM4 -b 921600 -t 5000 rf 0 0x80000 backup1.bin
python3 TLSR825xComFlasher.py -p /dev/ttyACM4 -b 921600 -t 5000 rf 0 0x80000 backup2.bin
sha256sum backup1.bin backup2.bin
```

If automatic `RTS -> RST` reset does not wake the tag from deep sleep (`Chip sleep? -> Use reset chip`), briefly short `RST` to `GND` and release it during `Activate (5000 ms)...`. Do not pass `-r` between consecutive commands so the CPU stays halted.

Download `Zbee420-XL3N-<version>.bin` from the GitHub Releases page and flash it starting at `0x00000` using `wf` (write with sector erase):

```bash
python3 TLSR825xComFlasher.py -p /dev/ttyACM4 -b 921600 -t 5000 wf 0 Zbee420-XL3N-v0.1.1.bin
```

Verify that the image was written cleanly by reading back the first 4 KB:

```bash
python3 TLSR825xComFlasher.py -p /dev/ttyACM4 -b 921600 -t 5000 rf 0 0x1000 check.bin
head -c 4096 Zbee420-XL3N-v0.1.1.bin | sha256sum
sha256sum check.bin
```

Both SHA-256 hashes must match. Disconnect `SWS` (`PA7`), remove programmer power, and insert batteries. On cold boot, the display refreshes within ~20 seconds and shows `ZBee420` and `Waiting...`.

### Flashing via `tools/flash_zbee.py` (`Stellar Pro 420R-N D5LW`)

On **Stellar Pro 420R-N (`D5LW`)** over the RP2040-Zero SWire PIO bridge (`hanshow-rp2040-programmer`), upstream `TLSR825xComFlasher.py` fails during writes with `Timeout! Flash status 0xff!` due to MSPI auto-read polling and `DTR+RTS` reset rules. Use the included `tools/flash_zbee.py` script instead (it also works on `E31PA`):

```bash
sudo ~/hanshow-rp2040-programmer/.venv/bin/python tools/flash_zbee.py \
  --programmer-dir ~/hanshow-rp2040-programmer \
  -p /dev/ttyACM4 ZBee420RN-v0.1.1.bin
```

The script automatically asserts `DTR+RTS` to trigger `GP2` reset, wakes the SPI flash (`0xAB`), clears 2-byte `SR1`/`SR2` protection, writes sector `0` last, and verifies full readback SHA-256. Disconnect `SWS` (`PA7`) and power-cycle the tag when finished. If a tag is ever stuck with locked flash protection and refuses SWire activation, follow [`docs/RECOVERY.md`](docs/RECOVERY.md) with a Raspberry Pi Pico running MicroPython.

### Future Updates via Zigbee OTA

Once flashed by wire, future firmware upgrades are delivered over Zigbee OTA using the matching `.zigbee` file (`Zbee420-XL3N-<version>.zigbee` or `ZBee420RN-<version>.zigbee`) from the GitHub Releases page.

## Zigbee2MQTT and ZHA Setup

Copy `z2m/zbee420.mjs` into your Zigbee2MQTT `external_converters` directory, enable `advanced.enable_external_js: true` in `configuration.yaml`, and restart Zigbee2MQTT. Pair the tag or wake it with an NFC tap (or magnet swipe on `XL3N`). For Home Assistant ZHA, install `zha/quirk_zbee420.py` as a custom quirk.

Example payload published to `zigbee2mqtt/<friendly_name>/set`:

```json
{
  "layout": "sensor",
  "icon": "thermometer",
  "line1": "23.4°C",
  "line2": "WORKSHOP",
  "line3": "Humidity: 46%",
  "line4": "Updated: 14:20",
  "accent": "red",
  "invert": false
}
```

Hardware specifications, pinout, and display controller protocol details are documented in [`docs/HARDWARE.md`](docs/HARDWARE.md), and low-level flashing details for `D5LW` are documented in [`docs/FLASHING.md`](docs/FLASHING.md).
