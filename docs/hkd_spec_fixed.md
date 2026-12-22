# Reverse Engineering Two 4.2-Inch Hanshow BWR Electronic Shelf Labels onto Zigbee 3.0 (TLSR8359)

Porting open-source Zigbee 3.0 firmware onto surplus 4.2-inch (400x300) black, white, and red electronic shelf labels reveals a sharp contrast between external plastics and internal hardware reality. Two nearly identical Hanshow 4.2-inch tags built on the same Telink TLSR8359 SoC (TC32 core, 64 KB SRAM with 32 KB deep-sleep retention) required completely separate display drivers, different internal and external flash layouts, different power-pin isolation strategies, a custom RP2040-Zero SWire flashing tool, and an upper-SRAM band-cached LZ4 decompressor to fit 30,000-byte BWR graphics into a constrained Zigbee stack.

This engineering specification documents the verified hardware architecture, physical access, failure modes, analysis script structure, and low-level Telink silicon quirks across **Hanshow Stellar-XL-3N@ E31PA** (`Zbee420-XL3N`, `IMAGE_TYPE 0x8420`) and **Hanshow Stellar Pro 420R-N D5LW** (`ZBee420RN`, `IMAGE_TYPE 0x8421`).

## 1. Two 4.2-Inch Tags, Two Completely Different Hardware Stacks

Both tags expose a 400x300 3-color BWR panel (~120 DPI, `0.212 mm` square pixel pitch), dual `CR2450-2P3.0V` battery bays (4 cells total in two parallel pairs at `3.0 V`), and an STMicroelectronics `ST25DV` dynamic NFC IC wired to `PC0`, `PC1`, `PC4`, and `PC6`. Neither model requires opening the enclosure for flashing, because sliding out the battery packs exposes the programming pads directly inside the battery bay. Internally, their flash memory, display controllers, LED wiring, and peripherals differ substantially.

| Subsystem | Stellar-XL-3N@ E31PA (`Zbee420-XL3N`) | Stellar Pro 420R-N D5LW (`ZBee420RN`) |
|---|---|---|
| Carrier PCB / Panel Glass | Stellar-XL 4.2-inch platform | `HSEL5_04_20M_33` / `PL0420R3S683004-V01` (`SPP2C1`) |
| Internal SPI Flash | `512 KB` | `1024 KB` (`1 MiB`, `JEDEC 0xEB6014`) |
| External SPI NOR Flash | Not populated | Populated (`PD6` CS, `PA2` MISO, `PA3` MOSI, `PA4` CLK, `0xB9` DPD) |
| Stock / SDK Storage | Factory data `0x5E000..0x7FFFF` (`Cal` at `0x77000`) | Stock data `0x0C000..0x0C28F` (`Cal` at `0xFE000`, `MAC` at `0xFF000`) |
| Display Controller | `UC8176` / `IL0398` / `UC8276` (OTP LUT) | `SSD1683` (`Chip ID = 0x01` in reg `0x2F`, OTP LUT) |
| `EPD_BUSY` (`PA1`) Sense | Active low (`0` = busy, `1` = idle) | Active high (`1` = busy, `0` = idle) |
| Temp Read Command & Edge | Command `0x40`, samples `PB6` after rising `PB5` (`CLK=1 -> read -> CLK=0`) | Command `0x1B`, samples `PB6` before rising `PB5` (`CLK=0 -> read -> CLK=1`) |
| `EPD_ENABLE` | `PB7` (`OUTPUT LOW` = ON, `INPUT + 10K pullup` = OFF) | `PB7` (`OUTPUT LOW` = ON, `INPUT + 10K pullup` = OFF) |
| `EPD_RESET` | `PD4` (`200 ms` low, `200 ms` high) | `PD4` (`20 ms` high, `200 ms` low, `200 ms` high) |
| `EPD_CS` / `CLK` / `MOSI` / `DC` | `PB4` / `PB5` / `PB6` / `PD7` | `PB4` / `PB5` / `PB6` / `PD7` |
| `LED_RED` Pin | Dedicated `PD2` (`0x0304`, active low) | Shared with `EPD_CS` on `PB4` (`0x0110`, active low) |
| `LED_GREEN` / `LED_BLUE` | `PD3` / `PA7` (shared with `SWS`), active low | `PD3` / `PA7` (shared with `SWS`), active low |
| Magnetic Reed Switch | `PC5` (`0x0220`, `10K` pullup, GPIO wakeup) | Not populated |
| NFC (`ST25DV` `0xA6`/`0xAE`) | `PC0` SDA, `PC1` SCL (`~83 kHz` bit-bang), `PC4` IRQ, `PC6` LPD | `PC0` SDA, `PC1` SCL (`~83 kHz` bit-bang), `PC4` IRQ, `PC6` LPD |
| Battery / Aux ADC | `PB0` (`B0P`) | `PB0` (`B0P`) plus `PA6`-gated divider sensed on `PB3` |

