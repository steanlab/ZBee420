# Hardware Specification: 4.2-inch Hanshow Tags (Zbee420-XL3N / ZBee420RN)

This document describes the hardware architecture, memory layout, pin assignments, and display controller protocols for the two supported 4.2-inch 400x300 BWR Hanshow ESL variants.

## 1. Supported Hardware Variants

| Variant | Board Define | `IMAGE_TYPE` | Display Controller | `BUSY` Polarity | Special Hardware |
|---|---|---|---|---|---|
| Hanshow Stellar-XL-3N@ E31PA | `BOARD_STELLAR_XL_420` (`66`) | `0x8420` | UC8176 / IL0398 (OTP) | Active low (`0` = busy) | Built-in reed switch on `PC5`, dedicated `LED_RED` on `PD2` |
| Hanshow Stellar Pro 420R-N (D5LW) | `BOARD_STELLAR_PRO_420R` (`67`) | `0x8421` | SSD1683 (OTP) | Active high (`1` = busy) | External SPI NOR Flash on `PD6`, `PB4` shared between `EPD_CS` and `LED_RED` |

Both boards share the Telink TLSR8359 SoC (TLSR8258 family, TC32 core), 512 KB internal SPI flash, 64 KB SRAM (lower 32 KB retained in deep sleep), 400x300 120 DPI three-color BWR panel geometry, ST25DV NFC IC, and `PB0` (`B0P`) battery ADC input.

## 2. Flash Memory Layout

On Stellar-XL-3N@, factory calibration and MAC data reside in upper internal flash sectors (`0x5E000..0x7FFFF`), while on Stellar Pro 420R-N factory config resides around `0x0C000..0x0C28F` and an external SPI NOR flash is attached to `PD6`. To keep factory data intact and avoid boot failure, flash only the firmware region starting at `0x00000` (`wf 0`) and never perform a full chip erase (`Erase All` / `ea`).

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
| `LED_RED` | `PD2` | `PB4` (shared with `EPD_CS`) | Active low output driver |
| `LED_GREEN` | `PD3` | `PD3` | Active low output driver |
| `LED_BLUE` | `PA7` | `PA7` | Active low when blinking, `AS_SWIRE` with 1 MOhm pullup in idle/sleep |
| `REED_SW` | `PC5` | Not populated | Input with 10 KOhm pullup, active low with GPIO wakeup |
| `NFC_SDA` / `SCL` | `PC0` / `PC1` | `PC0` / `PC1` | Hardware I2C 400 kHz with 10 KOhm pullups |
| `NFC_IRQ` | `PC4` | `PC4` | Input with 10 KOhm pullup, open-drain `GPO` from ST25DV |
| `NFC_CS` (`LPD`) | `PC6` | `PC6` | Driven low during I2C, 100 KOhm pulldown in deep sleep |
| `EXT_FLASH_CS` | Not populated | `PD6` | Driven high with 10 KOhm pullup to keep external NOR flash deselected |
| `VBAT_ADC` | `PB0` (`B0P`) | `PB0` (`B0P`) | Battery ADC channel (`PA6` divider kept Hi-Z on `420R`) |

## 4. Display Controller Protocols

### Stellar-XL-3N@ (UC8176 / IL0398)

The UC8176 panel uses `0x04` (Power ON), `0x00` (`0x0F`, `0x0D`), `0x50` (`0x57`), `0x40` (1-byte temp read), `0x10` (15000-byte B/W plane where `1` is white and `0` is black), `0x13` (15000-byte Red plane where `1` is red and `0` is transparent), `0x12` (Display Refresh, 100 ms delay, poll `PA1 == 1`), `0x02` (Power OFF), and `0x07` (`0xA5`) Deep Sleep.

### Stellar Pro 420R-N (SSD1683)

The SSD1683 panel uses `0x12` (SW Reset), `0x01` (`0x2B`, `0x01`, `0x00`), `0x11` (`0x01`), `0x44` (`0x00`, `0x31`), `0x45` (`0x2B`, `0x01`, `0x00`, `0x00`), `0x3C` (`0x05`), `0x18` (`0x80`), `0x22` (`0xB1`) + `0x20` + `0x1B` (2-byte temp read), `0x4E` (`0x00`) + `0x4F` (`0x2B`, `0x01`) + `0x24` (15000-byte B/W plane), `0x4E` (`0x00`) + `0x4F` (`0x2B`, `0x01`) + `0x26` (15000-byte Red plane), `0x22` (`0xC7`) + `0x20` (Display Update, poll `PA1 == 0`), and `0x10` (`0x03`) Deep Sleep Mode 2.

## 5. NFC Subsystem (ST25DV)

On both boards, the ST25DV dynamic NFC tag is accessed over 400 kHz I2C using address `0xAE` for system registers and `0xA6` for user memory and dynamic status. At boot, ZBee420 presents the default 8-byte zero password to `0x0900` on `0xAE`, sets `IT_TIME` (`0x0001`) to `0x03`, and configures `GPO` (`0x0000`) to `0x92` (`GPO_EN | RF_FIELD_CHANGE | RF_ACTIVITY`). When `NFC_IRQ` (`PC4`) pulls low, the firmware reads `0x2005` on `0xA6` to clear the interrupt latch and trigger an outgoing Zigbee `On/Off` `Toggle` event.
