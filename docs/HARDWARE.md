# Hardware Specification: 4.2-inch Hanshow Tags (Zbee420-XL3N / ZBee420RN)

This document describes the hardware architecture, memory layout, pin assignments, and display controller protocols for the two supported 4.2-inch 400x300 BWR Hanshow ESL variants.

## 1. Supported Hardware Variants

| Variant | Board Define | `IMAGE_TYPE` | Internal Flash | Display Controller | `BUSY` Polarity | Special Hardware |
|---|---|---|---|---|---|---|
| Hanshow Stellar-XL-3N@ E31PA | `BOARD_STELLAR_XL_420` (`66`) | `0x8420` | 512 KB (`MAC @ 0x76000`, `Cal @ 0x77000`) | UC8176 / IL0398 (OTP) | Active low (`0` = busy) | Built-in reed switch on `PC5`, dedicated `LED_RED` on `PD2` |
| Hanshow Stellar Pro 420R-N (D5LW) | `BOARD_STELLAR_PRO_420R` (`67`) | `0x8421` | 1024 KB (`JEDEC eb6014`, `MAC @ 0xFF000`, `Cal @ 0xFE000`) | SSD1683 (OTP) | Active high (`1` = busy) | External SPI NOR Flash on `PD6`, `PB4` shared between `EPD_CS` and `LED_RED` |

Both boards share the Telink TLSR8359 SoC (TLSR8258 family, TC32 core), 64 KB SRAM (lower 32 KB retained in deep sleep), 400x300 120 DPI three-color BWR panel geometry, ST25DV NFC IC, and `PB0` (`B0P`) battery ADC input.

## 2. Flash Memory Layout

On Stellar-XL-3N@ (512 KB internal flash), factory calibration and vendor data reside in upper sectors (`0x5E000..0x7FFFF`), with ZigbeeTLc reading IEEE MAC at `0x76000`, radio calibration at `0x77000`, and NV at `0x34000` / `0x7A000`.

On Stellar Pro 420R-N (1024 KB internal flash, `JEDEC eb6014`), Telink SDK places IEEE MAC at `0xFF000` and calibration at `0xFE000` (with stock vendor config around `0x0C000..0x0C28F` and an external SPI NOR flash attached to `PD6`). Stock tags often hold non-unicast vendor bytes (`5b0bffffffffffff`) at `0x76000` / `0xFF000` and leftover stock code in `0x34000..0x3FFFF`, so initial flashing clears only the MAC and NV sectors (`es 0x76000 0x1000` / `--erase-mac --erase-nv`) while never running a full chip erase (`ea`).

## 3. Pinout Comparison

| Function | Stellar-XL-3N@ (`66`) | Stellar Pro 420R-N (`67`) | Sleep and Electrical Behavior |
|---|---|---|---|
| `EPD_RESET` | `PD4` | `PD4` | Active low reset pulse |
| `EPD_DC` | `PD7` | `PD7` | Low for commands, high for data and reads |
| `EPD_CS` | `PB4` | `PB4` | Active low chip select (kept high in idle on `420R`) |
| `EPD_CLK` | `PB5` | `PB5` | Software SPI clock, Mode 0 |
| `EPD_MOSI` | `PB6` | `PB6` | Bidirectional data line (input during temp read) |
| `EPD_BUSY` | `PA1` (active low) | `PA1` (active high) | Input during refresh, pulldown when panel power is off |
| `EPD_ENABLE` | `PB7` | `PB7` | Output low enables panel power, input with 10 KOhm pullup cuts power |
| `LED_RED` | `PD2` | `PB4` (shared with `EPD_CS`) | Active low output driver (`10 KOhm` sleep pullup on XL-3N@, gated when EPD busy on `420R`) |
| `LED_GREEN` | `PD3` | `PD3` | Active low output driver (`10 KOhm` sleep pullup on XL-3N@) |
| `LED_BLUE` | `PA7` | `PA7` | Active low when blinking, `AS_SWIRE` with 1 MOhm pullup in idle/sleep |
| `REED_SW` | `PC5` | Not populated | Input with 10 KOhm pullup, active low edge trigger with GPIO wakeup |
| `NFC_SDA` / `SCL` | `PC0` / `PC1` | `PC0` / `PC1` | Bit-banged I2C (~83 kHz, timeout-safe) with 10 KOhm pullups |
| `NFC_IRQ` | `PC4` | `PC4` | `GPO` interrupt from ST25DV (polarity auto-probed at boot) |
| `NFC_CS` (`LPD`) | `PC6` | `PC6` | Driven low during I2C, 100 KOhm pulldown in deep sleep |
| `EXT_FLASH_CS` | Not populated | `PD6` | Driven high with 10 KOhm pullup to keep external NOR flash deselected |
| `VBAT_ADC` | `PB0` (`B0P`) | `PB0` (`B0P`) | Battery ADC channel driven high for measurement (`PA6` divider kept Hi-Z on `420R`) |

