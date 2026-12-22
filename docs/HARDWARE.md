# ZBee420 Hardware Reference

## 1. Supported Hardware Variants

ZBee420 supports two distinct 4.2-inch Hanshow BWR Electronic Shelf Label (ESL) boards:

| Tag Model | Board Define | OTA `IMAGE_TYPE` | Internal Flash | Display Controller | `EPD_BUSY` Polarity | Special Hardware & PCB Revision |
|---|---|---|---|---|---|---|
| Hanshow Stellar-XL-3N@ E31PA | `BOARD_STELLAR_XL_420` (`66`) | `0x8420` | 512 KB (`MAC @ 0x76000`, `Cal @ 0x77000`) | UC8176 / IL0398 (OTP) | Active low (`0` = busy) | Green `HSEL5104_2M_69_01` PCB (marking on battery side), discrete `TLSR8359 F512ET32`, 10-pin `NT082C` NFC (`ST25DV` on some units), `PC5` reed switch, dedicated `PD2` `LED_RED`, populated EPD boost |
| Hanshow Stellar Pro 420R-N (D5LW) | `BOARD_STELLAR_PRO_420R` (`67`) | `0x8421` | 1024 KB (`JEDEC eb6014`, `MAC @ 0xFF000`, `Cal @ 0xFE000`) | SSD1683 (OTP) | Active high (`1` = busy) | Black `HSEL5_04_20M_33` PCB (marking on MCU side), single encapsulated `HS9118` IC only (no external NOR or discrete NFC on this PCB), `PB4` shared between `EPD_CS` and `LED_RED`, unpopulated boost footprints |

Both boards share the Telink TLSR8359 / HS9118 SoC family (TC32 core), 64 KB SRAM (lower 32 KB retained in deep sleep), dual `CR2450-2P3.0V` battery bays (4 cells total), 400x300 ~120 DPI three-color BWR panel geometry, and `PB0` (`B0P`) battery ADC input. Neither board requires opening the plastic enclosure for programming, as removing the battery trays and cover exposes the debug pads directly.

## 2. Flash Memory Layout

On **Stellar-XL-3N@ (`E31PA`, 512 KB flash)**, stock factory calibration is stored at `0x77000` (and legacy factory data at `0x5E000..0x7FFFF`). Always preserve `0x5E000..0x7FFFF` when flashing via `TLSR825xComFlasher.py` (`never` run full chip erase `ea`).

On **Stellar Pro 420R-N (`D5LW`, 1024 KB internal flash inside `HS9118`, `JEDEC eb6014`)**, Telink SDK places IEEE MAC at `0xFF000` and calibration at `0xFE000` (with stock vendor config around `0x0C000..0x0C28F`, while external `PD6` SPI NOR is absent on the inspected `HSEL5_04_20M_33` PCB and handled safely only for alternate stock revisions). Stock tags often hold non-unicast vendor bytes (`5b0bffffffffffff`) at `0x76000` / `0xFF000`, so initial flashing requires clearing the MAC sector (`--erase-mac` in `tools/flash_zbee.py`) and NV sectors (`--erase-nv`) while leaving calibration (`0x77000` / `0xFE000`) untouched.

| Address Range | Purpose (`ZBee420`) |
|---|---|
| `0x00000..0x33FFF` | Application firmware (`~197 KB`, max `< 0x34000`) |
| `0x34000..0x3FFFF` | Zigbee NV / stack data (cleared on initial install) |
| `0x40000..0x75FFF` | OTA staging bank (`216 KB` max) |
| `0x76000` | IEEE 802.15.4 MAC (512 KB `E31PA`) |
| `0x77000` | Factory radio/ADC calibration (512 KB `E31PA`, **PRESERVE**) |
| `0x7A000..0x7FFFF` | ZCL / User NV storage (cleared on initial install) |
| `0xFE000` | Factory radio/ADC calibration (1024 KB `D5LW`, **PRESERVE**) |
| `0xFF000` | IEEE 802.15.4 MAC (1024 KB `D5LW`) |

## 3. Pinout Comparison

| Signal | `E31PA` (`XL-3N@`) | `D5LW` (`420R-N`) | Notes |
|---|---|---|---|
| `EPD_ENABLE` | `PB7` | `PB7` | Output LOW = EPD ON, Input + 10 KOhm pullup = OFF |
| `EPD_RESET` | `PD4` | `PD4` | Active-low hardware reset |
| `EPD_CS` | `PB4` | `PB4` | Active-low SPI CS (shared with `LED_RED` on `D5LW`) |
| `EPD_CLK` | `PB5` | `PB5` | Software bit-banged SPI clock |
| `EPD_MOSI` | `PB6` | `PB6` | Software bit-banged SPI MOSI / bidirectional temp read |
| `EPD_DC` | `PD7` | `PD7` | Data (`1`) / Command (`0`) |
| `EPD_BUSY` | `PA1` | `PA1` | Active low (`0` = busy) on `E31PA`, active high (`1` = busy) on `D5LW` |
| `LED_RED` | `PD2` | `PB4` | Active low (forced HIGH in `epd_power_off_pins()` on `D5LW`) |
| `LED_GREEN` | `PD3` | `PD3` | Active low |
| `LED_BLUE` / `SWS` | `PA7` | `PA7` | Active low LED, kept `AS_SWIRE` when idle with 1 MOhm pullup |
| `REED_SWITCH` | `PC5` | Not populated | 10 KOhm pullup, GPIO deep-sleep wakeup on `E31PA` |
| `VBAT_ADC` | `PB0` | `PB0` | Battery ADC input (`B0P`). `PA6` divider on `D5LW` kept Hi-Z |
| `NFC_SDA` / `SCL` | `PC0` / `PC1` | `PC0` / `PC1` | Bit-banged I2C (~83 kHz, timeout-safe) with 10 KOhm pullups |
| `NFC_IRQ` | `PC4` | `PC4` | `GPO` interrupt from NFC IC (`NT082C` / `ST25DV`, polarity auto-probed at boot, optional on `HSEL5_04_20M_33`) |
| `NFC_CS` (`LPD`) | `PC6` | `PC6` | Driven low during I2C, 100 KOhm pulldown in deep sleep |
| `EXT_FLASH_CS` | Not populated | `PD6` (optional) | Kept high with 10 KOhm pullup so alternate `D5LW` revisions with external NOR stay deselected |

