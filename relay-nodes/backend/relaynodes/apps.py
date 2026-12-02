# This extension has nothing to hook into the automation engine or any
# other core registry (unlike sampleextension/activedirectory) - it only
# adds its own model and REST API, so ready() needs no special setup.

from django.apps import AppConfig


class RelaynodesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "extensions.relaynodes"
    verbose_name = "OCS Relay Nodes"
