#!/usr/bin/env python3
"""Flash ZBee420 / ZBee420RN / ZBee420QN firmware (.bin up to 256 KB) via hanshow-rp2040-programmer RP2040-Zero bridge."""
import argparse
import hashlib
import importlib.util
import sys
import time
from pathlib import Path

import serial
import serial.tools.list_ports
import usb.core

MAX_FW_BYTES = 0x40000


def resolve_programmer_dir(explicit_dir):
    candidates = []
    if explicit_dir is not None:
        candidates.append(explicit_dir)
    else:
        candidates.extend([
            Path.cwd(),
            Path(__file__).resolve().parent,
            Path(__file__).resolve().parent.parent,
            Path.home() / "hanshow-rp2040-programmer",
        ])
    for cand in candidates:
        if (cand / "benchmark_readback.py").exists() and (cand / "tools/speed/flash_backend.py").exists():
            return cand
    raise FileNotFoundError(
        "Could not locate hanshow-rp2040-programmer. Pass --programmer-dir /path/to/hanshow-rp2040-programmer"
    )


def find_reader(prog_dir):
    for cand in [
        prog_dir / "vendor/TLSR825xComFlasher.py",
        prog_dir / "tools/TLSR825xComFlasher.py",
        Path.home() / "TlsrComSwireWriter/TLSR825xComFlasher.py",
    ]:
        if cand.exists():
            return cand
    found = list(prog_dir.rglob("TLSR825xComFlasher.py"))
    if found:
        return found[0]
    raise FileNotFoundError("TLSR825xComFlasher.py not found inside programmer directory")


def find_bridge(port_path):
    resolved = str(Path(port_path).resolve())
    matches = [
        p for p in serial.tools.list_ports.comports()
        if str(Path(p.device).resolve()) == resolved and p.vid == 0xcafe and p.pid == 0x4012
    ]
    if len(matches) != 1:
        raise RuntimeError(f"Expected 1 RP2040-Zero bridge for {port_path}, found {len(matches)}")
    sn = matches[0].serial_number
    devs = [d for d in usb.core.find(find_all=True, idVendor=0xcafe, idProduct=0x4012) if d.serial_number == sn]
    if len(devs) != 1:
        raise RuntimeError(f"USB device for serial {sn} not found (run with sudo on Linux)")
    return devs[0], sn


