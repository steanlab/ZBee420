# Notice and Provenance

ZBee420 is an independent community project and is not affiliated with, or endorsed by, Hanshow, Telink Semiconductor, Connectivity Standards Alliance (Zigbee Alliance), Home Assistant, or Zigbee2MQTT. Brand and model names are used strictly to identify hardware and software compatibility.

## Repository Contents

All documentation, Zigbee2MQTT converters, ZHA quirks, Home Assistant blueprints, recovery guides, and host flashing scripts (`tools/flash_zbee.py`) in this repository are released under the MIT License (see `LICENSE`).

## Precompiled Firmware Binaries

Release binaries (`Zbee420-XL3N-*.bin`/`.zigbee` and `ZBee420RN-*.bin`/`.zigbee`) are compiled automatically from the tagged overlay source against a pinned checkout of [pvvx/ZigbeeTLc](https://github.com/pvvx/ZigbeeTLc) (commit `c249d8a7caddb5012d06aba580d4a53d1957f9c1`). Those binaries include:

| Component | License / Provenance |
|---|---|
| `pvvx/ZigbeeTLc` Zigbee application framework | MIT-style license (upstream repository) |
| Telink Semiconductor TLSR825x platform and Zigbee stack libraries | Copyright Telink Semiconductor (Shanghai) Co., Ltd., distributed as part of the upstream SDK tree |
| Bitmap display fonts | Generated from DejaVu Sans (`fonts-dejavu-core`) under the Bitstream Vera / DejaVu license |
| `tools/flash_zbee.py` host backend dependency | Interfaces at runtime with `gerard780/hanshow-rp2040-programmer` (MIT License) |

If you redistribute compiled firmware binaries, include this notice file alongside them.
