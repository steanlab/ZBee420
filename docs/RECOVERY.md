# Recovering and Unbricking Hanshow Stellar-XL-3N@ E31PA (RP2040 / Raspberry Pi Pico)

This guide and MicroPython recovery script unlock, unbrick, or restore flashing access on the **Hanshow Stellar-XL-3N@ E31PA** (Telink `TLSR8359`) when standard serial flashers fail to overwrite the firmware.

## Root Cause

Unidirectional browser-based UART-SWire flashers (such as `ATC_BLE_OEPL_Image_Upload.html`) transmit `TX -> SWS` without `RX` readback verification, so they can report success even when the target misses or rejects commands. Returning to another firmware or recovering a sleeping tag often fails for three reasons.

| Issue | Technical Cause |
|---|---|
| Immediate Deep Sleep and SWS Power-Down | `ZigbeeTLc` enters deep sleep with SRAM retention rapidly after boot, powering down both the CPU and the hardware SWire (`SWS` / `PA7`) controller. Without a clean, hardware-synchronized `NRST` pulse (and with batteries removed to prevent parasitic powering), the `0x0602 = 0x05` CPU Stop burst misses the awake window |
| SPI Flash Write Protection (`SR2` / `CMP`) | Internal SPI flash chips on `TLSR8359` modules can have upper block-protect or Status Register 2 (`CMP`) bits set. Standard 1-byte `WRSR` (`0x01 0x00`) unlock commands do not clear `SR2`, causing writes (`0x02`) and erases (`0x20` / `0x60`) to be silently ignored |
| Multi-Address Boot Fallback (`0x00000` -> `0x20000` -> `0x40000`) | The `TLSR8359` Boot ROM scans sequentially for the `KNLT` magic header (`+0x08`) at `0x00000`, `0x20000`, and `0x40000`. Because `ZigbeeTLc` stores an OTA backup image at `0x40000`, erasing only `0x00000` causes the bootloader to fall back to `0x20000` or `0x40000` |

Avoid full chip erase (`0x60` / `Erase All`) on Hanshow Stellar tags because factory calibration data and MAC addresses are stored in upper flash sectors (`0x5E000..0x7FFFF` on `E31PA`, `0xFE000` / `0xFF000` on `D5LW`).

## Recovery Procedure (MicroPython on Raspberry Pi Pico)

This script uses an RP2040 running standard MicroPython (no extra resistors required for recovery) to deterministically reset the MCU, halt the CPU before deep sleep or clock switching, clear `SR1` and `SR2` flash locks, and erase only the first 4 KB sectors at `0x000000`, `0x020000`, and `0x040000`. That invalidates all three boot slots while preserving upper flash factory data.

### Wiring

Remove the batteries first, then wire directly to the Raspberry Pi Pico.

| RP Pico Pin | Signal | Tag Pad |
|---|---|---|
| `GP0` (Pin 1) | `UART0 TX` | `SWS` |
| `GP3` (Pin 5) | Reset | `NRST` |
| `3V3(OUT)` (Pin 36) | Power (3.3V) | `VCC` |
| `GND` (Pin 38) | Ground | `GND` |

Disconnect `SWS` (`PA7`) after flashing (or insert a 470 to 1000 Ohm resistor on `TX -> SWS` during testing), because `PA7` also drives the active-low blue LED during NFC taps or magnet triggers, and leaving an idle-high UART `TX` connected directly can short `TX` to `GND` when the blue LED turns on.

### Script (`unlock_wipe.py`)

Run via Thonny or `mpremote` on a Pico flashed with MicroPython:

```python
from machine import Pin, UART
import time

def sws_encode(blk):
    out = bytearray()
    first = True
    for b in blk:
        out.append(0x80 if first else 0xfe)
        first = False
        for bit in range(7, -1, -1):
            out.append(0x80 if (b >> bit) & 1 else 0xfe)
        out.append(0xfe)
    return out

def sws_wr(uart, addr, data):
    hdr = bytes([0x5a, (addr >> 16) & 0xff, (addr >> 8) & 0xff, addr & 0xff, 0x00]) + bytes(data)
    uart.write(sws_encode(hdr))
    uart.write(sws_encode(b'\xff'))

def sws_fifo_wr(uart, addr, data):
    sws_wr(uart, 0x00b3, b'\x80')  # Enable FIFO write mode
    sws_wr(uart, addr, data)
    sws_wr(uart, 0x00b3, b'\x00')  # Disable FIFO write mode

def spi_cmd(uart, data):
    sws_wr(uart, 0x0d, b'\x00')    # MSPI CS low
    sws_fifo_wr(uart, 0x0c, data)  # MSPI data
    sws_wr(uart, 0x0d, b'\x01')    # MSPI CS high

def unlock_and_wipe(baud):
    rst = Pin(3, Pin.OUT, value=0)
    uart = UART(0, baudrate=baud, tx=Pin(0), rx=Pin(1))
    time.sleep_ms(100)
    rst.init(Pin.IN)               # Release NRST (Hi-Z)

    # Spam CPU Stop (0x0602 = 0x05) for 500 ms immediately out of reset
    stop_pkt = sws_encode(b'\x5a\x00\x06\x02\x00\x05') + sws_encode(b'\xff')
    t0 = time.ticks_ms()
    while time.ticks_diff(time.ticks_ms(), t0) < 500:
        uart.write(stop_pkt)
    time.sleep_ms(5)

    # Set SWire clock divider (0x00b2) for 24 MHz boot RC oscillator
    div = round(24000000 * 2 / baud)
    sws_wr(uart, 0x00b2, bytes([div]))

    # Wake up SPI flash from deep power-down (0xAB)
    spi_cmd(uart, b'\xab')
    time.sleep_ms(5)

    # Clear protection bits across SR1 (0x01), SR2 (0x31), and 16-bit WRSR (0x01)
    for cmd in (b'\x01\x00', b'\x31\x00', b'\x01\x00\x00'):
        spi_cmd(uart, b'\x06')     # WREN
        spi_cmd(uart, cmd)
        time.sleep_ms(30)

    # 4 KB Sector Erase (0x20) at all three boot slots (0x000000, 0x020000, 0x040000)
    for addr in (0x000000, 0x020000, 0x040000):
        spi_cmd(uart, b'\x06')     # WREN
        spi_cmd(uart, bytes([0x20, (addr >> 16) & 0xff, (addr >> 8) & 0xff, addr & 0xff]))
        time.sleep_ms(400)

unlock_and_wipe(921600)
unlock_and_wipe(460800)
print("Unlock and wipe done!")
```

## Next Steps

Power-cycle `VCC` on the tag after running the script. With all three boot slots erased, the MCU stays awake in the ROM bootloader with `SWS` active and flash unlocked. For `Stellar-XL-3N@` (`E31PA`), flash `Zbee420-XL3N-<version>.bin` via `TLSR825xComFlasher.py` (`wf 0`, clearing `0x76000` with `es 0x76000 0x1000` on first install, never `ea`). For `Stellar Pro 420R-N` (`D5LW`), flash `ZBee420RN-<version>.bin` via [`tools/flash_zbee.py`](../tools/flash_zbee.py) with `--erase-mac --erase-nv` on first install.
