# Flashing & Recovery Guide (ZBee420)

Flashing tools and safety rules differ between the two `4.2"` hardware revisions. **Read carefully before connecting wires.**

## Part I: Hardware Identification & Wiring

### Option A: Stellar-XL-3N@ (`E31PA`) via USB-UART

```
Tag Revision:   Hanshow Stellar-XL-3N@ (E31PA)
PCB / Marking:  Green PCB, HSEL5104_2M_69_01 (battery-contact side)
Internal Flash: 512 KB (Cal @ 0x77000, MAC @ 0x76000)
Controller:     UC8176 / IL0398 (active-low BUSY)
Tool:           TLSR825xComFlasher.py (3.3 V USB-UART)
```

#### 1. Wiring
No enclosure teardown is needed on `E31PA` (green PCB marked `HSEL5104_2M_69_01` on the battery-contact side): remove both `CR2450-2P3.0V` battery trays and connect a `3.3 V` USB-to-UART adapter (`CH340` or `CP2102`, avoiding `FT232RL` and adapters with LEDs heavily loading `RX`) to the 4 exposed test pads inside the battery compartment:

| Adapter Pin | Tag Pad | Notes |
|---|---|---|
| `3.3V` | `VCC` | Must be `3.3 V` (never `5 V`) |
| `GND` | `GND` | Common ground |
| `TX` | `SWS` (`PA7`) | Connect through a **`1 kOhm` resistor** |
| `RX` | `SWS` (`PA7`) | Connect directly to `SWS` (tag side of the `1 kOhm` resistor) |
| `RTS` (optional) | `RESET` | Or short `RESET` briefly to `GND` manually during `Activate` |

#### 2. Backup Factory Flash (`512 KB`)
```bash
python3 TLSR825xComFlasher.py -p /dev/ttyUSB0 -t 500 rf 0 0x80000 backup_xl3n_512k.bin
```
Verify you obtained a non-empty `524,288`-byte image before erasing anything.

#### 3. Clear Stock MAC/NV Sectors (Initial Flash Only)
**NEVER run chip erase (`ea`)**, as that destroys radio calibration at `0x77000`. Instead, erase only the 4 KB MAC sector (`0x76000`) and Zigbee NV sectors (`0x34000` and `0x7A000`):
```bash
python3 TLSR825xComFlasher.py -p /dev/ttyUSB0 -t 500 es 0x76000 0x1000
python3 TLSR825xComFlasher.py -p /dev/ttyUSB0 -t 500 es 0x34000 0xc000
python3 TLSR825xComFlasher.py -p /dev/ttyUSB0 -t 500 es 0x7a000 0x6000
```

#### 4. Flash Firmware
```bash
python3 TLSR825xComFlasher.py -p /dev/ttyUSB0 -t 500 wf 0 Zbee420-XL3N-<version>.bin
```
Disconnect `SWS` (`PA7`), insert batteries, and pair with your Zigbee coordinator.

> **Stuck in Deep Sleep or Write-Protected?** If `TLSR825xComFlasher.py` cannot activate the tag or reports write protection, see [RECOVERY.md](RECOVERY.md) (`tools/unlock_wipe.py` on a Raspberry Pi Pico).

---

### Option B: Stellar Pro 420R-N (`D5LW`) via RP2040-Zero SWire

```
Tag Revision:   Hanshow Stellar Pro 420R-N (D5LW)
PCB / Marking:  Black PCB, HSEL5_04_20M_33 (MCU side), single HS9118 IC
Internal Flash: 1024 KB (JEDEC eb6014, Cal @ 0xFE000, MAC @ 0xFF000)
Controller:     SSD1683 (active-high BUSY)
Tool:           tools/flash_zbee.py + hanshow-rp2040-programmer (v1.6 UF2)
```

