# A relay node registers itself here and keeps itself alive with a
# heartbeat; status is derived from how long ago that heartbeat was, not
# stored, so there is no periodic job aging it in the absence of a new one
# (see RelayNode.status).

import json
from pathlib import Path

from django.db import models
from django.utils import timezone

_CONFIG = json.loads((Path(__file__).resolve().parent / "config.json").read_text())


class RelayNode(models.Model):
    STATUS_HEALTHY = "healthy"
    STATUS_DEGRADED = "degraded"
    STATUS_DOWN = "down"

    DEFAULT_HEARTBEAT_INTERVAL_SECONDS = 60

    name = models.CharField(max_length=255, unique=True)
    site = models.CharField(max_length=255, blank=True)
    external_ip = models.GenericIPAddressField(
        help_text="The relay's interface facing the isolated subnet."
    )
    internal_ip = models.GenericIPAddressField(
        help_text="The relay's interface facing this backend."
    )
    version = models.CharField(max_length=50, blank=True)
    enabled = models.BooleanField(
        default=True,
        help_text="Set to false to have the relay stop accepting new connections.",
    )
    active_connections = models.PositiveIntegerField(default=0)
    heartbeat_interval_seconds = models.PositiveIntegerField(
        default=DEFAULT_HEARTBEAT_INTERVAL_SECONDS
    )
    allowed_source_subnets = models.JSONField(
        default=list,
        blank=True,
        help_text="CIDR strings the relay should accept connections from.",
    )
    last_heartbeat = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    @property
    def status(self):
        """Derived from last_heartbeat's age against heartbeat_interval_seconds,
        using the multipliers in config.json - never stored, so a node that
        simply stops heartbeating is reported as down without anything
        needing to notice and write that down for it.
        """
        if self.last_heartbeat is None:
            return self.STATUS_DOWN

        missed = (timezone.now() - self.last_heartbeat).total_seconds() / max(
            self.heartbeat_interval_seconds, 1
        )

        if missed >= _CONFIG["heartbeat_down_after_missed"]:
            return self.STATUS_DOWN
        if missed >= _CONFIG["heartbeat_degraded_after_missed"]:
            return self.STATUS_DEGRADED
        return self.STATUS_HEALTHY
