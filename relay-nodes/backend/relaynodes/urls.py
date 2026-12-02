# Wires the API above to /relaynodes/nodes/ once the extension is enabled
# (see ocsinventory_backend/urls.py, which mounts this file on django_app).

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import RelayNodeViewSet

router = DefaultRouter()
router.register(r"nodes", RelayNodeViewSet, basename="relaynode")

urlpatterns = [
    path("", include(router.urls)),
]
