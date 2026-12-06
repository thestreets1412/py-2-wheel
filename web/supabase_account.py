"""Server-side Supabase OAuth and requests made on behalf of a user."""
import base64
import hashlib
import os
import time
from dataclasses import dataclass
from urllib.parse import urlencode, urlsplit
from uuid import UUID

import requests


class RevisionBudgetError(Exception):
    pass


class SourceRevisionConflict(Exception):
    """A submission ID already belongs to a different revision."""


@dataclass(frozen=True)
class SupabaseAccount:
    url: str
    key: str
    providers: tuple[str, ...]

    @classmethod
    def from_env(cls, supported):
        url = os.getenv("SUPABASE_URL", "").rstrip("/")
        key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
        if not url and not key:
            return None
        parsed = urlsplit(url)
        if (parsed.scheme != "https" or not parsed.hostname or parsed.username
                or parsed.path or parsed.query or parsed.fragment or not key):
            raise ValueError("Set SUPABASE_URL to the HTTPS project origin and set SUPABASE_PUBLISHABLE_KEY")
        providers = tuple(dict.fromkeys(
            item.strip() for item in os.getenv("SUPABASE_AUTH_PROVIDERS", "github").split(",")
            if item.strip()
        ))
        if not providers or any(provider not in supported for provider in providers):
            raise ValueError("SUPABASE_AUTH_PROVIDERS must contain google, github or both")
        return cls(url, key, providers)

    def authorize_url(self, provider, callback, verifier):
        digest = hashlib.sha256(verifier.encode()).digest()
        challenge = base64.urlsafe_b64encode(digest).decode().rstrip("=")
        query = urlencode(dict(provider=provider, redirect_to=callback,
                               code_challenge=challenge, code_challenge_method="s256"))
        return f"{self.url}/auth/v1/authorize?{query}"

    def tokens(self, grant, **data):
        response = requests.post(f"{self.url}/auth/v1/token", params={"grant_type": grant},
                                 headers={"apikey": self.key}, json=data, timeout=10,
                                 allow_redirects=False)
        response.raise_for_status()
        if response.status_code != 200:
            raise ValueError("Unexpected Supabase response")
        payload = response.json()
        user = payload["user"]
        account = str(UUID(user["id"]))
        metadata = user.get("user_metadata") or {}
        label = metadata.get("full_name") or metadata.get("user_name") or user.get("email") or "Supabase"
        access, refresh = payload["access_token"], payload["refresh_token"]
        expires = int(payload["expires_in"])
        if not access or not refresh or expires <= 0:
            raise ValueError("Incomplete Supabase session")
        return account, str(label), access, refresh, time.time() + expires

    def reserve_build(self, access_token, submission_id):
        response = requests.post(f"{self.url}/rest/v1/rpc/reserve_daily_build",
                                 headers={"apikey": self.key, "Authorization": f"Bearer {access_token}"},
                                 json={"submission": str(UUID(submission_id))}, timeout=8, allow_redirects=False)
        response.raise_for_status()
        allowed = response.json()
        if response.status_code != 200 or type(allowed) is not bool:
            raise ValueError("Invalid quota response")
        return allowed

    def logout(self, access_token):
        response = requests.post(f"{self.url}/auth/v1/logout", params={"scope": "local"},
                                 headers={"apikey": self.key, "Authorization": f"Bearer {access_token}"},
                                 timeout=5, allow_redirects=False)
        response.raise_for_status()

    def _revisions_request(self, method, access_token, **kwargs):
        return requests.request(method, f"{self.url}/rest/v1/source_revisions",
                                headers={"apikey": self.key, "Authorization": f"Bearer {access_token}",
                                         **kwargs.pop("headers", {})},
                                timeout=10, allow_redirects=False, **kwargs)

    def _read_revisions(self, access_token, **params):
        response = self._revisions_request("GET", access_token, params=params)
        response.raise_for_status()
        rows = response.json()
        if response.status_code != 200 or not isinstance(rows, list):
            raise ValueError("Unexpected Supabase lookup response")
        return rows

    def list_sources(self, access_token, owner_id, language, offset, limit):
        filters = {"language": f"eq.{language}"} if language is not None else {}
        return self._read_revisions(
            access_token, owner_id=f"eq.{owner_id}", **filters,
            select="submission_id,model_name,module_name,language,library_set,wheel_version,created_at",
            order="created_at.desc,submission_id.desc", offset=offset, limit=limit,
        )

    def get_source(self, access_token, owner_id, submission_id, fields):
        rows = self._read_revisions(access_token, owner_id=f"eq.{owner_id}",
                                    submission_id=f"eq.{UUID(submission_id)}", select=fields)
        return rows[0] if rows else None

    def delete_source(self, access_token, owner_id, submission_id):
        response = self._revisions_request(
            "DELETE", access_token, headers={"Prefer": "return=representation"},
            params={"owner_id": f"eq.{owner_id}", "submission_id": f"eq.{UUID(submission_id)}",
                    "select": "submission_id"},
        )
        response.raise_for_status()
        rows = response.json()
        if response.status_code != 200 or not isinstance(rows, list):
            raise ValueError("Unexpected Supabase delete response")
        return bool(rows)

    def save_source(self, access_token, owner_id, submission_id, model_name, module_name, language,
                    source_code, library_set_id, wheel_version="0.1.0"):
        payload = dict(owner_id=owner_id, submission_id=str(UUID(submission_id)), model_name=model_name,
                       module_name=module_name, language=language, source_code=source_code, library_set=library_set_id, wheel_version=wheel_version)
        response = self._revisions_request("POST", access_token, json=payload)
        if response.status_code == 201:
            return
        if response.status_code in (409, 429):
            message = response.json().get("message")
            if message in ("revision_rate_limit", "revision_storage_full"):
                raise RevisionBudgetError(message)
        if response.status_code != 409 or response.json().get("code") != "23505":
            response.raise_for_status()
            raise ValueError("Unexpected Supabase insert response")
        fields = ("model_name", "module_name", "language", "source_code", "library_set", "wheel_version")
        existing = self.get_source(access_token, owner_id, submission_id, ",".join(fields))
        if existing is None:
            raise ValueError("Saved revision could not be confirmed")
        if existing != {field: payload[field] for field in fields}:
            raise SourceRevisionConflict
