"""Cargo Tracker Backend API Tests
Covers: auth flow, colis CRUD, groupages, notifications, stats.
"""
import uuid
import requests


# ========= Health =========
def test_root_alive(api_url):
    r = requests.get(f"{api_url}/")
    assert r.status_code == 200
    body = r.json()
    assert body.get("ok") is True


# ========= Auth =========
class TestAuth:
    def test_login_demo_success(self, session, api_url):
        r = session.post(f"{api_url}/auth/login", json={"email": "jean@cargo.cm", "password": "demo123"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert "access" in data and "refresh" in data
        assert "user" in data
        u = data["user"]
        assert u["email"] == "jean@cargo.cm"
        assert u.get("client_code") == "CM00124"
        assert "password_hash" not in u
        assert "_id" not in u

    def test_login_wrong_password(self, session, api_url):
        r = session.post(f"{api_url}/auth/login", json={"email": "jean@cargo.cm", "password": "wrongpw"})
        assert r.status_code == 401

    def test_login_unknown_email(self, session, api_url):
        r = session.post(f"{api_url}/auth/login", json={"email": "nobody@nowhere.cm", "password": "x"})
        assert r.status_code == 401

    def test_register_new_user(self, session, api_url):
        email = f"TEST_{uuid.uuid4().hex[:8]}@cargo.cm"
        body = {
            "full_name": "Test User",
            "email": email,
            "phone": "+237600000000",
            "password": "Pass1234!",
            "city": "Yaounde",
            "preferred_language": "en",
        }
        r = session.post(f"{api_url}/auth/register", json=body)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "access" in data and "refresh" in data
        u = data["user"]
        assert u["email"] == email.lower()
        assert "password_hash" not in u
        assert "_id" not in u
        assert u.get("client_code", "").startswith("CM")

        # duplicate registration must fail
        r2 = session.post(f"{api_url}/auth/register", json=body)
        assert r2.status_code == 400

    def test_me_no_token(self, api_url):
        r = requests.get(f"{api_url}/auth/me")
        assert r.status_code == 401

    def test_me_invalid_token(self, api_url):
        r = requests.get(f"{api_url}/auth/me", headers={"Authorization": "Bearer foo.bar.baz"})
        assert r.status_code == 401

    def test_me_with_token(self, api_url, auth_headers):
        r = requests.get(f"{api_url}/auth/me", headers=auth_headers)
        assert r.status_code == 200
        u = r.json()
        assert u["email"] == "jean@cargo.cm"
        assert "password_hash" not in u
        assert "_id" not in u

    def test_update_me(self, api_url, auth_headers):
        new_city = f"TEST_City_{uuid.uuid4().hex[:4]}"
        r = requests.put(f"{api_url}/auth/me", headers=auth_headers, json={"city": new_city})
        assert r.status_code == 200
        assert r.json()["city"] == new_city
        # verify by GET
        g = requests.get(f"{api_url}/auth/me", headers=auth_headers)
        assert g.status_code == 200
        assert g.json()["city"] == new_city
        # restore
        requests.put(f"{api_url}/auth/me", headers=auth_headers, json={"city": "Douala"})

    def test_forgot_password_known(self, session, api_url):
        r = session.post(f"{api_url}/auth/forgot-password", json={"email": "jean@cargo.cm"})
        assert r.status_code == 200
        b = r.json()
        assert b["ok"] is True
        assert b.get("dev_code") and len(b["dev_code"]) == 6

    def test_forgot_password_unknown(self, session, api_url):
        r = session.post(f"{api_url}/auth/forgot-password", json={"email": "ghost@nope.cm"})
        assert r.status_code == 200
        assert r.json()["ok"] is True

    def test_verify_otp_invalid(self, session, api_url):
        # ensure a code exists, then check invalid one
        session.post(f"{api_url}/auth/forgot-password", json={"email": "jean@cargo.cm"})
        r = session.post(f"{api_url}/auth/verify-otp", json={"email": "jean@cargo.cm", "code": "000000"})
        assert r.status_code == 400

    def test_reset_password_full_flow(self, session, api_url):
        # Use a fresh test user to avoid disrupting demo
        email = f"TEST_reset_{uuid.uuid4().hex[:8]}@cargo.cm"
        reg = session.post(f"{api_url}/auth/register", json={
            "full_name": "Reset User", "email": email, "phone": "+237600",
            "password": "Old1234!", "city": "Douala", "preferred_language": "fr",
        })
        assert reg.status_code == 200
        # forgot
        f = session.post(f"{api_url}/auth/forgot-password", json={"email": email})
        code = f.json()["dev_code"]
        assert code
        # verify
        v = session.post(f"{api_url}/auth/verify-otp", json={"email": email, "code": code})
        assert v.status_code == 200
        # reset
        rs = session.post(f"{api_url}/auth/reset-password", json={"email": email, "code": code, "new_password": "New9876!"})
        assert rs.status_code == 200
        # old password fails
        bad = session.post(f"{api_url}/auth/login", json={"email": email, "password": "Old1234!"})
        assert bad.status_code == 401
        # new password works
        ok = session.post(f"{api_url}/auth/login", json={"email": email, "password": "New9876!"})
        assert ok.status_code == 200
        # code now used → reset again should fail
        again = session.post(f"{api_url}/auth/reset-password", json={"email": email, "code": code, "new_password": "Other!"})
        assert again.status_code == 400


# ========= Colis =========
class TestColis:
    def test_list_colis_seeded(self, api_url, auth_headers):
        r = requests.get(f"{api_url}/colis", headers=auth_headers)
        assert r.status_code == 200, r.text
        items = r.json()
        assert isinstance(items, list)
        assert len(items) >= 5
        sample = items[0]
        for k in ("id", "tracking_number", "status", "transport_mode", "timeline", "user_id"):
            assert k in sample, f"missing key {k}"
        assert "_id" not in sample
        assert sample["tracking_number"].startswith(("AIR-", "SEA-"))
        # timeline structure
        assert isinstance(sample["timeline"], list)
        steps = sample["timeline"]
        assert any(s["status"] == "current" or s["status"] == "done" for s in steps)

    def test_list_colis_unauth(self, api_url):
        r = requests.get(f"{api_url}/colis")
        assert r.status_code == 401

    def test_get_colis_detail(self, api_url, auth_headers):
        listed = requests.get(f"{api_url}/colis", headers=auth_headers).json()
        cid = listed[0]["id"]
        r = requests.get(f"{api_url}/colis/{cid}", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        assert body["id"] == cid
        assert "_id" not in body

    def test_get_colis_not_found(self, api_url, auth_headers):
        r = requests.get(f"{api_url}/colis/{uuid.uuid4()}", headers=auth_headers)
        assert r.status_code == 404

    def test_create_colis_and_persist(self, api_url, auth_headers):
        body = {
            "description": "TEST_pkg",
            "category": "electronics",
            "transport_mode": "air",
            "weight_real": 1.0,
            "weight_volumetric": 1.5,
            "dimensions": {"l": 10, "w": 10, "h": 10},
            "declared_value": 100,
            "currency": "USD",
            "supplier_name": "TEST_SUPP",
            "platform": "Alibaba",
            "order_ref": "TEST_ORD",
            "insurance_enabled": True,
        }
        r = requests.post(f"{api_url}/colis", headers=auth_headers, json=body)
        assert r.status_code == 200, r.text
        doc = r.json()
        assert doc["description"] == "TEST_pkg"
        assert doc["status"] == "pending_reception"
        # tracking format AIR-CMxxxxx-xxxxx-yy
        tn = doc["tracking_number"]
        parts = tn.split("-")
        assert parts[0] == "AIR"
        assert parts[1].startswith("CM")
        assert len(parts) == 4 and len(parts[3]) == 2
        assert isinstance(doc["timeline"], list) and len(doc["timeline"]) == 9
        assert "_id" not in doc

        # GET back
        g = requests.get(f"{api_url}/colis/{doc['id']}", headers=auth_headers)
        assert g.status_code == 200
        assert g.json()["tracking_number"] == tn


# ========= Groupages =========
class TestGroupages:
    def test_list_groupages(self, api_url, auth_headers):
        r = requests.get(f"{api_url}/groupages", headers=auth_headers)
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        assert len(items) >= 2
        modes = {g["mode"] for g in items}
        assert "sea" in modes and "air" in modes
        for g in items:
            assert "_id" not in g
            for k in ("id", "container_number", "mode", "departure_date", "estimated_arrival", "status"):
                assert k in g

    def test_groupages_unauth(self, api_url):
        r = requests.get(f"{api_url}/groupages")
        assert r.status_code == 401

    def test_next_groupage_info(self, api_url, auth_headers):
        r = requests.get(f"{api_url}/groupages/next/info", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        assert "sea" in body and "air" in body
        # at least air should be loading per seed; sea is in_transit so may be None
        assert body["air"] is not None
        assert body["air"]["mode"] == "air"


# ========= Notifications =========
class TestNotifications:
    def test_list_notifications(self, api_url, auth_headers):
        r = requests.get(f"{api_url}/notifications", headers=auth_headers)
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        assert len(items) >= 10
        for n in items[:3]:
            assert "_id" not in n
            for k in ("id", "type", "tracking_number", "read", "created_at"):
                assert k in n

    def test_mark_one_read(self, api_url, auth_headers):
        items = requests.get(f"{api_url}/notifications", headers=auth_headers).json()
        target = next((n for n in items if not n["read"]), None)
        if not target:
            return  # nothing unread
        r = requests.post(f"{api_url}/notifications/{target['id']}/read", headers=auth_headers)
        assert r.status_code == 200
        # verify
        again = requests.get(f"{api_url}/notifications", headers=auth_headers).json()
        match = next((n for n in again if n["id"] == target["id"]), None)
        assert match and match["read"] is True

    def test_mark_all_read(self, api_url, auth_headers):
        r = requests.post(f"{api_url}/notifications/read-all", headers=auth_headers)
        assert r.status_code == 200
        items = requests.get(f"{api_url}/notifications", headers=auth_headers).json()
        assert all(n["read"] is True for n in items)


# ========= Stats =========
class TestStats:
    def test_kpi(self, api_url, auth_headers):
        r = requests.get(f"{api_url}/stats/kpi", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        for k in ("pending", "warehouse", "transit", "delivered"):
            assert k in body and isinstance(body[k], int)
        # seed: received(1) → pending=1; quoted(1)+grouped(1)=2 warehouse;
        # in_transit(1) → transit=1; delivered(1) → delivered=1
        assert body["pending"] >= 1
        assert body["warehouse"] >= 2
        assert body["transit"] >= 1
        assert body["delivered"] >= 1

    def test_kpi_unauth(self, api_url):
        r = requests.get(f"{api_url}/stats/kpi")
        assert r.status_code == 401
