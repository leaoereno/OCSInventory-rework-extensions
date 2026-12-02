# Relay Nodes

Extension for [OCS Relay](https://github.com/leaoereno/OCSInventory-Relay), the TCP-passthrough service that lets agents and the SNMP Scanner on an isolated subnet reach this backend through a single firewall rule instead of opening the whole subnet.

This extension is phases 2 and 4 of the OCS Relay spec: registration, heartbeat and remote enable/disable for relay instances (backend), plus the admin page that lists them (frontend) — with no involvement in the actual data plane (the relay forwards TCP connections directly to the backend; this extension only tracks which relays exist and whether they are healthy).

## What it does

- A relay registers itself on startup (`POST /relaynodes/nodes/`), idempotently by name — a relay restarting or reinstalled on the same host updates its existing row instead of failing on a duplicate name, the same way the SNMP Scanner registers itself today.
- A relay reports in periodically (`PATCH /relaynodes/nodes/{id}/heartbeat/`) with its active connection count and version. The server's own clock stamps `last_heartbeat`; a relay's clock is never trusted for this.
- `status` (`healthy` / `degraded` / `down`) is derived from how long ago the last heartbeat was, against `heartbeat_interval_seconds` and the thresholds in `config.json` — never stored, so a relay that silently stops heartbeating is correctly reported as down without any periodic job having to notice and write that down.
- An admin can disable a relay (`PATCH /relaynodes/nodes/{id}/ {"enabled": false}`) without touching the host; the relay picks this up by polling `GET /relaynodes/nodes/{id}/config/` and stops accepting new connections (draining existing ones), per its own spec.
- A relay's own heartbeat can never flip `enabled`, rename itself, or change its own allowlist — only a user with `change_relaynode` through the ordinary resource endpoint can.
- An admin page (**Configurations > OCS Relays**) lists every relay with its derived status, and lets an admin edit `site`/`enabled`/`allowed_source_subnets` or delete a row — gated by the ordinary `relaynodes_view_relaynode`/`change_relaynode`/`delete_relaynode` permissions, reusing the core `Datatable` and permission-check conventions every other extension page follows.

## Requirements

- OCS Inventory 3.0 backend (Server-Backend-Rework), with this folder's `backend/relaynodes/` copied or symlinked into its `extensions/` directory.
- A dedicated OCS user for each relay instance, granted `add_relaynode` and `change_relaynode` (and `view_relaynode` if it also polls `/config/`) — never broader permissions, so a compromised relay cannot touch inventory data.

## Installation

```bash
# From the backend's root:
cp -r /path/to/relay-nodes/backend/relaynodes extensions/relaynodes
python manage.py extensions install relaynodes --enable
```

See the backend's `extension` app (`python manage.py extensions --help`) for the full lifecycle: `list`, `enable`/`disable`, `uninstall`, `check-migrations`.

```bash
# From the frontend's root:
cp -r /path/to/relay-nodes/frontend/relaynodes public/extensions/relaynodes
```

Then enable "OCS Relay Nodes" from the Extensions page (`/configurations/extensions`) if not already enabled, and refresh. The page appears under **Configurations > OCS Relays**.

## API

| Method | Route | Caller | Purpose |
| --- | --- | --- | --- |
| POST | `/relaynodes/nodes/` | relay | Self-registration (idempotent by `name`) |
| PATCH | `/relaynodes/nodes/{id}/heartbeat/` | relay | Periodic heartbeat (`active_connections`, `version`) |
| GET | `/relaynodes/nodes/{id}/config/` | relay | Pull `enabled`, `allowed_source_subnets`, `heartbeat_interval_seconds` |
| GET | `/relaynodes/nodes/` | admin console | List relays and their derived `status` |
| PATCH | `/relaynodes/nodes/{id}/` | admin console | Edit `site`, `enabled`, `allowed_source_subnets`, etc. |

All of it sits behind the backend's own `django-rest-knox` authentication, the same as every other resource.

## Known limitations

- Enabling/disabling a relay from the console takes effect on that relay's next `config` poll, not instantly.
- A relay row is created by the relay itself registering; the admin page can edit or delete one but never create one.

## Structure

### Backend

Deploy to `ocsinventory-backend/extensions/`.

```
backend/
└── relaynodes/
    ├── apps.py
    ├── models.py                     # RelayNode + derived status
    ├── serializer.py
    ├── views.py                      # RelayNodeViewSet (create, heartbeat, config)
    ├── urls.py
    ├── extension.json
    ├── config.json                   # heartbeat_degraded_after_missed, heartbeat_down_after_missed
    └── migrations/
```

### Frontend

Deploy to `ocsinventory-frontend/public/extensions/`.

```
frontend/
└── relaynodes/
    ├── plugin.js                     # Entry point: route, menu entry, i18n
    ├── components/
    │   ├── RelayNodesPage.js         # Admin page: list + status
    │   └── RelayNodeModal.js         # Edit modal (site, enabled, allowed_source_subnets)
    └── locales/
        ├── en.json
        └── fr.json
```
