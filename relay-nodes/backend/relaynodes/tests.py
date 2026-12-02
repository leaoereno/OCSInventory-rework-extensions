import importlib
import sys

import pytest
from django.urls import clear_url_caches
from extension.models import Extension

from .models import RelayNode


@pytest.fixture(autouse=True)
def _mount_extension_urls(db, settings):
    """
    ocsinventory_backend/urls.py only mounts /relaynodes/ for Extension rows
    that are enabled in the database, and builds that URLconf once at import
    time - so it has to be forced to rebuild against the test database.
    """
    Extension.objects.update_or_create(
        django_app="relaynodes",
        defaults={"name": "OCS Relay Nodes", "enabled": True},
    )
    clear_url_caches()
    sys.modules.pop("ocsinventory_backend.urls", None)
    importlib.import_module("ocsinventory_backend.urls")
    yield
    clear_url_caches()


@pytest.fixture
def node(db):
    return RelayNode.objects.create(
        name="relay-datacenter-b",
        site="Datacenter B",
        external_ip="10.24.127.254",
        internal_ip="10.24.21.5",
    )


# --- Registration --------------------------------------------------------


class TestRegistration:
    def test_create_requires_permission(self, make_api_client):
        client = make_api_client()
        response = client.post(
            "/relaynodes/nodes/",
            {
                "name": "relay-a",
                "external_ip": "10.24.127.254",
                "internal_ip": "10.24.21.5",
            },
            format="json",
        )
        assert response.status_code == 403

    def test_create(self, make_api_client):
        client = make_api_client("add_relaynode")
        response = client.post(
            "/relaynodes/nodes/",
            {
                "name": "relay-a",
                "external_ip": "10.24.127.254",
                "internal_ip": "10.24.21.5",
            },
            format="json",
        )
        assert response.status_code == 201
        assert response.data["enabled"] is True
        assert response.data["status"] == "down"  # no heartbeat yet

    def test_registering_the_same_name_updates_the_existing_row(
        self, make_api_client, node
    ):
        client = make_api_client("add_relaynode")
        response = client.post(
            "/relaynodes/nodes/",
            {
                "name": node.name,
                "external_ip": node.external_ip,
                "internal_ip": node.internal_ip,
                "version": "0.2.0",
            },
            format="json",
        )
        assert response.status_code == 200  # not 201: no new row was created
        assert response.data["id"] == node.id
        assert RelayNode.objects.count() == 1
        node.refresh_from_db()
        assert node.version == "0.2.0"


# --- Heartbeat -------------------------------------------------------------


class TestHeartbeat:
    def test_requires_permission(self, make_api_client, node):
        client = make_api_client()
        response = client.patch(
            f"/relaynodes/nodes/{node.id}/heartbeat/", {}, format="json"
        )
        assert response.status_code == 403

    def test_sets_last_heartbeat_and_status(self, make_api_client, node):
        assert node.status == "down"
        client = make_api_client("change_relaynode")

        response = client.patch(
            f"/relaynodes/nodes/{node.id}/heartbeat/",
            {"active_connections": 12, "version": "0.1.1"},
            format="json",
        )

        assert response.status_code == 200
        node.refresh_from_db()
        assert node.last_heartbeat is not None
        assert node.active_connections == 12
        assert node.version == "0.1.1"
        assert node.status == "healthy"

    def test_cannot_change_enabled_or_name(self, make_api_client, node):
        client = make_api_client("change_relaynode")

        response = client.patch(
            f"/relaynodes/nodes/{node.id}/heartbeat/",
            {"enabled": False, "name": "renamed", "active_connections": 5},
            format="json",
        )

        assert response.status_code == 200
        node.refresh_from_db()
        assert node.enabled is True
        assert node.name == "relay-datacenter-b"
        assert node.active_connections == 5  # the allowed field still applied


# --- Status derivation -------------------------------------------------------


class TestStatus:
    def test_down_with_no_heartbeat(self, node):
        assert node.status == "down"

    def test_healthy_right_after_a_heartbeat(self, node):
        from django.utils import timezone

        node.last_heartbeat = timezone.now()
        node.save(update_fields=["last_heartbeat"])
        assert node.status == "healthy"

    def test_down_after_three_missed_intervals(self, node):
        import datetime

        from django.utils import timezone

        node.heartbeat_interval_seconds = 60
        node.last_heartbeat = timezone.now() - datetime.timedelta(seconds=181)
        node.save(update_fields=["heartbeat_interval_seconds", "last_heartbeat"])
        assert node.status == "down"

    def test_degraded_between_one_and_three_missed_intervals(self, node):
        import datetime

        from django.utils import timezone

        node.heartbeat_interval_seconds = 60
        node.last_heartbeat = timezone.now() - datetime.timedelta(seconds=90)
        node.save(update_fields=["heartbeat_interval_seconds", "last_heartbeat"])
        assert node.status == "degraded"


# --- Admin control (enable/disable, config) ---------------------------------


class TestAdminControl:
    def test_disable(self, make_api_client, node):
        client = make_api_client("change_relaynode")
        response = client.patch(
            f"/relaynodes/nodes/{node.id}/", {"enabled": False}, format="json"
        )
        assert response.status_code == 200
        node.refresh_from_db()
        assert node.enabled is False

    def test_config_reflects_admin_changes(self, make_api_client, node):
        node.allowed_source_subnets = ["10.24.127.0/24"]
        node.enabled = False
        node.save(update_fields=["allowed_source_subnets", "enabled"])

        client = make_api_client("view_relaynode")
        response = client.get(f"/relaynodes/nodes/{node.id}/config/")

        assert response.status_code == 200
        assert response.data == {
            "enabled": False,
            "allowed_source_subnets": ["10.24.127.0/24"],
            "heartbeat_interval_seconds": node.heartbeat_interval_seconds,
        }

    def test_list_requires_permission(self, make_api_client, node):
        client = make_api_client()
        response = client.get("/relaynodes/nodes/")
        assert response.status_code == 403

    def test_list(self, make_api_client, node):
        client = make_api_client("view_relaynode")
        response = client.get("/relaynodes/nodes/")
        assert response.status_code == 200
        assert response.data[0]["name"] == node.name
