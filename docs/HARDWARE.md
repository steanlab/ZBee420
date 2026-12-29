# ZBee420 Hardware Reference

## 1. Supported Hardware Variants

ZBee420 supports three distinct 4.2-inch Hanshow Electronic Shelf Label (ESL) boards (two 3-color BWR and one 4-color BWRY):

| Tag Model | Board Define | OTA `IMAGE_TYPE` | Internal Flash | Display Controller | `EPD_BUSY` Polarity | Special Hardware & PCB Revision |
|---|---|---|---|---|---|---|
| Hanshow Stellar-XL-3N@ E31PA | `BOARD_STELLAR_XL_420` (`66`) | `0x8420` | 512 KB (`MAC @ 0x76000`, `Cal @ 0x77000`) | UC8176 / IL0398 (OTP) | Active low (`0` = busy) | Green `HSEL5104_2M_69_01` PCB (marking on battery side), discrete `TLSR8359 F512ET32`, 10-pin `NT082C` NFC (`ST25DV` on some units), `PC5` reed switch, dedicated `PD2` `LED_RED`, populated EPD boost |
| Hanshow Stellar Pro 420R-N (D5LW) | `BOARD_STELLAR_PRO_420R` (`67`) | `0x8421` | 1024 KB (`JEDEC eb6014`, `MAC @ 0xFF000`, `Cal @ 0xFE000`) | SSD1683 (OTP) | Active high (`1` = busy) | Black `HSEL5_04_20M_33` PCB (marking on MCU side), single encapsulated `HS9118` IC only (no external NOR or discrete NFC on this PCB), `PB4` shared between `EPD_CS` and `LED_RED`, unpopulated boost footprints |
| Hanshow Polaris Pro 420 QN | `BOARD_POLARIS_420QN` (`68`) | `0x8422` | 1024 KB (`MAC @ 0x76000`, `Cal @ 0x77000`; `0xFE000..0xFFFFF` preserved) | JD79668-family (`400BJ668`, OTP) | Active low (`0` = busy) | `HSEL3_04_20M_32` PCB, `AN0420A300-400BJ668CA-L04` / `SPQ1EJ-V01` **4-color BWRY** (`2 bpp`) panel, `CF332267` `1050 mAh` battery, `ST25DV` NFC, `PC5` reed/button, external `PD6` SPI NOR (`0xB9` DPD), dedicated `PB4` `LED_RED` (`EPD_CS` on `PD2`) |

All three boards share the Telink TLSR8359 / HS9118 SoC family (TC32 core), 64 KB SRAM (lower 32 KB retained in deep sleep), 400x300 ~120 DPI panel geometry, and `PB0` (`B0P`) battery ADC input. `E31PA` and `D5LW` use dual `CR2450-2P3.0V` battery bays (4 cells total, 3-color BWR) with exposed programming pads inside the battery compartment (no enclosure teardown needed), whereas `Polaris Pro 420 QN` uses a `CF332267` `1050 mAh` lithium pack and a 4-color BWRY (`2 bpp`) panel.

## 2. Flash Memory Layout

On **Stellar-XL-3N@ (`E31PA`, 512 KB flash)**, stock factory calibration is stored at `0x77000` (and legacy factory data at `0x5E000..0x7FFFF`). Always preserve `0x5E000..0x7FFFF` when flashing via `TLSR825xComFlasher.py` (`never` run full chip erase `ea`).

On **Stellar Pro 420R-N (`D5LW`, 1024 KB internal flash inside `HS9118`, `JEDEC eb6014`)**, Telink SDK places IEEE MAC at `0xFF000` and calibration at `0xFE000` (with stock vendor config around `0x0C000..0x0C28F`, while external `PD6` SPI NOR is absent on the inspected `HSEL5_04_20M_33` PCB and handled safely only for alternate stock revisions). Stock tags often hold non-unicast vendor bytes (`5b0bffffffffffff`) at `0x76000` / `0xFF000`, so initial flashing requires clearing the MAC sector (`--erase-mac` in `tools/flash_zbee.py`) and NV sectors (`--erase-nv`) while leaving calibration (`0x77000` / `0xFE000`) untouched.

