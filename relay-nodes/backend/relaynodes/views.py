from django.utils import timezone
from permission.permissions import DefaultModelPermissions
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import RelayNode
from .serializer import RelayNodeHeartbeatSerializer, RelayNodeSerializer


class RelayNodeViewSet(viewsets.ModelViewSet):
    permission_classes = [DefaultModelPermissions]
    serializer_class = RelayNodeSerializer
    queryset = RelayNode.objects.all()

    def create(self, request, *args, **kwargs):
        # Self-registration is idempotent by name, the same way the SNMP
        # Scanner registers itself with the backend: a relay restarting (or
        # reinstalled on the same host) updates its existing row instead of
        # failing on the unique name constraint.
        name = request.data.get("name")
        existing = RelayNode.objects.filter(name=name).first() if name else None
        if existing is None:
            return super().create(request, *args, **kwargs)

        serializer = self.get_serializer(existing, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    # PATCH /relaynodes/nodes/{id}/heartbeat/
    @action(detail=True, methods=["patch"])
    def heartbeat(self, request, pk=None):
        node = self.get_object()
        serializer = RelayNodeHeartbeatSerializer(node, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        # The server's clock is the only source of truth for "how long ago":
        # a relay's own clock could drift or be wrong, and this is the one
        # field RelayNode.status's degraded/down computation depends on.
        serializer.save(last_heartbeat=timezone.now())
        return Response(RelayNodeSerializer(node).data)

    # GET /relaynodes/nodes/{id}/config/
    @action(detail=True, methods=["get"])
    def config(self, request, pk=None):
        node = self.get_object()
        return Response(
            {
                "enabled": node.enabled,
                "allowed_source_subnets": node.allowed_source_subnets,
                "heartbeat_interval_seconds": node.heartbeat_interval_seconds,
            }
        )
