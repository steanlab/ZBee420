"""ZHA quirk for ZBee420 (Hanshow 4.2" BWR e-paper tag)."""

from typing import Final

import zigpy.types as t
from zigpy.zcl import foundation
from zigpy.zcl.foundation import (
    BaseAttributeDefs,
    BaseCommandDefs,
    ZCLAttributeDef,
    ZCLCommandDef,
)

from zhaquirks.builder import EntityPlatform, EntityType, QuirkBuilder
from zhaquirks.clusters import CustomCluster


class RawBytes(bytes):
    """Raw bytes without length prefix for ZCL img_data chunks."""

    def serialize(self) -> bytes:
        return self

    @classmethod
    def deserialize(cls, data: bytes) -> tuple["RawBytes", bytes]:
        return cls(data), b""


class ZBee420PanelAccent(t.enum8):
    Normal = 0x00
    Yellow = 0x01
    Red = 0x02


class ZBee420PanelLed(t.enum8):
    Off = 0x00
    Red = 0x01
    Green = 0x02
    Blue = 0x03
    Yellow = 0x04


class ZBee420PanelLayout(t.enum8):
    Classic = 0x00
    Sensor = 0x01
    Alert = 0x02
    QR = 0x03
    Chart = 0x04
    Custom = 0x05
    Dashboard = 0x06


class ZBee420PanelStatus(t.enum8):
    OK = 0x00
    Refreshing = 0x01
    LowBatterySkip = 0x02
    BusyTimeout = 0x03
    QRError = 0x04
    WaveformBad = 0x05
    ImageError = 0x06


class ZBee420PanelRotation(t.enum8):
    Rotate0 = 0x00
    Rotate90 = 0x01
    Rotate180 = 0x02
    Rotate270 = 0x03


class ZBee420PanelCluster(CustomCluster):
    """Cluster 0xFC00 for ZBee420 4.2-inch BWR panel."""

    cluster_id = 0xFC00
    name = "ZBee420 Panel"
    ep_attribute = "zbee420_panel"
    manufacturer_id_override = foundation.ZCLHeader.NO_MANUFACTURER_ID

    class AttributeDefs(BaseAttributeDefs):
        line1: Final = ZCLAttributeDef(
            id=0x0000, type=t.CharacterString, access="rw", is_manufacturer_specific=False
        )
        line2: Final = ZCLAttributeDef(
            id=0x0001, type=t.CharacterString, access="rw", is_manufacturer_specific=False
        )
        line3: Final = ZCLAttributeDef(
            id=0x0002, type=t.CharacterString, access="rw", is_manufacturer_specific=False
        )
        line4: Final = ZCLAttributeDef(
            id=0x0003, type=t.CharacterString, access="rw", is_manufacturer_specific=False
        )
        accent: Final = ZCLAttributeDef(
            id=0x0004, type=t.uint8_t, access="rw", is_manufacturer_specific=False
        )
        panel_timeouts: Final = ZCLAttributeDef(
            id=0x0005, type=t.uint8_t, access="rp", is_manufacturer_specific=False
        )
        notify_led: Final = ZCLAttributeDef(
            id=0x0006, type=t.uint8_t, access="rw", is_manufacturer_specific=False
        )
        panel_temp_raw: Final = ZCLAttributeDef(
            id=0x0007, type=t.uint16_t, access="rp", is_manufacturer_specific=False
        )
        invert: Final = ZCLAttributeDef(
            id=0x0008, type=t.Bool, access="rw", is_manufacturer_specific=False
        )
        icon: Final = ZCLAttributeDef(
            id=0x0009, type=t.uint16_t, access="rw", is_manufacturer_specific=False
        )
        layout: Final = ZCLAttributeDef(
            id=0x000A, type=t.uint8_t, access="rw", is_manufacturer_specific=False
        )
        refresh_seq: Final = ZCLAttributeDef(
            id=0x000B, type=t.uint16_t, access="rp", is_manufacturer_specific=False
        )
        panel_status: Final = ZCLAttributeDef(
            id=0x000C, type=t.uint8_t, access="rp", is_manufacturer_specific=False
        )
        rotation: Final = ZCLAttributeDef(
            id=0x000D, type=t.uint8_t, access="rw", is_manufacturer_specific=False
        )

    class ServerCommandDefs(BaseCommandDefs):
        img_begin: Final = ZCLCommandDef(
            id=0x10,
            schema={"total_len": t.uint32_t, "crc32": t.uint32_t, "format": t.uint8_t},
            is_manufacturer_specific=False,
        )
        img_data: Final = ZCLCommandDef(
            id=0x11,
            schema={"offset": t.uint32_t, "data": RawBytes},
            is_manufacturer_specific=False,
        )
        img_end: Final = ZCLCommandDef(
            id=0x12,
            schema={},
            is_manufacturer_specific=False,
        )
        img_abort: Final = ZCLCommandDef(
            id=0x13,
            schema={},
            is_manufacturer_specific=False,
        )


(
    QuirkBuilder("steanlab", "ZBee420")
    .replaces(ZBee420PanelCluster, endpoint_id=1)
    .enum(
        "layout",
        ZBee420PanelLayout,
        cluster_id=ZBee420PanelCluster.cluster_id,
        endpoint_id=1,
        translation_key="layout",
        fallback_name="Layout",
    )
    .number(
        "icon",
        cluster_id=ZBee420PanelCluster.cluster_id,
        endpoint_id=1,
        min_value=0,
        max_value=32,
        step=1,
        translation_key="icon",
        fallback_name="Icon ID",
    )
    .enum(
        "accent",
        ZBee420PanelAccent,
        cluster_id=ZBee420PanelCluster.cluster_id,
        endpoint_id=1,
        translation_key="accent",
        fallback_name="Accent",
    )
    .enum(
        "notify_led",
        ZBee420PanelLed,
        cluster_id=ZBee420PanelCluster.cluster_id,
        endpoint_id=1,
        translation_key="notify_led",
        fallback_name="Notify LED",
    )
    .switch(
        "invert",
        cluster_id=ZBee420PanelCluster.cluster_id,
        endpoint_id=1,
        translation_key="invert",
        fallback_name="Invert",
    )
    .enum(
        "rotation",
        ZBee420PanelRotation,
        cluster_id=ZBee420PanelCluster.cluster_id,
        endpoint_id=1,
        translation_key="rotation",
        fallback_name="Rotation",
    )
    .enum(
        "panel_status",
        ZBee420PanelStatus,
        cluster_id=ZBee420PanelCluster.cluster_id,
        endpoint_id=1,
        entity_platform=EntityPlatform.SENSOR,
        entity_type=EntityType.DIAGNOSTIC,
        translation_key="panel_status",
        fallback_name="Panel status",
    )
    .sensor(
        "panel_timeouts",
        cluster_id=ZBee420PanelCluster.cluster_id,
        endpoint_id=1,
        entity_type=EntityType.DIAGNOSTIC,
        translation_key="panel_timeouts",
        fallback_name="Panel timeouts",
    )
    .sensor(
        "panel_temp_raw",
        cluster_id=ZBee420PanelCluster.cluster_id,
        endpoint_id=1,
        entity_type=EntityType.DIAGNOSTIC,
        translation_key="panel_temp_raw",
        fallback_name="Panel temp raw",
    )
    .sensor(
        "refresh_seq",
        cluster_id=ZBee420PanelCluster.cluster_id,
        endpoint_id=1,
        entity_type=EntityType.DIAGNOSTIC,
        translation_key="refresh_seq",
        fallback_name="Refresh seq",
    )
    .add_to_registry()
)