On **Polaris Pro 420 QN (`HSEL3_04_20M_32`, 1024 KB flash)**, stock firmware mirrors a 92-byte panel config at `0x0FE000` (`95 1d 0f 0c ...`, identical to `0x00C265`), stores the factory `400x300` 2-bpp OSD image (`30,007 B`) at `0x0CE800..0x0D5D36`, and keeps per-unit factory trim (`50 00 ff ff ...`) at `0x0FF000` rather than a Telink IEEE MAC. To prevent the Telink SDK from misreading `0x0FE000` as RF/ADC calibration or colliding on `50:00:ff:ff:ff:ff:ff:ff`, `ZBee420QN` forces `g_u32MacFlashAddr = 0x76000` and `g_u32CfgFlashAddr = 0x77000` in both `src/patch_z_sdk/drv_nv.c` and `flash_main()`, keeping all firmware, NV, OTA, and MAC storage strictly below `0x078000` and leaving `0x0FE000..0x0FFFFF` completely untouched.

| Address Range | Purpose (`ZBee420`) |
|---|---|
| `0x00000..0x33FFF` | Application firmware (`~197 KB`, max `< 0x34000`) |
| `0x34000..0x3FFFF` | Zigbee NV / stack data (cleared on initial install) |
| `0x40000..0x75FFF` | OTA staging bank (`216 KB` max) |
| `0x76000` | IEEE 802.15.4 MAC (512 KB `E31PA`, and `ZBee420QN` 1024 KB) |
| `0x77000` | Factory radio/ADC calibration (512 KB `E31PA`, **PRESERVE**; `ZBee420QN` `F_Cfg_Info`) |
| `0x7A000..0x7FFFF` | ZCL / User NV storage (cleared on initial install) |
| `0x0FE000` | Factory radio/ADC calibration on `D5LW` (**PRESERVE**); Stock 92-byte panel config (`95 1d 0f 0c ...`) on `420 QN` (**PRESERVE**) |
| `0x0FF000` | IEEE 802.15.4 MAC on `D5LW`; Factory trim (`50 00 ff ff ...`) on `420 QN` (**PRESERVE**) |

## 3. Pinout Comparison

| Signal | `E31PA` (`XL-3N@`) | `D5LW` (`420R-N`) | `HSEL3_04_20M_32` (`420 QN`) | Notes |
|---|---|---|---|---|
| `EPD_ENABLE` | `PB7` | `PB7` | `PB5` | Output LOW = EPD ON, Input + 10 KOhm pullup = OFF |
| `EPD_RESET` | `PD4` | `PD4` | `PD4` | Active-low hardware reset |
| `EPD_CS` | `PB4` | `PB4` | `PD2` | Active-low SPI CS (shared with `LED_RED` on `D5LW`, dedicated on `E31PA` and `420 QN`) |
| `EPD_CLK` | `PB5` | `PB5` | `PD7` | Software bit-banged SPI clock (HW SPI capable on `420 QN`) |
| `EPD_MOSI` | `PB6` | `PB6` | `PB6` | Bidirectional SPI data / temperature read |
| `EPD_DC` | `PD7` | `PD7` | `PB7` | Data (`1`) / Command (`0`) |
| `EPD_BUSY` | `PA1` | `PA1` | `PA1` | Active low (`0` = busy) on `E31PA` & `420 QN`, active high (`1` = busy) on `D5LW` |
| `EPD_AUX` | — | — | `PB2`, `PA5` | On `420 QN`, `PB2` driven LOW when active and Hi-Z/pulldown in sleep; `PA5` kept `IE=0` Hi-Z |
| `LED_RED` | `PD2` | `PB4` | `PB4` | Active low (forced HIGH in `epd_power_off_pins()` on `D5LW`) |
| `LED_GREEN` | `PD3` | `PD3` | `PD3` | Active low |
| `LED_BLUE` / `SWS` | `PA7` | `PA7` | `PA7` | Active low LED, kept `AS_SWIRE` when idle with 1 MOhm pullup |
| `REED_SWITCH` | `PC5` | Not populated | `PC5` | 10 KOhm pullup, GPIO deep-sleep wakeup on `E31PA` & `420 QN` |
| `VBAT_ADC` | `PB0` | `PB0` | `PB0` | Battery ADC input (`B0P`). `PA6`-gated divider on `D5LW` & `420 QN` kept Hi-Z |
| `NFC_SDA` / `SCL` | `PC0` / `PC1` | `PC0` / `PC1` | `PC0` / `PC1` | Bit-banged I2C (~83 kHz, timeout-safe) with 10 KOhm pullups |
| `NFC_IRQ` | `PC4` | `PC4` | `PC4` | `GPO` interrupt from NFC IC (`NT082C` / `ST25DV`, polarity auto-probed at boot, optional on `HSEL5_04_20M_33`) |
| `NFC_CS` (`LPD`) | `PC6` | `PC6` | `PC6` | Driven low during I2C, 100 KOhm pulldown in deep sleep |
| `EXT_FLASH_CS` | Not populated | `PD6` (optional) | `PD6` (`PA2/PA3/PA4` SPI) | Kept high with 10 KOhm pullup; `420 QN` explicitly sends `0xB9` DPD at boot |

