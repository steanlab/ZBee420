# ZBee420

Custom **Zigbee 3.0 End Device** firmware for the **Hanshow Stellar-XL-3N@ E31PA** 4.2-inch 400x300 black/white/red (BWR) electronic shelf label, built on [pvvx/ZigbeeTLc](https://github.com/pvvx/ZigbeeTLc) and derived from [steanlab/ZBee154](https://github.com/steanlab/ZBee154).

The firmware exposes full display control over standard Zigbee clusters and custom cluster `0xFC00` with ready-to-use integrations for Zigbee2MQTT, Home Assistant ZHA, and OTA updates.

## What Makes the 4.2-inch Stellar-XL-3N@ Unique

Compared to compact 1.54-inch, 2.13-inch, and 2.9-inch shelf tags, the Stellar-XL-3N@ E31PA offers a distinct combination of display ergonomics and dual physical inputs that turn a passive price tag into an interactive room terminal.

| Feature | Compact ESL Tags (1.54" / 2.13") | Hanshow Stellar-XL-3N@ E31PA (4.2") | Practical Advantage |
|---|---|---|---|
| Display Area and Density | 200x200 (~7.6 cm2, 184 DPI) | 400x300 (~53.9 cm2, 120 DPI) | 7.1x larger viewing area, clearly legible from 3 to 5 meters across a room |
| Aspect Ratio | 1:1 square or narrow strip | 4:3 landscape or 3:4 portrait | Accommodates key-value tables, dual-column footers, wide charts, and side-by-side QR cards |
| Physical Inputs | NFC tap only | ST25DV NFC IC plus built-in Reed Switch (`PC5`) | Responds both to smartphone NFC taps and to any nearby magnet without touching a phone |
| NFC Subsystem | Legacy 13.56 MHz tag IC | STMicroelectronics ST25DV with `LPD` power gating | Reliable RF field interrupt (`PC4`) with minimal standby current |
| Power and Battery | Single CR2450 | High-capacity battery stage (`PB0` ADC) | Supports frequent 4.2-inch BWR refreshes alongside continuous NFC and reed monitoring |

### Possibilities Enabled by the Built-in Reed Switch (`PC5`)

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

Always remove the batteries before connecting a programmer and back up the full 512 KB stock flash before writing new firmware. Never run a full chip erase (`Erase All` / `ea`), as factory MAC and calibration data are stored in upper flash sectors `0x5E000..0x7FFFF`.

### Wiring

Connect a bidirectional SWire/UART programmer (such as a Raspberry Pi Pico running `TlsrComSwireWriter`, or a USB-UART adapter) to the debug pads on the tag PCB.

| Tag Pad | `TlsrComSwireWriter` / Pico | USB-UART Adapter | Notes |
|---|---|---|---|
| `SWS` (`PA7`) | `SWS` / `GP0` | `TXD` | Disconnect `SWS` before booting or use a 470 to 1000 Ohm series resistor because `PA7` also drives the active-low blue LED |
| `NRST` | `NRST` / `RTS` / `GP3` | `DTR` | Hardware reset line used to enter ROM bootloader |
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

Download `ZBee420-<version>.bin` from the GitHub Releases page and flash it starting at `0x00000` using `wf` (write with sector erase):

```bash
python3 TLSR825xComFlasher.py -p /dev/ttyACM4 -b 921600 -t 5000 wf 0 ZBee420-v0.1.0.bin
```

Verify that flash write protection was unlocked and the image was written cleanly by reading back the first 4 KB:

```bash
python3 TLSR825xComFlasher.py -p /dev/ttyACM4 -b 921600 -t 5000 rf 0 0x1000 check.bin
head -c 4096 ZBee420-v0.1.0.bin | sha256sum
sha256sum check.bin
```

Both SHA-256 hashes must match. Disconnect `SWS` (`PA7`), remove programmer power, and insert batteries. On cold boot, the display refreshes within ~20 seconds and shows `ZBee420` and `Waiting...`.

### Method 2: Browser WebSerial Flasher

You can also flash `ZBee420-<version>.bin` from Chrome or Edge using `ATC_BLE_OEPL_Image_Upload.html` at `921600` baud (`Write Firmware` only, never `Erase All`). Because unidirectional WebSerial flashers do not verify writes, if the tag fails to boot the new firmware due to sleep timing or Status Register 2 (`CMP`) write protection, clear the flash lock and boot slots using a Raspberry Pi Pico (MicroPython) following [`docs/RECOVERY.md`](docs/RECOVERY.md), power-cycle `VCC`, and flash again.

### Future Updates via Zigbee OTA

Once ZBee420 is flashed by wire, future firmware upgrades are delivered over Zigbee OTA using the `.zigbee` file from the GitHub Releases page.

## Zigbee2MQTT and ZHA Setup

Copy `z2m/zbee420.mjs` into your Zigbee2MQTT `external_converters` directory, enable `advanced.enable_external_js: true` in `configuration.yaml`, and restart Zigbee2MQTT. Pair the tag or wake it with an NFC tap or magnet swipe. For Home Assistant ZHA, install `zha/quirk_zbee420.py` as a custom quirk.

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