## 2. Reverse-Engineering the Stock Dumps and Research Script Architecture

Stock firmware on `E31PA` uses a two-stage relocation layout that hides its display driver from naive static analysis. Disassembling from flash offset `0x00000` only inspects a `41,308`-byte (`0xA15C`) `KNLT` bootloader containing zero EPD initialization code. Grepping `tc32-elf-objdump` text output for Telink GPIO hardware registers (`0x800580..0x8005B8`) also fails, because `objdump` decodes 32-bit little-endian literal pool words (`82 05 80 00`) as pairs of 16-bit Thumb instructions (`0582` and `0080`).

To locate every pin, peripheral register, and display command automatically using `tc32-elf-objdump` from `pvvx/ZigbeeTLc`, the analysis tooling evolved into a four-stage Python pipeline (`analyze_dump.py`, `extract_compact.py`, `extract_epd_ram.py`). Stage 1 scans the dump in 4 KB pages to separate `0xFF` gaps from active code, finds debug strings (`hanshow day day up`, `size:%d,%d`, `st nfc`, `GPO:%x`, `init reed`, `adc %dmV`), and disassembles `0x00000..0x40000`, revealing `0x0D000` startup vectors copying initialized data (`0x0FF00..0x13F3B` to `0x843800`) and `7,280` bytes of `ramcode` (`0x3CC00..0x3E870` to `0x840000`).

Stage 2 scans raw binaries in 2-byte steps for little-endian 32-bit words matching `0x00800580..0x008005B8` and low-12-bit string offsets, indexes PC-relative pool loads (`(0xXXXX)`) in the disassembly, and slices enclosing functions from `tpush {..., lr}` to `tpop {..., pc}` or `tjex lr`. That isolated the ST25DV I2C calls (`0x1A40C`, `0x1B058`), `PB0` ADC init (`0x23360`), `PC5` reed setup (`0x1702C`), and EPD sequencer entry (`0x214D0`). Stage 3 simulates `tmovs`, `tadds`, `tmov`, `tshftls`, `tors`, and PC-relative `tloadr` across the 14 instructions preceding calls to GPIO HAL helpers (`0x0BD4`, `0x0C40`, `0x0DB8`) to compute `(port << 8) | bitmask` arguments and build a full pin map (`PA7`, `PB1`, `PB7`, `PC0`, `PC1`, `PC4`, `PC5`, `PC6`, `PD2`, `PD3`). Stage 4 slices relocated `ramcode` (`0x3CC00..0x3E870`) from offset `0x0000`, dumps structs at `0x3F000..0x40000`, and resolves 32-bit Thumb function pointers at `0x3F5E0` via `(ptr & ~1) - 0x3CC00`, exposing the `400x300` geometry (`01 2C`, `01 90` at `0x3F000`), all 20 EPD slots (`slot[0..19]`), SPI bit-bang routines (`0x0400`, `0x0460`, `0x04C8`), and `PA1` `BUSY` polling.

