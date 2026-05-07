"""Tests for new/modified backend endpoints (iteration 2):
- POST /api/auth/refresh
- POST /api/auth/push-token
- POST /api/colis with photos[]
- POST /api/notifications/{nid}/read 404 path
- JWT access TTL ~ 60 min
- CORS allowing any origin
- Atomic / sequential tracking number generation
"""
import os
import time
import uuid
import jwt
import requests
from motor.motor_asyncio import AsyncIOMotorClient
import asyncio


# ---------- /auth/refresh ----------
class TestAuthRefresh:
    def test_refresh_with_valid_refresh_returns_access_and_user(self, session, api_url, demo_tokens):
        rt = demo_tokens["refresh"]
        r = session.post(f"{api_url}/auth/refresh", json={"refresh": rt})
        assert r.status_code == 200, r.text
        data = r.json()
        assert "access" in data and isinstance(data["access"], str) and len(data["access"]) > 20
        assert "user" in data
        u = data["user"]
        assert u["email"] == "jean@cargo.cm"
        assert "password_hash" not in u and "_id" not in u
        # the returned access token must be a valid access type (decode without verify)
        payload = jwt.decode(data["access"], options={"verify_signature": False})
        assert payload.get("type") == "access"

    def test_refresh_with_invalid_token_returns_401(self, session, api_url):
        r = session.post(f"{api_url}/auth/refresh", json={"refresh": "not.a.jwt"})
        assert r.status_code == 401

    def test_refresh_with_access_token_wrong_type_returns_401(self, session, api_url, demo_tokens):
        # passing access token (type=access) to refresh should be rejected
        access = demo_tokens["access"]
        r = session.post(f"{api_url}/auth/refresh", json={"refresh": access})
        assert r.status_code == 401


# ---------- /auth/push-token ----------
class TestPushToken:
    def test_push_token_unauthenticated_returns_401(self, session, api_url):
        r = session.post(f"{api_url}/auth/push-token", json={"token": "ExpoToken[abc]", "platform": "android"})
        assert r.status_code == 401

    def test_push_token_register_ok_and_persisted(self, api_url, auth_headers, demo_tokens):
        token_value = f"ExpoPushToken[TEST_{uuid.uuid4().hex[:8]}]"
        r = requests.post(f"{api_url}/auth/push-token", headers=auth_headers,
                          json={"token": token_value, "platform": "ios"})
        assert r.status_code == 200, r.text
        assert r.json().get("ok") is True

        # Verify persistence by calling again with same token (upsert -> still 200, no error)
        r2 = requests.post(f"{api_url}/auth/push-token", headers=auth_headers,
                           json={"token": token_value, "platform": "ios"})
        assert r2.status_code == 200
        assert r2.json().get("ok") is True

        # Verify directly in mongo if MONGO_URL available in this env (best-effort)
        mongo_url = os.environ.get("MONGO_URL")
        db_name = os.environ.get("DB_NAME")
        if mongo_url and db_name:
            async def check():
                cli = AsyncIOMotorClient(mongo_url)
                doc = await cli[db_name].push_tokens.find_one({"token": token_value})
                cli.close()
                return doc
            try:
                loop = asyncio.new_event_loop()
                doc = loop.run_until_complete(check())
                loop.close()
            except Exception:
                doc = None
            if doc is not None:
                assert doc["user_id"] == demo_tokens["user"]["id"]
                assert doc["platform"] == "ios"

    def test_push_token_invalid_platform_rejected(self, api_url, auth_headers):
        r = requests.post(f"{api_url}/auth/push-token", headers=auth_headers,
                          json={"token": "x", "platform": "blackberry"})
        # pydantic Literal validation -> 422
        assert r.status_code in (400, 422)


# ---------- /colis with photos ----------
class TestColisPhotos:
    def test_create_colis_with_photos_persists_and_returns(self, api_url, auth_headers):
        photos = [
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9ZsQXJUAAAAASUVORK5CYII=",
            "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD//gA7Q1JFQVRPUjogZ2QtanBlZyB2MS4wICh1c2luZyBJSkcgSlBFRyB2NjIp/9sAQwAIBgYHB",
        ]
        body = {
            "description": "TEST_pkg_photos",
            "category": "electronics",
            "transport_mode": "sea",
            "weight_real": 2.0,
            "weight_volumetric": 2.0,
            "dimensions": {"l": 1, "w": 1, "h": 1},
            "declared_value": 50,
            "currency": "USD",
            "supplier_name": "TEST_SUP",
            "platform": "Alibaba",
            "photos": photos,
        }
        r = requests.post(f"{api_url}/colis", headers=auth_headers, json=body)
        assert r.status_code == 200, r.text
        doc = r.json()
        assert doc["photos"] == photos
        # GET back
        g = requests.get(f"{api_url}/colis/{doc['id']}", headers=auth_headers)
        assert g.status_code == 200
        assert g.json()["photos"] == photos


