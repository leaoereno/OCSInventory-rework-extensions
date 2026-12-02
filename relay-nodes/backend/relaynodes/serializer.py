from rest_framework import serializers

from .models import RelayNode


class RelayNodeSerializer(serializers.ModelSerializer):
    # Derived, never set directly: see RelayNode.status.
    status = serializers.CharField(read_only=True)

    class Meta:
        model = RelayNode
        fields = [
            "id",
            "name",
            "site",
            "external_ip",
            "internal_ip",
            "version",
            "enabled",
            "active_connections",
            "heartbeat_interval_seconds",
            "allowed_source_subnets",
            "last_heartbeat",
            "created_at",
            "status",
        ]
        read_only_fields = ["id", "last_heartbeat", "created_at", "status"]


class RelayNodeHeartbeatSerializer(serializers.ModelSerializer):
    """What a heartbeat may update - nothing an admin manages (enabled, site,
    the allowlist) is writable here, so a relay can never flip its own
    enabled flag back on by heartbeating.
    """

    class Meta:
        model = RelayNode
        fields = ["active_connections", "version"]
