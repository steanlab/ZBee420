# Recovery Guide: Locked-Out Tag (`PA7` / `SWS`)

## Overview
If flashing a wrong image leaves `PA7` (`SWS`) configured as GPIO instead of `AS_SWIRE` (because `PA7` also drives the active-low blue LED), standard USB-UART flashers cannot halt the CPU (`0x0602 = 0x05`) before the firmware switches `PA7` away from `SWS` after reset.

A Raspberry Pi Pico running MicroPython can recover the tag by pulsing `NRST` low, immediately spamming the `CPU Stop` command (`0x0602 = 0x05`) right out of reset, waking the SPI flash (`0xAB`), clearing all write-protection bits (`SR1`/`SR2`), and erasing the 4 KB `KNLT` boot headers at all three BootROM scan slots (`0x000000`, `0x020000`, `0x040000`) so the SoC falls into an idle halted state with factory calibration preserved (`0x77000` on `E31PA`, `0xFE000` on `D5LW`).

## Wiring (Raspberry Pi Pico)

| Pico Pin | Tag Pin | Notes |
|---|---|---|
| `GP0` (UART0 TX) | `SWS` (`PA7`) | Connect through a **`1 kOhm` resistor** |
| `GP1` (UART0 RX) | `SWS` (`PA7`) | Connect directly to `SWS` (tag side) |
| `GP3` | `RESET` | Controlled open-drain by script |
| `3V3` | `VCC` | Remove tag batteries first |
| `GND` | `GND` | Common ground |

## Script (`tools/unlock_wipe.py`)

Run [`tools/unlock_wipe.py`](../tools/unlock_wipe.py) via Thonny or `mpremote` (`mpremote run tools/unlock_wipe.py`) on a Pico flashed with MicroPython, or save the copy below:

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


if __name__ == "__main__":
    unlock_and_wipe(921600)
    unlock_and_wipe(460800)
    print("Unlock and wipe done!")
```

## Steps
1. Wire the tag to the Raspberry Pi Pico as shown above (tag batteries removed).
2. Run `tools/unlock_wipe.py` (`Unlock and wipe done!` prints on completion).
3. Power-cycle the tag (`3.3 V`), and `SWS` (`PA7`) is now permanently unlocked.

## Next Steps
For **`Stellar-XL-3N@` (`E31PA`)**, flash `Zbee420-XL3N-<version>.bin` via `TLSR825xComFlasher.py` (`wf 0`, clearing `0x76000`, `0x34000..0x3FFFF`, and `0x7A000..0x7FFFF` via `es 0x76000 0x1000`, `es 0x34000 0xc000`, and `es 0x7a000 0x6000` on first install, never `ea`).

For **`Stellar Pro 420R-N` (`D5LW`)** or **`Polaris Pro 420 QN` (`HSEL3_04_20M_32`)**, flash `ZBee420RN-<version>.bin` or `ZBee420QN-<version>.bin` via [`tools/flash_zbee.py`](../tools/flash_zbee.py) with `--erase-mac --erase-nv` (on `420 QN`, `tools/flash_zbee.py` automatically preserves `0x0FE000..0x0FFFFF`).