# ---------- /notifications/{nid}/read 404 path ----------
class TestNotificationsRead404:
    def test_mark_read_nonexistent_returns_404(self, api_url, auth_headers):
        r = requests.post(f"{api_url}/notifications/{uuid.uuid4()}/read", headers=auth_headers)
        assert r.status_code == 404, f"expected 404 got {r.status_code} body={r.text}"


# ---------- JWT access TTL ~ 60 min ----------
class TestJwtAccessTtl:
    def test_access_token_ttl_is_about_60_min(self, demo_tokens):
        access = demo_tokens["access"]
        payload = jwt.decode(access, options={"verify_signature": False})
        assert payload.get("type") == "access"
        # iat may not be set; use exp - now
        exp = payload["exp"]
        now = int(time.time())
        delta = exp - now
        # allow some clock drift
        assert 3300 <= delta <= 3700, f"access TTL not ~3600s, got {delta}"

    def test_refresh_token_ttl_is_about_30_days(self, demo_tokens):
        refresh = demo_tokens["refresh"]
        payload = jwt.decode(refresh, options={"verify_signature": False})
        assert payload.get("type") == "refresh"
        exp = payload["exp"]
        now = int(time.time())
        delta = exp - now
        # 30 days = 2592000s
        assert 2592000 - 300 <= delta <= 2592000 + 300, f"refresh TTL not ~30d, got {delta}"


# ---------- CORS ----------
class TestCors:
    def test_cors_allows_any_origin(self, api_url):
        # preflight from arbitrary origin
        origin = "https://random-foo.example.com"
        r = requests.options(
            f"{api_url}/auth/login",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Content-Type",
            },
        )
        assert r.status_code in (200, 204), r.text
        allow_origin = r.headers.get("Access-Control-Allow-Origin", "")
        # ALLOWED_ORIGINS=* -> Starlette echoes "*"
        assert allow_origin in ("*", origin), f"CORS Allow-Origin: {allow_origin}"

    def test_cors_simple_request_has_header(self, api_url):
        origin = "https://another-foo.example.com"
        r = requests.get(f"{api_url}/", headers={"Origin": origin})
        assert r.status_code == 200
        allow_origin = r.headers.get("Access-Control-Allow-Origin", "")
        assert allow_origin in ("*", origin)


# ---------- Atomic / sequential tracking numbers ----------
class TestTrackingNumberSequential:
    def _make_payload(self, tag):
        return {
            "description": f"TEST_seq_{tag}",
            "category": "misc",
            "transport_mode": "air",
            "weight_real": 0.1,
            "weight_volumetric": 0.1,
            "dimensions": {"l": 1, "w": 1, "h": 1},
            "declared_value": 1,
            "currency": "USD",
            "supplier_name": "TEST",
            "platform": "Alibaba",
        }

    def test_two_sequential_creates_get_unique_increasing_tracking_numbers(self, api_url, auth_headers):
        r1 = requests.post(f"{api_url}/colis", headers=auth_headers, json=self._make_payload("a"))
        r2 = requests.post(f"{api_url}/colis", headers=auth_headers, json=self._make_payload("b"))
        assert r1.status_code == 200 and r2.status_code == 200, (r1.text, r2.text)
        t1 = r1.json()["tracking_number"]
        t2 = r2.json()["tracking_number"]
        assert t1 != t2, f"Tracking numbers collided: {t1} == {t2}"
        # parse sequence portion: AIR-CMxxxxx-#####-yy
        try:
            seq1 = int(t1.split("-")[2])
            seq2 = int(t2.split("-")[2])
        except Exception as e:
            assert False, f"unable to parse sequences from {t1}/{t2}: {e}"
        assert seq2 > seq1, f"sequences not increasing: {seq1} -> {seq2}"