## 4. Display Controller Protocols

### Stellar-XL-3N@ (UC8176 / IL0398)

The UC8176 panel uses `0x04` (Power ON), `0x00` (`0x0F`, `0x0D`), `0x50` (`0x57`), `0x40` (1-byte temp read), `0x10` (15000-byte B/W plane where `1` is white and `0` is black), `0x13` (15000-byte Red plane where `1` is red and `0` is transparent), `0x12` (Display Refresh, 100 ms delay, poll `PA1 == 1`), `0x02` (Power OFF), and `0x07` (`0xA5`) Deep Sleep.

### Stellar Pro 420R-N (SSD1683)

The SSD1683 panel uses `0x12` (SW Reset), `0x01` (`0x2B`, `0x01`, `0x00`), `0x11` (`0x01`), `0x44` (`0x00`, `0x31`), `0x45` (`0x2B`, `0x01`, `0x00`, `0x00`), `0x3C` (`0x05`), `0x18` (`0x80`), `0x22` (`0xB1`) + `0x20` + `0x1B` (2-byte temp read), `0x4E` (`0x00`) + `0x4F` (`0x2B`, `0x01`) + `0x24` (15000-byte B/W plane), `0x4E` (`0x00`) + `0x4F` (`0x2B`, `0x01`) + `0x26` (15000-byte Red plane), `0x22` (`0xC7`) + `0x20` (Display Update, poll `PA1 == 0`), and `0x10` (`0x03`) Deep Sleep Mode 2.

## 5. NFC Subsystem (ST25DV)

On both boards, the ST25DV dynamic NFC tag is accessed over timeout-safe bit-banged I2C (~83 kHz) on `PC0`/`PC1` using address `0xAE` for system registers and `0xA6` for user memory and dynamic status, while `NFC_CS` (`LPD` on `PC6`) stays low (`100 KOhm` pulldown in sleep).

At boot, ZBee420 reads `IC_REF` (`0x0017` on `0xAE`) to distinguish **ST25DVxxK** (`GPO = 0x8A`: `GPO_EN | FIELD_CHANGE_EN | RF_ACTIVITY_EN`, `IT_TIME = 0x00`) from **ST25DVxxKC** (`GPO1 = 0x15`, `GPO2 = 0x00`), presents the 17-byte default password payload to `0x0900` on `0xAE`, writes the configuration, probes `PC4` idle polarity via `GPO_CTRL_Dyn` (`0x2000`), and blinks boot diagnostics on the RGB LED. During polling and wakeup, the firmware checks both `IT_STS_Dyn` (`0x2005`) and `EH_CTRL_Dyn` (`0x2002`, `FIELD_ON`) on `0xA6`, triggering a double blue flash and an outgoing Zigbee `On/Off` `Toggle` event.

## 6. Low-Level Implementation Notes for Custom Firmware

Developers writing standalone firmware from scratch should account for four hardware behaviors verified on the `E31PA` and `D5LW` PCBs.

| Topic | Hardware Detail | Required Firmware Handling |
|---|---|---|
| External SPI NOR Flash (`D5LW`) | Connected on `PA2` (`MISO`), `PA3` (`MOSI`), `PA4` (`CLK`), and `PD6` (`CS`) | Send SPI command `0xB9` (Deep Power-Down) or drive `PD6` high (`1`) with a `10 KOhm` pullup at boot and during sleep to prevent standby current draw |
| Battery Divider and Aux Pins (`D5LW`) | `PA6` gates a resistor divider sensed on `PB3`, while `PA5` and `PB2` are wired as auxiliary EPD board pins | Keep `PA6` configured as a high-impedance `INPUT` outside measurements so the divider does not drain the battery. Leave `PA5` (100 KOhm pulldown) and `PB2` (10 KOhm pullup in idle) undisturbed |
| `SSD1683` Reset, Orientation, and Temp Read (`D5LW`) | Glass `PL0420R3S683004-V01` ignores `Y` direction bits in `0x11` and `0x45` | Pulse `PD4` high 20 ms, low 200 ms, then high 200 ms before waiting for `PA1 == 0`. Stream rows in software reverse order (`299` down to `0`) for upright 0-degree landscape output while keeping `X` forward (`0x44 = 0x00, 0x31`). On `0x1B` temperature reads, switch `PB6` to input and sample before the rising edge of `PB5` |
| Shared `PB4` and `PA7` LED Pins | All RGB LED channels are active low (common anode). `PB4` is shared with `EPD_CS` on `D5LW`, and `PA7` is shared with `SWS` on both boards | After powering off the panel on `D5LW`, drive `PB4` high (`1`) so `LED_RED` turns off cleanly and gate `LED_RED` when `EPD` is busy. Always return `PA7` to `AS_SWIRE` with a `1 MOhm` pullup when `LED_BLUE` is off so wired SWire debugging remains available |
