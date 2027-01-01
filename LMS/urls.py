from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.http import JsonResponse
from django.urls import path, include, re_path
from django.views.decorators.cache import never_cache
from django.views.generic import TemplateView
from django.views.static import serve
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
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
else:
    urlpatterns += [
        re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
    ]

FRONTEND_DIST = settings.BASE_DIR / 'frontend' / 'dist'

if (FRONTEND_DIST / 'index.html').exists():
    urlpatterns += [
        # Serve built Vite assets and root public files (needed when running under Daphne/ASGI)
        re_path(r'^assets/(?P<path>.*)$', serve, {'document_root': FRONTEND_DIST / 'assets'}),
        re_path(r'^(?P<path>(?:acadeno-logo\.png|favicon\.svg|icons\.svg))$', serve, {'document_root': FRONTEND_DIST}),
        # React Frontend Single Page Application (SPA) Catch-All (excluding /api/, /admin/, /assets/, /media/)
        re_path(r'^(?!api/|admin/|swagger/|static/|assets/|media/).*$', never_cache(TemplateView.as_view(template_name='index.html'))),
    ]
else:
    urlpatterns += [
        path('', lambda request: JsonResponse({'status': 'ok', 'service': 'Acadeno LMS API', 'docs': '/api/docs/'})),
    ]