## 4. Display Controllers

### UC8176 / IL0398 (`E31PA`)
Reads internal temperature via command `0x40` (clocks `PB5` and samples `PB6` after rising edge). Uses `CMD 0x00 = {0x0F, 0x0D}` (`UD = 1`, top-down scan, unlike stock `{0x07, 0x0D}` which scanned bottom-up), streams raw B/W bitmap bytes to `0x10` (`1` = white, `0` = black) and inverted Red bitmap bytes to `0x13` (`1` = red, `0` = transparent), then issues `0x12` (`DRF`) and waits for `PA1 == 1`.

### SSD1683 (`D5LW`)
Reads Chip ID (`0x01`) from register `0x2F` and internal temperature via `0x18 = 0x80`, `0x22 = 0xB1`, `0x20`, reading `0x1B` (sampling `PB6` before rising `PB5`). Uses OTP LUT (`0x22 = 0xC7`). Because the panel glass (`PL0420R3S683004-V01`) ignores hardware Y-direction bits in `0x11` and `0x45` (`row 0` always maps to physical bottom), `epd_zbee154.c` retains stock `0x11 = 0x01`, `0x45 = {0x2B, 0x01, 0x00, 0x00}` and flips rows in software (`BH - 1 - row`) inside `epd_stream_rotated()` across all 4 orientations. Writes raw B/W bytes to `0x24` and inverted Red bytes to `0x26`.

### JD79668-family (`HSEL3_04_20M_32` / Polaris Pro 420 QN)
Uses `epd_type = 11` (`SLOT_B[11]`, raw subtype `0x23`) with its factory-programmed internal OTP multi-phase BWRY LUT (`CMD 0x00 = {0x07, 0x29}`, `REG = 0`). Resets `PD4` with `2 ms H -> 20 ms L -> 2 ms H -> 20 ms L -> 2 ms H`, sends vendor/panel trims (`0x4D`, `0xAE`, `0xBD`, `0xB6`, `0x00`, `0x01`, `0x03`, `0x06 = {0x0F, 0x00, 0x3F, 0x0A, 0x25, 0x2D, 0x18}`, `0x30`, `0x50`, `0xF0`, `0x61`, `0x65`, `0xE3`, `0xE7`, `0xE9`), reads temperature via `0x41 0x00` and `0x40` (sampling `PB6` before rising `PD7`), streams `30,000` bytes of packed `2 bpp` BWRY data (`00` = Black, `01` = White, `10` = Yellow, `11` = Red, MSB-first) to `0x10`, then issues `0x04` (PON), `0x12 0x00` (DRF), `0x02 0x00` (POF), and `0x07 0xA5` (DSLP).