def make_flash_class(Flash, PAGE, SECTOR, bench):
    class ZBeeFlash(Flash):
        def __init__(self, *a, **kw):
            super().__init__(*a, **kw)
            self.extra_erase_sectors = set()

        def spi(self, command, count=0):
            command = bytes(command)
            opcode = command[0]
            if opcode not in (3, 5, 0x35, 0x9f, 0x4b, 0xab):
                if not self.allow_writes:
                    raise PermissionError("Flash writes disabled")
                if opcode not in (1, 2, 6, 0x20):
                    raise ValueError(f"Unsupported SPI opcode 0x{opcode:02x}")
                if opcode in (2, 0x20):
                    if not self.unlocked:
                        raise PermissionError("Unlocked session required")
                    addr = int.from_bytes(command[1:4], "big")
                    size = SECTOR if opcode == 0x20 else (len(command) - 4)
                    if addr + size > MAX_FW_BYTES:
                        if not (opcode == 0x20 and addr in self.extra_erase_sectors):
                            raise ValueError(f"Write at 0x{addr:06x} exceeds 256 KB firmware limit")
            try:
                self.checked(0xb3, [0x80])
                self.checked(0x0d, [0])
                self.checked(0x0c, list(command) + ([0] if count else []))
                if count:
                    self.checked(0x0d, [0x0a])
                    return bench.block_read(self.reader, self.port, self.device, 0x0c, count)
                return b""
            finally:
                try:
                    self.checked(0x0d, [1])
                finally:
                    self.checked(0xb3, [0])

        def unlock_any(self):
            self.spi([0xab])
            time.sleep(0.005)
            st = self.status()
            self.protection = st
            if (st & 0x407c) == 0:
                self.unlocked = True
                return st, st
            new_st = st & ~0x407c
            self.spi([6])
            self.spi([1, new_st & 0xff, new_st >> 8])
            self.ready()
            after = self.status()
            if (after & 0x407c) != 0:
                raise RuntimeError(f"Unlock failed: status=0x{after:04x}")
            self.unlocked = True
            return st, after

        def erase_sector_ff(self, offset):
            live = self.spi([3, offset >> 16, (offset >> 8) & 0xff, offset & 0xff], SECTOR)
            if live == b"\xff" * SECTOR:
                return False
            self.spi([6])
            self.spi([0x20, offset >> 16, (offset >> 8) & 0xff, offset & 0xff])
            self.ready()
            if self.spi([3, offset >> 16, (offset >> 8) & 0xff, offset & 0xff], SECTOR) != b"\xff" * SECTOR:
                raise RuntimeError(f"Erase verify failed at 0x{offset:06x}")
            return True

        def program_sector(self, offset, data):
            assert len(data) == SECTOR
            live = self.read_sector(offset)
            if live == data:
                return False
            self.spi([6])
            self.spi([0x20, offset >> 16, (offset >> 8) & 0xff, offset & 0xff])
            self.ready()
            for start in range(0, SECTOR, PAGE):
                part = data[start : start + PAGE]
                if part == b"\xff" * PAGE:
                    continue
                addr = offset + start
                self.spi([6])
                self.spi([2, addr >> 16, (addr >> 8) & 0xff, addr & 0xff] + list(part))
                self.ready()
            if self.read_sector(offset) != data:
                raise RuntimeError(f"Verify mismatch at 0x{offset:06x}")
            return True

    return ZBeeFlash


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("-p", "--port", required=True, help="RP2040-Zero SWS serial port (if00)")
    ap.add_argument("-b", "--baud", type=int, default=921600)
    ap.add_argument("-t", "--tact", type=int, default=5000, help="SWire activation window in ms")
    ap.add_argument("--programmer-dir", type=Path, default=None, help="Path to hanshow-rp2040-programmer checkout")
    ap.add_argument("--dump", type=Path, default=None, help="Dump full flash to file before any writes")
    ap.add_argument("--erase-mac", action="store_true", help="Erase 4 KB MAC sector (0x76000 and 0xFF000 on 1 MB flash)")
    ap.add_argument("--force-erase-ff000", action="store_true", help="Force erase 0xFF000 even if Polaris 0x0FE000 config signature is present")
    ap.add_argument("--erase-nv", action="store_true", help="Erase Zigbee NV sectors 0x34000..0x3FFFF and 0x7A000..0x7FFFF")
    ap.add_argument("--run", action="store_true", help="Reset CPU after verified write")
    ap.add_argument("firmware", type=Path, nargs="?", default=None, help="Path to Zbee420-XL3N.bin, ZBee420RN.bin, or ZBee420QN.bin")
    args = ap.parse_args()

    if args.firmware is None and args.dump is None and not args.erase_mac and not args.erase_nv:
        ap.error("Specify firmware path or --dump / --erase-mac / --erase-nv")

    prog_dir = resolve_programmer_dir(args.programmer_dir)
    sys.path.insert(0, str(prog_dir))
    sys.path.insert(0, str(prog_dir / "tools/speed"))

    import benchmark_readback as bench
    from flash_backend import Flash, PAGE, SECTOR

    ZBeeFlash = make_flash_class(Flash, PAGE, SECTOR, bench)

    raw = None
    padded = b""
    n_sectors = 0
    if args.firmware is not None:
        raw = args.firmware.read_bytes()
        if len(raw) == 0 or len(raw) > MAX_FW_BYTES:
            raise SystemExit(f"Invalid firmware size: {len(raw)} bytes (max {MAX_FW_BYTES})")
        padded = raw + b"\xff" * ((SECTOR - len(raw) % SECTOR) % SECTOR)
        n_sectors = len(padded) // SECTOR

    dev, sn = find_bridge(args.port)
    info = bench.bridge_status(dev)
    print(f"Bridge serial={sn} version={info['version']}")
    bench.select_825x_width(dev)

    reader_path = find_reader(prog_dir)
    spec = importlib.util.spec_from_file_location("reader", reader_path)
    reader = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(reader)

    with serial.Serial(args.port, args.baud, timeout=0.1, write_timeout=2, exclusive=True) as port:
        flash = ZBeeFlash(reader, port, dev, allow_writes=True)
        port.dtr = True
        print(f"Activating SWire ({args.tact} ms)...")
        reader.activate(port, args.tact)
        port.dtr = False

        if not (reader.set_sws_auto_speed(port) and reader.set_sws_speed(port, 24000000)):
            raise RuntimeError("SWS calibration failed (tap RST to GND during Activate if GP2 is not wired)")

        if bench.block_read(reader, port, dev, 0x602, 1) != b"\x05":
            raise RuntimeError("CPU halt did not verify")

        jedec = flash.spi([0x9f], 3)
        st_before, st_unlocked = flash.unlock_any()
        flash_bytes = (1 << jedec[2]) if (len(jedec) == 3 and 0x10 <= jedec[2] <= 0x18) else 0x80000
        print(f"JEDEC={jedec.hex()} ({flash_bytes // 1024} KB) status: 0x{st_before:04x} -> 0x{st_unlocked:04x}")

        mac76 = flash.read_sector(0x76000)[:8]
        if mac76 == b"\xff" * 8:
            flag76 = "EMPTY"
        elif mac76[0] & 1:
            flag76 = "MULTICAST_BAD"
        elif mac76[2:] == b"\xff" * 6:
            flag76 = "SUSPECT_FF"
        else:
            flag76 = "OK"
        print(f"MAC@0x76000: {mac76.hex()} [{flag76}]")

        has_polaris_cfg = False
        if flash_bytes >= 0x100000:
            cfgfe = flash.spi([3, 0x0f, 0xe0, 0x00], 4)
            has_polaris_cfg = (cfgfe == b"\x95\x1d\x0f\x0c")
            macff = flash.spi([3, 0x0f, 0xf0, 0x00], 8)
            if macff == b"\xff" * 8:
                flagff = "EMPTY"
            elif macff[0] & 1:
                flagff = "MULTICAST_BAD"
            elif has_polaris_cfg and macff[2:] == b"\xff" * 6:
                flagff = "TRIM_420QN"
            else:
                flagff = "OK"
            print(f"MAC@0xFF000: {macff.hex()} [{flagff}]")
            if has_polaris_cfg:
                print("Detected Polaris factory config at 0x0FE000 (preserving 0x0FE000..0x0FFFFF by default).")

        if args.dump is not None:
            print(f"Dumping {flash_bytes // 1024} KB to {args.dump}...")
            dump_data = bytearray()
            total_sec = flash_bytes // SECTOR
            for sec in range(total_sec):
                off = sec * SECTOR
                dump_data += flash.spi([3, off >> 16, (off >> 8) & 0xff, off & 0xff], SECTOR)
                if (sec + 1) % 32 == 0 or (sec + 1) == total_sec:
                    print(f"Dump {sec + 1}/{total_sec} sectors", flush=True)
            args.dump.write_bytes(bytes(dump_data))
            print(f"Saved dump: {args.dump} ({len(dump_data)} bytes)")

        if args.erase_mac:
            erase_ff000 = (flash_bytes >= 0x100000) and (not has_polaris_cfg or args.force_erase_ff000)
            if flash_bytes >= 0x100000 and has_polaris_cfg and not args.force_erase_ff000:
                print("Skipping 0xFF000 erase to preserve 420 QN factory trim (pass --force-erase-ff000 after backup if needed).")
            mac_sectors = [0x76000] + ([0xff000] if erase_ff000 else [])
            for off in mac_sectors:
                flash.extra_erase_sectors.add(off)
                changed = flash.erase_sector_ff(off)
                print(f"MAC@0x{off:05X} erase: {'OK' if changed else 'already empty'}")

        if args.erase_nv:
            for off in range(0x7a000, 0x80000, SECTOR):
                flash.extra_erase_sectors.add(off)
            nv34_start = max(0x34000, len(padded))
            for off in list(range(nv34_start, 0x40000, SECTOR)) + list(range(0x7a000, 0x80000, SECTOR)):
                changed = flash.erase_sector_ff(off)
                print(f"NV 0x{off:05x} erase: {'OK' if changed else 'same'}", flush=True)

        if raw is not None:
            order = list(range(1, n_sectors)) + [0]
            written = 0
            for idx, sec in enumerate(order, 1):
                off = sec * SECTOR
                chunk = padded[off : off + SECTOR]
                changed = flash.program_sector(off, chunk)
                if changed:
                    written += 1
                print(f"[{idx}/{n_sectors}] 0x{off:05x} {'OK' if changed else 'same'}", flush=True)

            print("Verifying full written image...")
            readback = bytearray()
            for sec in range(n_sectors):
                readback += flash.read_sector(sec * SECTOR)
            if bytes(readback[:len(raw)]) != raw:
                raise RuntimeError("Full image SHA-256 verification failed!")
            print(f"Verified OK! SHA-256={hashlib.sha256(raw).hexdigest()} (sectors written: {written}/{n_sectors})")

        if args.run:
            dev.ctrl_transfer(0x40, 0x12, 0, 0, b"", timeout=2000)
            time.sleep(0.06)
            port.reset_input_buffer()
            reader.rd_wr_usbcom_blk(port, reader.sws_code_end())
            flash.checked(0x0d, [1])
            flash.checked(0xb3, [0])
            reader.rd_sws_wr_addr_usbcom(port, 0x6f, [0x22])
            print("CPU reset sent.")
        else:
            print("Done! Disconnect SWS wire and power-cycle the tag.")


if __name__ == "__main__":
    raise SystemExit(main())
