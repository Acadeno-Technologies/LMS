from django.contrib import admin
from django.urls import path, include, re_path
from django.views.generic import TemplateView
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularSwaggerView,
    SpectacularRedocView,
)

urlpatterns = [
    # Django Admin
    path('admin/', admin.site.urls),

    # OpenAPI Schema & Swagger Interactive Documentation
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('swagger/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui-alias'),
    path('api/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),

    # Backend REST API & JWT Endpoints by App
    path('api/admin/', include('admin_portal.urls')),
    path('api/', include('accounts.urls')),
    path('api/', include('trainers.urls')),
    path('api/', include('students.urls')),
    path('api/', include('attendance.urls')),
    path('api/', include('notifications.urls')),

    # React Frontend Single Page Application (SPA) Catch-All (excluding /api/ and /admin/)
    re_path(r'^(?!api/|admin/|swagger/|static/|media/).*$', TemplateView.as_view(template_name='index.html')),
]
