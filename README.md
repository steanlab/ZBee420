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

Always remove the batteries before connecting a programmer and back up the full 512 KB stock flash before writing new firmware. Never run a full chip erase (`Erase All` / `ea`), as factory MAC and calibration data are stored in upper flash sectors `0x5E000..0x7FFFF` (and config sector `0x0C000..0x0C28F` on `420RN` is overwritten only if you replace the firmware image).

### Wiring

Connect a bidirectional SWire/UART programmer (such as a Raspberry Pi Pico running `TlsrComSwireWriter`, or a USB-UART adapter) to the debug pads on the tag PCB.

| Tag Pad | `TlsrComSwireWriter` / Pico | USB-UART Adapter | Notes |
|---|---|---|---|
| `SWS` (`PA7`) | `SWS` / `GP0` | `TXD` | Disconnect `SWS` before booting or use a 470 to 1000 Ohm series resistor because `PA7` also drives the active-low blue LED |
| `NRST` | `NRST` / `RTS` / `GP3` | `RTS` (`TLSR825xComFlasher`) / `DTR` (WebSerial) | Hardware reset line used to wake from deep sleep and enter ROM bootloader |
| `VCC` | `3V3` | `3.3V` | Power target at 3.3 V with batteries removed |
| `GND` | `GND` | `GND` | Common ground reference |

<img width="2664" height="1968" alt="case-back" src="https://github.com/user-attachments/assets/c05b6211-fc1f-4db8-b6c6-6478ca8421ae" />

### Method 1: Bidirectional SWire Flashing via `TLSR825xComFlasher.py` (Recommended)

Clone [pvvx/TlsrComSwireWriter](https://github.com/pvvx/TlsrComSwireWriter) and check your serial device path (for example `/dev/ttyACM4` or `COMx`). First read and verify two identical backups of the stock 512 KB flash:

```bash
python3 TLSR825xComFlasher.py -p /dev/ttyACM4 -b 921600 -t 5000 rf 0 0x80000 backup1.bin
python3 TLSR825xComFlasher.py -p /dev/ttyACM4 -b 921600 -t 5000 rf 0 0x80000 backup2.bin
sha256sum backup1.bin backup2.bin
```

If automatic `RTS -> RST` reset does not wake the tag from deep sleep (`Chip sleep? -> Use reset chip (RTS-RST): see option --tact`), start the command with `-t 5000` and briefly short `RST` to `GND`, then release it during `Activate (5000 ms)...`. Do not pass `-r` between consecutive `rf` and `wf` commands: the CPU stays halted after the first successful activation, so subsequent flashing and verification commands run immediately without resetting again.

Download the matching binary from the GitHub Releases page (`Zbee420-XL3N-<version>.bin` for Stellar-XL-3N@ or `ZBee420RN-<version>.bin` for Stellar Pro 420R-N).

For **Stellar-XL-3N@ (`E31PA`)**, flash starting at `0x00000` using `wf` (write with sector erase):

```bash
python3 TLSR825xComFlasher.py -p /dev/ttyACM4 -b 921600 -t 5000 wf 0 Zbee420-XL3N-v0.1.1.bin
```

Verify that flash write protection was unlocked and the image was written cleanly by reading back the first 4 KB:

```bash
python3 TLSR825xComFlasher.py -p /dev/ttyACM4 -b 921600 -t 5000 rf 0 0x1000 check.bin
head -c 4096 Zbee420-XL3N-v0.1.1.bin | sha256sum
sha256sum check.bin
```

Both SHA-256 hashes must match. Disconnect `SWS` (`PA7`), remove programmer power, and insert batteries. On cold boot, the display refreshes within ~20 seconds and shows `ZBee420` and `Waiting...`.

### Method 2: Browser WebSerial Flasher

You can also flash `Zbee420-XL3N-<version>.bin` or `ZBee420RN-<version>.bin` from Chrome or Edge using `ATC_BLE_OEPL_Image_Upload.html` at `921600` baud (`Write Firmware` only, never `Erase All`). Because unidirectional WebSerial flashers do not verify writes, if the tag fails to boot the new firmware due to sleep timing or Status Register 2 (`CMP`) write protection, clear the flash lock and boot slots using a Raspberry Pi Pico (MicroPython) following [`docs/RECOVERY.md`](docs/RECOVERY.md), power-cycle `VCC`, and flash again.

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

Hardware specifications, pinout, and display controller protocol details are documented in [`docs/HARDWARE.md`](docs/HARDWARE.md).
