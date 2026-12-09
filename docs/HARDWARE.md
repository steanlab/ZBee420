# Hardware Specification: Hanshow Stellar-XL-3N@ E31PA (ZBee420)

This document describes the verified hardware architecture, memory layout, pin assignments, and display controller protocol of the Hanshow Stellar-XL-3N@ E31PA electronic shelf label for the ZBee420 Zigbee 3.0 firmware.

## 1. Platform Overview

The board is built on a Telink TLSR8359 SoC (TLSR8258 family, TC32 architecture) with 512 KB of internal SPI flash and 64 KB of SRAM. Deep-sleep retention preserves only the lower 32 KB of SRAM, so ZBee420 renders display lines row by row directly over SPI without allocating a 30000-byte framebuffer in retention RAM.

| Component | Specification |
|---|---|
| SoC | Telink TLSR8359 (TC32, 16 MHz timer, hardware watchdog) |
| Flash Memory | 512 KB internal SPI flash (`0x00000..0x7FFFF`) |
| SRAM | 64 KB total, lower 32 KB retained in deep sleep |
| Display Panel | 4.2-inch e-paper, 400x300 pixels, 3-color BWR (black, white, red), 120 DPI (0.212 mm pitch) |
| Display Controller | UC8176 / IL0398 / UC8276 (OTP LUT, dual 15000-byte 1-bpp planes) |
| NFC IC | STMicroelectronics ST25DV (I2C addresses `0xA6` user memory and `0xAE` system area) |
| Magnetic Sensor | Built-in reed switch on `PC5` |
| Status LED | Common-anode RGB LED (active low) |
| Battery Sensing | SoC ADC channel `B0P` on `PB0` |

## 2. Flash Memory Layout

Factory MAC addresses, radio calibrations, and tag configuration reside in upper flash sectors (`0x5E000..0x7FFFF`). Full-chip erase operations must be avoided so those sectors remain intact across firmware changes.

| Flash Region | Purpose | Notes |
|---|---|---|
| `0x00000..0x3FFFF` | Primary firmware and Zigbee stack image | Target area for wired flashing (`wf 0`) |
| `0x40000..0x5DFFF` | OTA staging and Zigbee NV storage | Managed by the ZigbeeTLc stack and bootloader |
| `0x5E000..0x7FFFF` | Factory calibration, MAC, and persistent data | Must be preserved during wired flashing |

## 3. Pinout

All peripheral signals use standard Telink GPIO port mappings (`PA` through `PD`). In deep sleep, `PA7` (`LED_BLUE` / `SWS`) returns to `AS_SWIRE` mode with a 1 MOhm pullup so wired SWire debugging remains accessible, and `PC6` (`NFC_CS` / `LPD`) is held low via a 100 KOhm pulldown so ST25DV RF field detection stays active.

| Function | Pin | Electrical Sense and Sleep State |
|---|---|---|
| `EPD_RESET` | `PD4` | Active low reset pulse (200 ms low, 200 ms high) |
| `EPD_DC` | `PD7` | Low for command bytes, high for data bytes and temperature reads |
| `EPD_CS` | `PB4` | Active low chip select pulsed per byte |
| `EPD_CLK` | `PB5` | Bit-banged SPI clock, Mode 0 (idle low, sampled on rising edge) |
| `EPD_MOSI` | `PB6` | Bidirectional data line (switched to input for controller temperature read) |
| `EPD_BUSY` | `PA1` | Active low (`0` means busy, `1` means idle), pulldown when panel power is off |
| `EPD_ENABLE` | `PB7` | Output low enables panel power, input with 10 KOhm pullup cuts power |
| `LED_RED` | `PD2` | Active low output driver |
| `LED_GREEN` | `PD3` | Active low output driver |
| `LED_BLUE` | `PA7` | Active low output driver when blinking, `AS_SWIRE` with 1 MOhm pullup in idle/sleep |
| `REED_SW` | `PC5` | Input with 10 KOhm pullup, active low when magnet is near, GPIO wakeup enabled |
| `NFC_SDA` | `PC0` | Hardware I2C SDA (400 kHz, 10 KOhm pullup) |
| `NFC_SCL` | `PC1` | Hardware I2C SCL (400 kHz, 10 KOhm pullup) |
| `NFC_IRQ` | `PC4` | Input with 10 KOhm pullup, open-drain `GPO` interrupt from ST25DV, GPIO wakeup enabled |
| `NFC_CS` (`LPD`) | `PC6` | Driven low during I2C transactions, 100 KOhm pulldown in deep sleep |
| `VBAT_ADC` | `PB0` | Battery ADC input (`SHL_ADC_VBAT = B0P`) |

## 4. Display Controller Protocol (4.2-inch BWR)

The 400x300 panel uses a UC8176-compatible dual-plane command sequence with internal OTP waveforms and SPI Mode 0 MSB-first transfers.

| Step | Command and Parameters | Description |
|---|---|---|
| 1 | Hardware Reset (`PD4`) | Drive `PB7` low, wait 10 ms, pulse `PD4` low 200 ms then high 200 ms, wait `PA1 == 1` |
| 2 | `0x04` | Power ON charge pump, wait `PA1 == 1` |
| 3 | `0x00` (`0x0F`, `0x0D`) | Panel Setting (`UD=1`, `SHL=1`, BWR mode, OTP LUT, top-to-bottom scan) |
| 4 | `0x50` (`0x57`) | VCOM and Data Interval Setting |
| 5 | `0x40` | Temperature sensor calibration trigger, wait `PA1 == 1`, read 1-byte temperature |
| 6 | `0x10` + 15000 bytes | B/W plane (`400 * 300 / 8` bytes): bit `1` is white, bit `0` is black |
| 7 | `0x13` + 15000 bytes | Red plane (`400 * 300 / 8` bytes): bit `1` is red, bit `0` is transparent |
| 8 | `0x12` | Display Refresh, delay 100 ms, wait `PA1 == 1` (timeout guard 45 s) |
| 9 | `0x02`, then `0x07` (`0xA5`) | Power OFF, wait `PA1 == 1`, delay 100 ms, Deep Sleep, then float `PB7` |

## 5. NFC Subsystem (ST25DV)

The ST25DV dynamic NFC tag is accessed over 400 kHz I2C using device address `0xAE` for system configuration registers and `0xA6` for user memory and dynamic status registers. At boot, ZBee420 presents the default 8-byte zero I2C password to register `0x0900` on `0xAE`, sets `IT_TIME` (`0x0001`) to `0x03`, and configures `GPO` (`0x0000`) to `0x92` (`GPO_EN | RF_FIELD_CHANGE | RF_ACTIVITY`). Whenever `NFC_IRQ` (`PC4`) pulls low, the firmware reads dynamic status register `0x2005` on `0xA6` to clear the interrupt latch and queue a Zigbee `On/Off` `Toggle` event.
