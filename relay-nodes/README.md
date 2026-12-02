# Relay Nodes

Backend-only extension for [OCS Relay](https://github.com/leaoereno/OCSInventory-Relay), the TCP-passthrough service that lets agents and the SNMP Scanner on an isolated subnet reach this backend through a single firewall rule instead of opening the whole subnet.

This extension is phase 2 of the OCS Relay spec: registration, heartbeat and remote enable/disable for relay instances, with no involvement in the actual data plane (the relay forwards TCP connections directly to the backend; this extension only tracks which relays exist and whether they are healthy).

## What it does

- A relay registers itself on startup (`POST /relaynodes/nodes/`), idempotently by name — a relay restarting or reinstalled on the same host updates its existing row instead of failing on a duplicate name, the same way the SNMP Scanner registers itself today.
- A relay reports in periodically (`PATCH /relaynodes/nodes/{id}/heartbeat/`) with its active connection count and version. The server's own clock stamps `last_heartbeat`; a relay's clock is never trusted for this.
- `status` (`healthy` / `degraded` / `down`) is derived from how long ago the last heartbeat was, against `heartbeat_interval_seconds` and the thresholds in `config.json` — never stored, so a relay that silently stops heartbeating is correctly reported as down without any periodic job having to notice and write that down.
- An admin can disable a relay (`PATCH /relaynodes/nodes/{id}/ {"enabled": false}`) without touching the host; the relay picks this up by polling `GET /relaynodes/nodes/{id}/config/` and stops accepting new connections (draining existing ones), per its own spec.
- A relay's own heartbeat can never flip `enabled`, rename itself, or change its own allowlist — only a user with `change_relaynode` through the ordinary resource endpoint can.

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

- No frontend admin page yet (phase 4 of the spec) — use the API directly or the Django admin in the meantime.
- Enabling/disabling a relay from the console takes effect on that relay's next `config` poll, not instantly.