## 4. Display Controllers

### UC8176 / IL0398 (`E31PA`)
Reads internal temperature via command `0x40` (clocks `PB5` and samples `PB6` after rising edge). Uses `CMD 0x00 = {0x0F, 0x0D}` (`UD = 1`, top-down scan, unlike stock `{0x07, 0x0D}` which scanned bottom-up), streams raw B/W bitmap bytes to `0x10` (`1` = white, `0` = black) and inverted Red bitmap bytes to `0x13` (`1` = red, `0` = transparent), then issues `0x12` (`DRF`) and waits for `PA1 == 1`.

### SSD1683 (`D5LW`)
Reads Chip ID (`0x01`) from register `0x2F` and internal temperature via `0x18 = 0x80`, `0x22 = 0xB1`, `0x20`, reading `0x1B` (sampling `PB6` before rising `PB5`). Uses OTP LUT (`0x22 = 0xC7`). Because the panel glass (`PL0420R3S683004-V01`) ignores hardware Y-direction bits in `0x11` and `0x45` (`row 0` always maps to physical bottom), `epd_ssd1683.c` retains stock `0x11 = 0x01`, `0x45 = {0x2B, 0x01, 0x00, 0x00}` and flips rows in software (`BH - 1 - row`) inside `epd_stream_rotated()` across all 4 orientations. Writes raw B/W bytes to `0x24` and inverted Red bytes to `0x26`.

## 5. NFC Subsystem (`NT082C` / `ST25DV`)

On the green `HSEL5104_2M_69_01` (`E31PA`) PCB, a 10-pin `NT082C` NFC chip is populated (`ST25DV` in some batches), whereas the black `HSEL5_04_20M_33` (`420R-N`) PCB carries only the single `HS9118` IC without a discrete NFC chip. Firmware probes NFC safely over timeout-protected bit-banged I2C (~83 kHz) on `PC0`/`PC1`, allowing `HSEL5_04_20M_33` to boot cleanly without hanging. On populated `ST25DV` units, ZBee420 reads `IC_REF` (`0x0017` on `0xAE`) to distinguish **ST25DVxxK** (`GPO = 0x8A`: `GPO_EN | FIELD_CHANGE_EN | RF_ACTIVITY_EN`, `IT_TIME = 0x00`) from **ST25DVxxKC** (`GPO1 = 0x15`, `GPO2 = 0x00`), presents the 17-byte default password payload to `0x0900` on `0xAE`, writes the configuration, probes `PC4` idle polarity via `GPO_CTRL_Dyn` (`0x2000`), and clears latched status via `IT_STS_Dyn` (`0x2005` on `0xA6`), triggering a double blue flash and an outgoing Zigbee `On/Off` `Toggle` event on phone tap.

## 6. Low-Level Implementation Notes

| Component | Behavior / Quirk | Solution |
|---|---|---|
| External SPI NOR Flash (`D5LW`, optional by PCB rev) | Not populated on `HSEL5_04_20M_33`, routed on `PA2` (`MISO`), `PA3` (`MOSI`), `PA4` (`CLK`), and `PD6` (`CS`) in shared stock layouts | Send SPI command `0xB9` (Deep Power-Down) or drive `PD6` high (`1`) with a `10 KOhm` pullup at boot and during sleep so alternate revisions do not draw standby current |
| `PB4` (`EPD_CS` / `LED_RED` on `D5LW`) | Shared between SPI chip select and active-low red LED | Force `PB4` output HIGH (`1`) inside `epd_power_off_pins()` after cutting `PB7` |
| `PA7` (`SWS` / `LED_BLUE`) | Leaving `PA7` in GPIO mode locks out wired SWire flashing | Switch `PA7` to `AS_GPIO` only during active blue LED blinks, then restore `AS_SWIRE` |
| Upper SRAM (`0x848000..0x850000`) | `ZBee420` firmware exceeds `0x30000`, preventing flash-based custom image slots | Store `16 KB` compressed `custom_image` payload (`0x848000`), `2 KB` LZ4 window (`0x84C000`), `4 KB` 40-row band cache (`0x84C800`), and `100 B` delta buffer (`0x84D7A0`) in upper SRAM while blocking deep sleep during active upload and refresh |
| Watchdog (`APP_WD_INTERVAL_MS`) | Full `30,000 B` bit-banged refresh takes ~3.5 s (exceeding stock `600 ms` WDT) | Increase watchdog to `4000 ms` and feed `drv_wd_clear()` every 16 rows, every 64 busy-poll iterations, and inside `lz420` decompression loops |
| Battery ADC (`PB0`) | `D5LW` also includes a `PA6`-gated resistor divider sensed on `PB3` | Keep `PA6` configured as Hi-Z `INPUT` without pulls to avoid leakage, and sample `VBAT` on `PB0` (`B0P`) with `2550 mV` EPD brownout gating |