Applying the same scanner to the lower `512 KiB` slice of `D5LW` (`tag2_dump1.bin`) isolated the `0x0C210..0x0C28F` config struct, `0x3D250` and `0x3D28C` (`PB7` power gate), `0x3E100..0x3E2A0` (GPIO init), `0x3E630` and `0x3E67C` (pixel streaming), `0x16FF0..0x17150` (`PA6`/`PB3`/`PB0` ADC), `0x20088` and `0x23118` (`PB4`/`PD3`/`PA7` LEDs), and `0x21980..0x21AC0` (`PD6` external flash `0xB9` Deep Power-Down).

## 3. Non-Obvious Hardware Traps and Telink Silicon Quirks

### Hidden `PB7` Power Gate vs. Isolated Dead-Panel HV Failure
On `D5LW`, inspecting only the main EPD pin-setup routine (`0x3E100`) shows `PD4`, `PA5`, `PB2`, `PB4`, `PB5`, `PB6`, `PD7`, and `PA1`, while `PB7` appears only in an alternate board branch (`0x3D5F0`). Disassembling the separate slot callers (`0x3D250` and `0x3D28C`) proved that `PB7` is the primary `EPD_ENABLE` power switch (`OUTPUT LOW` turns on `VDD_EPD`, `INPUT + 10K pullup` turns it off). Without driving `PB7` low on an unmodified PCB, `VDD_EPD` stays disconnected (`0 V`).

Separately, during bench isolation on one dead 2024 `HSEL5_04_20M_33` unit whose `SWS` header stopped responding, cutting the MCU lines and wiring `VDD_EPD` directly to `3.3 V` on a Raspberry Pi Pico still yielded `core VDD = 0.01 V` in post-reset idle (before `0x22 = 0xC0` enables the internal LDO) and `0x2F = 0x21` (`HV Ready = FAIL`) after `0x14 = 0x00`, alongside unpopulated external boost MOSFET and Schottky footprints pointing to an internal charge-pump `SSD1683`/`SSD2683`-family panel with a damaged HV stage on that specific sample. Healthy `420R-N D5LW` boards work cleanly once `PB7` is driven low.

### Pin-Sharing Collisions (`PA7`, `PB4`, and `PA6`/`PB3`)
Three multiplexed pins require strict idle-state hygiene to prevent debug lockouts, ghost LED glow, or battery drain. On both boards, `PA7` serves as active-low `LED_BLUE` and single-wire debug `SWS`. Leaving `PA7` in `AS_GPIO` blocks wired SWire recovery, whereas leaving a bare UART `TX` tied directly to `SWS` shorts `TX` to ground whenever blue blinks. Firmware switches `PA7` to `AS_GPIO` only during active blue flashes and restores `AS_SWIRE` with a `1 MOhm` pullup in idle and sleep.

On `D5LW`, moving `EPD_ENABLE` onto `PB7` shifted active-low `LED_RED` onto `PB4`, sharing the pin with `EPD_CS`. Driving `EPD_CS` low after refresh leaves the red LED glowing continuously, so `epd_power_off_pins()` forces `PB4` high (`1`) after cutting `PB7`. In the battery ADC stage, stock routines drive `PA6` high (`0x40`) to power a divider measured on `PB3` alongside `PB0`. Leaving `PA6` driven or pulled drains standby cells, so firmware keeps `PA6` configured as high-impedance `INPUT` (`AS_GPIO`, no pull) and reads `VBAT` on `PB0` (`B0P`).

