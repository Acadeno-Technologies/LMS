"""
Zero-dependency Django Storage backend for Supabase Storage (REST API).

Automatically activates when both `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
environment variables are set. Uses a public bucket (default: `lms-media`) so
uploaded student resumes, syllabus PDFs, and trainer avatars persist permanently
across Render redeploys and restarts.
"""

import json
import mimetypes
import os
import posixpath
import urllib.error
import urllib.parse
import urllib.request
import uuid

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.utils.deconstruct import deconstructible


@deconstructible
class SupabaseStorage(Storage):
    def __init__(self, supabase_url=None, service_key=None, bucket=None, timeout=20):
        raw_url = supabase_url if supabase_url is not None else getattr(settings, 'SUPABASE_URL', '')
        self.supabase_url = (raw_url or '').rstrip('/')
        self.service_key = (
            service_key
            if service_key is not None
            else getattr(settings, 'SUPABASE_SERVICE_ROLE_KEY', '')
        )
        self.bucket = (
            bucket
            if bucket is not None
            else getattr(settings, 'SUPABASE_STORAGE_BUCKET', 'lms-media')
        )
        self.timeout = timeout

    def _normalize_name(self, name):
        clean = (name or '').replace('\\', '/').lstrip('/')
        # Prevent path traversal
        normalized = posixpath.normpath(clean)
        if normalized in ('.', '') or normalized.startswith('../') or normalized == '..':
            raise ValueError(f"Invalid storage path: {name!r}")
        return normalized

    def _quote_path(self, name):
        return urllib.parse.quote(name, safe='/')

    def _object_url(self, name):
        return f"{self.supabase_url}/storage/v1/object/{self.bucket}/{self._quote_path(name)}"

    def _auth_headers(self, content_type=None):
        headers = {
            'Authorization': f'Bearer {self.service_key}',
            'apikey': self.service_key,
        }
        if content_type:
            headers['Content-Type'] = content_type
        return headers

    def get_available_name(self, name, max_length=None):
        normalized = self._normalize_name(name)
        dir_name, base_name = posixpath.split(normalized)
        stem, ext = os.path.splitext(base_name)
        # Sanitize filename to avoid weird URL characters
        safe_stem = ''.join(ch if ch.isalnum() or ch in ('-', '_') else '_' for ch in stem).strip('_') or 'file'
        unique_base = f"{safe_stem}_{uuid.uuid4().hex[:8]}{ext.lower()}"
        candidate = f"{dir_name}/{unique_base}" if dir_name else unique_base
        if max_length and len(candidate) > max_length:
            allowed_stem = max(4, max_length - len(dir_name) - len(ext) - 10)
            unique_base = f"{safe_stem[:allowed_stem]}_{uuid.uuid4().hex[:8]}{ext.lower()}"
            candidate = f"{dir_name}/{unique_base}" if dir_name else unique_base
        return candidate

    def _save(self, name, content):
        normalized = self._normalize_name(name)
        content.seek(0)
        data = content.read()
        content_type = (
            getattr(content, 'content_type', None)
            or mimetypes.guess_type(normalized)[0]
            or 'application/octet-stream'
        )
        headers = self._auth_headers(content_type=content_type)
        headers['x-upsert'] = 'true'

        req = urllib.request.Request(
            self._object_url(normalized),
            data=data,
            headers=headers,
            method='POST',
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout):
                pass
        except urllib.error.HTTPError as exc:
            body = exc.read().decode('utf-8', errors='replace')
            raise RuntimeError(
                f"Supabase Storage upload failed ({exc.code}): {body}"
            ) from exc
        return normalized

    def _open(self, name, mode='rb'):
        normalized = self._normalize_name(name)
        req = urllib.request.Request(self.url(normalized), method='GET')
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            return ContentFile(resp.read(), name=normalized)

    def exists(self, name):
        normalized = self._normalize_name(name)
        req = urllib.request.Request(self.url(normalized), method='HEAD')
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return 200 <= resp.status < 300
        except urllib.error.HTTPError:
            return False

    def delete(self, name):
        if not name:
            return
        try:
            normalized = self._normalize_name(name)
        except ValueError:
            return
        payload = json.dumps({'prefixes': [normalized]}).encode('utf-8')
        req = urllib.request.Request(
            f"{self.supabase_url}/storage/v1/object/{self.bucket}",
            data=payload,
            headers=self._auth_headers(content_type='application/json'),
            method='DELETE',
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout):
                pass
        except Exception:
            # Never block record deletion if the remote file is already missing
            pass

    def url(self, name):
        normalized = self._normalize_name(name)
        return f"{self.supabase_url}/storage/v1/object/public/{self.bucket}/{self._quote_path(normalized)}"

    def size(self, name):
        normalized = self._normalize_name(name)
        req = urllib.request.Request(self.url(normalized), method='HEAD')
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            length = resp.headers.get('Content-Length')
            return int(length) if length and length.isdigit() else 0