The `D5LW` revision carries a `1024 KB` (`JEDEC eb6014`) internal flash inside `HS9118` with 16-bit write-protection bits (`SR2`/`CMP`), requiring `tools/flash_zbee.py` and an RP2040-Zero / Pico flashed with [`hanshow-rp2040-programmer` (v1.6 UF2)](https://github.com/gerard780/hanshow-rp2040-programmer).

1. No enclosure teardown is needed on the black `HSEL5_04_20M_33` (`D5LW`) PCB: remove the battery cover and both `CR2450-2P3.0V` packs to expose the 6-pad edge header (`GND`, `RST`, `TX`, `VCC`, `RX`, `SWS`), then connect the RP2040-Zero bridge (`v1.6`) as `GP0` (via `1 kOhm` resistor) -> `SWS`, `GP1` -> `SWS`, `GP2` -> `RST`, `3V3` -> `VCC`, `GND` -> `GND`.
2. Clone `hanshow-rp2040-programmer` alongside `ZBee420` (or set `HANSHOW_PROGRAMMER_DIR`) and install its Python venv (`pyserial`, `pyusb`).
3. On initial flash from stock firmware, back up all `1024 KB`, clear multicast vendor MAC (`0xFF000`) and Zigbee NV (`0x34000..0x3FFFF`, `0x7A000..0x7FFFF`), flash `ZBee420RN.bin`, verify SHA-256 readback, and reset:
```bash
cd ~/hanshow-rp2040-programmer
sudo .venv/bin/python ~/ZBee420/tools/flash_zbee.py \
    -p /dev/ttyACM0 \
    --dump ~/backup_420rn_1024k.bin \
    --erase-mac --erase-nv \
    ~/Downloads/ZBee420RN-<version>.bin
```
4. For subsequent updates when preserving existing Zigbee pairing/MAC, omit `--erase-mac --erase-nv` (or use wireless Zigbee OTA).
5. **Disconnect `SWS` (`PA7`)** before inserting batteries, because `PA7` doubles as the active-low Blue LED.

---

## Part II: Why `tools/flash_zbee.py` Exists (`D5LW` Internals)

Standard `TLSR825xComFlasher.py` reads flash via `rf` on `D5LW` yet immediately fails on writes (`Timeout! Flash status 0xff!`), and `hanshow-rp2040-programmer`'s built-in `flash_application.py` caps writes at `128 KB`. `tools/flash_zbee.py` solves four hardware constraints simultaneously:

| Issue | Root Cause on `D5LW` / RP2040 Bridge | Fix in `tools/flash_zbee.py` |
|---|---|---|
| **Reset Gate (`DTR+RTS`)** | `hanshow-rp2040-programmer` pulls `GP2` (`RST`) low only while **both `DTR` and `RTS`** are asserted | Holds `port.dtr = True` across `reader.activate()` |
| **`Flash status 0xff!`** | Flash is in Deep Power-Down (`0xB9`), and RP2040 PIO bridge MSPI reads require `0x0d = 0x0a` plus a dummy byte | Issues `0xAB` wake, uses `0x00b3 = 0x80`, `[cmd, ..., 0x00]` to `0x0c`, and `0x0d = 0x0a` before `block_read()` |
| **16-Bit Write Protection** | `JEDEC eb6014` ships with `CMP` / `BP` bits set across `SR1` and `SR2` (`mask 0x407C`) | Reads `0x05` / `0x35`, clears `0x407C` via 16-bit `0x01 lo hi` |
| **Image Size Limit & Upper MAC** | Zigbee 3.0 images (`ZBee420RN.bin`) are `~200 KB` (`0x32000`, 50 sectors), and `1 MB` `D5LW` stores MAC at `0xFF000` | Raises `MAX_FW_BYTES` to `0x40000` (`256 KB`), writes sectors `1..N-1` before sector `0`, verifies SHA-256, and clears `0xFF000` with `--erase-mac` |

### Troubleshooting `flash_zbee.py`
If `0x0602` reads `0x00` instead of `0x05`, verify `GP2` is connected to `RST`, `GP0` (`1 kOhm`) + `GP1` are connected to `SWS`, and the tag battery is removed. If `PermissionError` occurs on `/dev/bus/usb`, run with `sudo` or add a udev rule for `ATTRS{idVendor}=="cafe", ATTRS{idProduct}=="4012"`.

---

## Part III: Wireless Zigbee OTA Updates

Once running ZBee420, subsequent firmware updates require no wired connection:
1. Download the `.zigbee` OTA file for your target (`Zbee420-XL3N-*.zigbee` for `0x8420` or `ZBee420RN-*.zigbee` for `0x8421`) from [Releases](https://github.com/steanlab/ZBee420/releases).
2. Configure your local Zigbee2MQTT OTA index (or ZHA OTA directory) with the `.zigbee` file.
3. Trigger an OTA check in Zigbee2MQTT (and optionally wake the sleepy tag via reed switch on `XL3N` or NFC tap).

---

## Returning to Stock / Brick Recovery

Because the `TLSR8359` BootROM scans `0x00000`, `0x20000`, and `0x40000` sequentially for `KNLT`, erasing only `0x00000` leaves any backup image at `0x40000` bootable. To restore stock firmware cleanly on `D5LW`, pass your original `backup_420rn_1024k.bin` to `tools/flash_zbee.py` (`--erase-nv` optional, avoid `--erase-mac` if keeping stock MAC). For locked-out `PA7` / `SWS` recovery on `E31PA` or wiping all three `KNLT` slots, see [RECOVERY.md](RECOVERY.md).