### Telink GPIO Register Polarity (`OEN` vs. `IE`) and Glitch-Free Init
Telink `chip_8258` GPIO ports (`0x800580 + port * 8`) use active-low `OEN` (`+2`, where `0` enables output and `1` sets Hi-Z) and active-high `IE` (`+1`, where `0` disables the input buffer). Leaving `IE = 0` on digital inputs (`EPD_BUSY`, `NFC_IRQ`, `PC5`) forces `gpio_read()` to return `0` regardless of voltage, while leaving `IE = 1` on floating inputs leaks current in deep sleep. Always write the target `OUT` level (`+3`) before clearing `OEN` (`+2`), otherwise `PB4` (`EPD_CS`/`LED_RED`) and `PD6` (`EXT_FLASH_CS`) glitch low for one cycle during initialization. Note also that on `TLSR8258/8359`, `PB_IE` is not memory-mapped at `0x800589` and lives in analog register `0xBD` (`0x8000B8..0x8000BA` bridge).

### `ST25DV` Power Gating and External SPI NOR (`PD6`)
Stock firmware drives `PC0`/`PC1` via hardware I2C, whereas `ZBee420` accesses `ST25DV` (`0xAE` system config, `0xA6` user memory and dynamic status) over timeout-safe bit-banged I2C (`~83 kHz`) with `10 KOhm` pullups. `PC6` (`LPD`) disables the NFC IC when driven high, so `PC6` stays low via a `100 KOhm` pulldown in deep sleep. At boot, `ZBee420` reads `IC_REF` (`0x0017` on `0xAE`), presents the 17-byte default zero-password payload (`8 zero bytes + 0x09 + 8 zero bytes`) to `0x0900`, configures `ST25DVxxK` (`GPO = 0x8A`, `IT_TIME = 0x00`) or `ST25DVxxKC` (`GPO1 = 0x15`, `GPO2 = 0x00`), probes `PC4` idle polarity via `GPO_CTRL_Dyn` (`0x2000`), and clears latched interrupts by reading `IT_STS_Dyn` (`0x2005` on `0xA6`). On `D5LW`, external SPI NOR (`PD6` CS, `PA2/PA3/PA4` SPI) receives `0xB9` Deep Power-Down in stock code and stays deselected with `PD6` driven high (`1`) and a `10 KOhm` pullup.

## 4. Display Controller Quirks, Orientation Failures, and 120 DPI Ergonomics

Stock `E31PA` (`UC8176`) used `CMD(0x00, 0x07, 0x0D)` (`UD = 0`, bottom-up scan), flipping images vertically until `0x07` was changed to `0x0F` (`UD = 1`). On `D5LW` (`SSD1683`, glass `PL0420R3S683004-V01`), stock firmware used `0x11 = 0x01` (`Y decrement`), `0x45 = 0x2B, 0x01, 0x00, 0x00`, and `0x4F = 0x2B, 0x01`. Switching `0x11` to `0x03` (`Y increment`), `0x45` to `0x00, 0x00, 0x2B, 0x01`, and `0x4F` to `0x00, 0x00` completed a full 15-second refresh with zero visual change, proving this panel revision ignores `Y`-direction bits in `0x11` and `0x45` (`row 0` always maps to physical bottom). Retaining the exact stock `SSD1683` commands and performing a software `Y`-flip (`BH - 1 - row`) inside `epd_stream_rotated()` cleanly fixed all four orientations (`0`, `90`, `180`, `270`).

Disassembly of `slot[8]`/`slot[10]`/`slot[18]`/`slot[19]` (`E31PA`) and `0x3E630`/`0x3E67C` (`D5LW`) proved Hanshow clears internal RAM (`0x84E800`) with `0xFF`, sends raw bytes to `0x10`/`0x24`, and bitwise-inverts bytes sent to `0x13`/`0x26`. Thus `1` encodes white in `0x10`/`0x24` (`0` = black) and `1` encodes red in `0x13`/`0x26` (`0` = transparent). On physical `~120 DPI` (`0.212 mm` pitch) BWR glass, Pillow `fontmode = "1"` yields ragged stems below `16 px`, and white text under `15 px` over solid red bleeds due to larger, slower red pigment particles. Grayscale `"L"` rasterization thresholded at `>= 118` (with `>= 14` to `15 px` bold labels and solid red limited to `>= 16 px` badges, 1 to 3 px rules, corner brackets, and peak bars) eliminates halos and keeps labels legible from 3 to 5 meters.

