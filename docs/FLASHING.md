# Flashing Internals and Developer Porting Guide (`E31PA` vs `D5LW`)

While **Hanshow Stellar-XL-3N@ E31PA** (`Zbee420-XL3N`) can be flashed directly using upstream `TLSR825xComFlasher.py` (`wf 0`), **Hanshow Stellar Pro 420R-N D5LW** (`ZBee420RN`) fails with `Timeout! Flash status 0xff!` when written through the RP2040-Zero SWire PIO bridge (`hanshow-rp2040-programmer`). This document explains the exact protocol causes and documents `tools/flash_zbee.py` so developers can port the routine to other Telink `TLSR825x` and `TLSR8359` tags.

## 1. Why `TLSR825xComFlasher.py` Fails on `D5LW`

| Stage | Upstream `TLSR825xComFlasher.py` Behavior | Why `D5LW` on RP2040-Zero Fails | How `tools/flash_zbee.py` Solves It |
|---|---|---|---|
| Hardware Reset (`RST`) | Asserts only `RTS` during `activate()` | On the RP2040-Zero bridge (`hanshow-rp2040-programmer` v1.6), `GP2` pulls `RST` low only while **both `DTR` and `RTS`** are asserted | Sets `port.dtr = True` right before calling `reader.activate(port, tact)` so `RTS` pulses from `activate()` trigger `GP2` automatically |
| SPI Flash Wakeup | Calls `FlashWriteEnable` and `WRSR` without waking flash | If CPU Stop (`0x0602 = 0x05`) halts the MCU out of reset before the bootloader issues `0xAB`, internal SPI flash stays in Deep Power-Down and returns `0xFF` on `0x05` | Issues `0xAB` (Release from Deep Power-Down) followed by a 5 ms delay before reading status |
| SPI Status Polling (`0x05` / `0x35`) | Writes `0x0d = 0x00` and reads via standard single-byte SWire read without `0x0d = 0x0a` | The RP2040 PIO bridge requires MSPI auto-read clock setup (`0x0d = 0x0a`) plus a dummy byte appended to `0x0c` before `block_read()` captures the SPI reply. Without it, `0x05` always returns `0xFF` (`WIP = 1` forever) | Wraps every SPI transaction in `0x00b3 = 0x80` (FIFO mode), `0x0d = 0x00`, writes command plus dummy `0x00` to `0x0c`, switches `0x0d = 0x0a`, and reads via `bench.block_read()` |
| Flash Protection (`SR1` + `SR2`) | Clears only 1-byte `SR1` (`0x01 0x00`) | Chips such as `0xEB6014` (`D5LW`) or `0xEB6013` / `0x026255` use a 16-bit status register (`SR1` via `0x05`, `SR2` via `0x35`). A 1-byte write can fail to clear `CMP` (`0x4000`) or `BP` bits (`0x007C`) | Reads both `SR1` and `SR2`, masks out `0x407C`, writes both bytes via `0x01 lo hi`, and verifies `(status & 0x407C) == 0` |
| Image Size Limit | Upstream `flash_application.py` caps writes at `0x20000` (128 KB) and requires a Nebular `flash-plan.json` | Zigbee 3.0 images (`ZBee420RN.bin`) are ~193 KB (`0x2F2B4`) and have no Nebular plan | Raises `MAX_FW_BYTES` to `0x40000` (256 KB), preserving `0x40000..0x7FFFF` |

## 2. Low-Level SWire to MSPI Transaction Sequence

Developers porting this flow to C, MicroPython, or another host tool need to reproduce five exact Telink register operations over SWire (24-bit address width selected via `bench.select_825x_width(dev)`).

| Step | SWire Register | Value / Sequence | Purpose |
|---|---|---|---|
| 1 | `0x0602` | Write `0x05`, read back `0x05` | Halts the TC32 CPU immediately after `RST` release |
| 2 | `0x00b2` | Calibrate SWire clock divider (`24 MHz`) | Synchronizes SWire timing to the internal RC oscillator |
| 3 | `0x00b3` | Write `0x80` before MSPI burst, `0x00` after | Enables Telink FIFO register mode so multi-byte writes to `0x0c` stream into MSPI without incrementing the address |
| 4 | `0x000d` | Write `0x00` (CS low), `0x0a` (auto-read clock), `0x01` (CS high) | Controls MSPI chip select and enables PIO response capture on `0x0c` |
| 5 | `0x000c` | `[opcode, ...args]` (plus `[0x00]` if `count > 0`) | Transfers SPI bytes to internal flash. Reading `count` bytes via `block_read` from `0x0c` returns the exact SPI flash response |

## 3. Safe Programming Order and Verification

To keep the tag recoverable if power drops mid-flash, `tools/flash_zbee.py` programs sectors `1..N-1` first and programs sector `0` (`0x00000`) last, because the `TLSR8359` Boot ROM scans for the `KNLT` signature (`+0x08`) starting at `0x00000`. Before erasing any 4 KB sector (`0x20`), it reads the live sector (`0x03`) and skips erase/program when all 4096 bytes already match, reducing flash wear during repeated testing. Every modified sector is immediately read back and compared byte-for-byte, followed by a full image readback SHA-256 verification before exiting.

## 4. Usage

Run from inside `hanshow-rp2040-programmer` (or pass `--programmer-dir`):

```bash
cd ~/hanshow-rp2040-programmer
sudo .venv/bin/python ~/ZBee420/tools/flash_zbee.py -p /dev/ttyACM4 ~/Downloads/ZBee420RN-v0.1.1.bin
```

Pass `--run` to trigger a soft CPU reset (`0x006f = 0x22`) automatically after verification, or omit `--run`, disconnect the `SWS` (`PA7`) wire so it cannot short the active-low blue LED, and power-cycle the tag.

## 5. Adapting to Other Telink Tags

To port `tools/flash_zbee.py` to another `TLSR825x` or `TLSR8359` tag family, verify three items against the target hardware: check `MAX_FW_BYTES` so upper factory calibration sectors are never touched (for 512 KB chips keep `<= 0x40000` if `0x40000+` holds OTA or calibration data), verify the JEDEC ID (`0x9F`) and protection mask (`0x407C` covers standard `CMP` + `BP0..BP4` on `EB60xx` / `8560xx` / `C860xx` parts, while `16-bit` vs `8-bit` `WRSR` varies on older Macronix/Winbond parts), and keep `0x00b3` / `0x000d = 0x0a` intact when communicating over the RP2040 PIO bridge.