## 5. NFC Subsystem (`NT082C` / `ST25DV`)

On the green `HSEL5104_2M_69_01` (`E31PA`) and `HSEL3_04_20M_32` (`420 QN`) PCBs, a discrete NFC chip is populated (`NT082C` / `ST25DV`), whereas the black `HSEL5_04_20M_33` (`420R-N`) PCB carries only the single `HS9118` IC without a discrete NFC chip. Firmware probes NFC safely over timeout-protected bit-banged I2C (~83 kHz) on `PC0`/`PC1`, allowing `HSEL5_04_20M_33` to boot cleanly without hanging. On populated `ST25DV` units, ZBee420 reads `IC_REF` (`0x0017` on `0xAE`) to distinguish **ST25DVxxK** (`GPO = 0x8A`: `GPO_EN | FIELD_CHANGE_EN | RF_ACTIVITY_EN`, `IT_TIME = 0x00`) from **ST25DVxxKC** (`GPO1 = 0x15`, `GPO2 = 0x00`), presents the 17-byte default password payload to `0x0900` on `0xAE`, writes the configuration, probes `PC4` idle polarity via `GPO_CTRL_Dyn` (`0x2000`), and clears latched status via `IT_STS_Dyn` (`0x2005` on `0xA6`), triggering a double blue flash and an outgoing Zigbee `On/Off` `Toggle` event on phone tap.

## 6. Low-Level Implementation Notes

| Component | Behavior / Quirk | Solution |
|---|---|---|
| External SPI NOR Flash (`D5LW` optional, `420 QN` routed) | Routed on `PA2` (`MISO`), `PA3` (`MOSI`), `PA4` (`CLK`), and `PD6` (`CS`) in stock layouts | Send SPI command `0xB9` (Deep Power-Down) at boot (`420 QN`) and drive `PD6` high (`1`) with a `10 KOhm` pullup during sleep so standby current is eliminated |
| `PB4` (`EPD_CS` / `LED_RED` on `D5LW`) | Shared between SPI chip select and active-low red LED on `D5LW` (`420 QN` moves `EPD_CS` to `PD2`) | Force `PB4` output HIGH (`1`) inside `epd_power_off_pins()` after cutting `PB7` on `D5LW` |
| `PA7` (`SWS` / `LED_BLUE`) | Leaving `PA7` in GPIO mode locks out wired SWire flashing | Switch `PA7` to `AS_GPIO` only during active blue LED blinks, then restore `AS_SWIRE` |
| `0x0FE000..0x0FFFFF` on `420 QN` | Holds 92-byte panel config (`0x0FE000`) and factory trim (`0x0FF000`), not a Telink IEEE MAC | Pin `g_u32MacFlashAddr = 0x76000` and `g_u32CfgFlashAddr = 0x77000` in `drv_nv.c` and `flash_main()`, and skip `0xFF000` in `tools/flash_zbee.py` |
| Upper SRAM (`0x848000..0x850000`) | `ZBee420` firmware exceeds `0x30000`, preventing flash-based custom image slots | Store `16 KB` compressed `custom_image` payload (`0x848000`), `2 KB` LZ4 window (`0x84C000`), `1 KB` band cache (`0x84C800`), and `100 B` delta buffer (`0x84CC00`) in upper SRAM while blocking deep sleep during active upload and refresh |
| Watchdog (`APP_WD_INTERVAL_MS`) | Full `30,000 B` bit-banged refresh takes ~3.5 s (exceeding stock `600 ms` WDT) | Increase watchdog to `4000 ms` and feed `drv_wd_clear()` every 16 rows, every 64 busy-poll iterations, and inside `lz420` decompression loops |
| Battery ADC (`PB0`) | `D5LW` and `420 QN` include a `PA6`-gated resistor divider sensed on `PB3` | Keep `PA6` configured as Hi-Z `INPUT` without pulls to avoid leakage, and sample `VBAT` on `PB0` (`B0P`) with `2550 mV` EPD brownout gating |