## 5. BootROM Multi-Slot Traps, `1 MiB` Maps, and `tools/flash_zbee.py`

### Why Standard Flashing Fails on `D5LW`
Four distinct hardware and protocol behaviors break naive flashing workflows on `D5LW`. First, the `TLSR8359` BootROM scans `0x00000`, `0x20000`, and `0x40000` sequentially for the `KNLT` header (`+0x08`), so erasing only `0x00000` when an OTA image sits at `0x40000` causes silent fallback to old firmware. Recovery (`docs/RECOVERY.md`) erases 4 KB headers at all three slots while avoiding `Erase All` (`0x60`) so factory sectors (`0x5E000..0x7FFFF` on `E31PA`, `0xFE000` on `D5LW`) survive. On `E31PA`, manual CLI setup also requires clearing `0x34000..0x3FFFF` (`es 0x34000 0xc000`) alongside `0x76000` (`MAC`) and `0x7A000..0x7FFFF` (`NV`), because `~198 KB` firmware stops before `0x34000`.

Second, on `hanshow-rp2040-programmer` (`v1.6` UF2), `GP2` pulls `RST` low only while both `DTR` and `RTS` are asserted, so tools driving only `RTS` fail to wake deep-sleeping tags unless `RST` is shorted manually during `Activate`. Third, `TLSR825xComFlasher.py` reads flash via `rf` on `D5LW` (`1 MiB`, `JEDEC 0xEB6014`) yet immediately aborts writes with `Timeout! Flash status 0xff!`, because it polls `0x05` without `0x0d = 0x0a` (PIO bridge MSPI auto-read clock) and without a dummy byte appended to `0x0c`, skips `0xAB` flash wake from Deep Power-Down, and clears only 1-byte `SR1`, leaving 16-bit `SR2`/`CMP` bits (`0x407C`) locked. Fourth, upstream `flash_application.py` caps writes at `0x20000` (`128 KB`), blocking `~198 KB` Zigbee 3.0 binaries.

### Contrast Between `420R-N D5LW` and `350EQ-HN` `1 MiB` Flash Maps
Although `D5LW` uses the same `1 MiB` (`0xEB6014`) internal flash ID as `Polaris Pro 350EQ-HN`, their upper sectors behave differently. On `350EQ-HN`, `0x0F8000..0x0FFFFF` holds the external EPD LUT, 231-byte factory config (`0x0FE000`), and per-unit crystal trim (`0x0FF000`), so `ZBee350` forbids touching `>= 0x78000`. On `D5LW`, stock firmware left vendor data at `0x0C000..0x0C28F` and multicast bytes (`5b0bffffffffffff`) at `0xFF000`, so `ZBee420RN` uses Telink `1M` `MAC` at `0xFF000` (cleared via `--erase-mac`) and calibration at `0xFE000` (preserved).

### Architecture of `tools/flash_zbee.py`
`tools/flash_zbee.py` solves every limitation by subclassing `Flash` on top of `benchmark_readback`. It locates `hanshow-rp2040-programmer`, matches PyUSB device `0xcafe:0x4012` to `--port`, reads JEDEC `0x9F` to auto-detect `512 KiB` vs `1 MiB`, asserts `port.dtr = True` across `reader.activate(port, 5000)` to pulse `GP2`, verifies `0x0602 == 0x05`, drives PIO MSPI (`0x00b3 = 0x80`, `0x000d = 0x00`, `[opcode, ...args, dummy]` to `0x0c`, `0x000d = 0x0a` for `block_read()`, `0x000d = 0x01`), issues `0xAB` wake, unlocks 16-bit mask `0x407C` via `0x01 lo hi`, skips unchanged 4 KB sectors, optionally clears MAC (`0x76000` and `0xFF000` on `1 MiB`) and NV (`max(0x34000, fw_end)..0x3FFFF` plus `0x7A000..0x7FFFF`), writes sectors `1..N-1` before sector `0` (`MAX_FW_BYTES = 0x40000`), and verifies full readback SHA-256.

## 6. Fitting 30,000-Byte BWR Bitmaps into 32 KB Retention RAM Without Touching `NV` or `OTA`

In `pvvx/ZigbeeTLc`, `ZBee420` firmware reaches `0x303AC` (`197,548` bytes, ~50 sectors), `NV` modules `0..5` occupy `0x34000..0x3FFFF`, and OTA begins at `0x40000`. Unlike `ZBee213` (`< 0x2E000`) or `ZBee350` (`<= 184 KiB`), `ZBee420` cannot fit a custom-image flash slot below `0x34000` without overwriting Zigbee keys. Meanwhile, `boot_z.link` allows `.bss` (`0x8422C0..0x845C20`, `23,584 B`) to overflow `0x848000` silently unless guarded by `check_ram.sh`, and the stock `600 ms` watchdog resets during the ~3.5 s bit-banged refresh (`240,000` SPI bits), requiring `APP_WD_INTERVAL_MS = 4000 ms` with `drv_wd_clear()` every 16 rows, every 64 busy-poll iterations, and inside `lz420` loops. Three benign warnings (`ss_apsmeSwitchKeyReq`, `ss_apsmeTransportKeyReq`, `tl_zbNwkBeaconPayloadUpdate`) come from upstream precompiled SDK archives.

Upper non-retention SRAM (`0x848000..0x850000`, `32,768` bytes) sits between retention memory and the downward-growing CPU stack (`0x850000`). Because `app_main.c` blocks `drv_pm_lowPowerEnter()` while `zbee420_img_uploading()` or `EPD_ZBee154_busy()` (legacy symbol inherited from `ZBee154`) is active, upper SRAM stays intact throughout upload and physical refresh, and `zbee420_img_invalidate()` resets state on cold boot.

| SRAM Region | Size | Allocation |
|---|---|---|
| `0x840000..0x845C20` | `23,584 B` | Retention RAM (Zigbee stack, ZCL, drivers, `9,184 B` headroom below `0x848000`) |
| `0x848000..0x84BFFF` | `16,384 B` | Compressed `custom_image` payload (`IMG_ZBEE420_PAYLOAD_MAX`) |
| `0x84C000..0x84C7FF` | `2,048 B` | LZ4 sliding window (`LZ420_WIN`) |
| `0x84C800..0x84D79F` | `4,000 B` | Decompressed band cache (`40` rows x `100 B` landscape, `53` rows x `75 B` portrait) |
| `0x84D7A0..0x84D803` | `100 B` | `lz_prev` row buffer for XOR delta decoding |
| `0x84D804..0x850000` | `10,236 B` | Dedicated CPU stack headroom |

Because `D5LW` (`SSD1683`) streams rows in reverse (`299..0`) while LZ4/XOR decoding runs forward (`0..299`), caching 40-row bands turns 300 stream rewinds into just 8 forward passes (`< 15 ms` total CPU time). To satisfy `lz420_check()` (`!d_err && d_lit == 0 && d_ml == 0 && d_rem == 0`), both `tools/gen_420_demos.py` and `z2m/zbee420.mjs` emit the trailing literal token only when `rem > 0`. On the Zigbee transport side, reliable delivery combines `presentKeys[0]` multi-key batching and `58`-byte APS chunking (`{sendPolicy: 'keep-payload'}`) in `zbee420.mjs` with `1000 ms` debounce, `15 s` / `30 s` `app_fastPollWindow()`, idempotent `imgData` (`offset == up_prev_off`) and duplicate `imgEnd` handling, `2550 mV` EPD brownout gating against aged `CR2450` ESR collapse, and `FNV-1a` frame hashing saved in `NV` flash.
