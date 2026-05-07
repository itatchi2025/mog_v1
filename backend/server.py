from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import logging
import uuid
import bcrypt
import jwt
import secrets
import random
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# ----- Setup -----
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALG = "HS256"

app = FastAPI(title="Cargo Tracker API")
api = APIRouter(prefix="/api")
auth_scheme = HTTPBearer(auto_error=False)

# ----- Helpers -----
def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()

def verify_password(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False

def create_token(user_id: str, ttype: str = "access") -> str:
    delta = timedelta(minutes=60) if ttype == "access" else timedelta(days=30)
    payload = {"sub": user_id, "type": ttype, "exp": datetime.now(timezone.utc) + delta}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

async def get_current_user(creds: Optional[HTTPAuthorizationCredentials] = Depends(auth_scheme)) -> dict:
    if not creds:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALG])
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(401, "User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")

# ----- Models -----
class RegisterIn(BaseModel):
    full_name: str
    email: EmailStr
    phone: str
    password: str
    city: str
    preferred_language: Literal["fr", "en", "zh"] = "fr"

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class ForgotIn(BaseModel):
    email: EmailStr

class VerifyOtpIn(BaseModel):
    email: EmailStr
    code: str

class ResetIn(BaseModel):
    email: EmailStr
    code: str
    new_password: str

class UpdateProfileIn(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    city: Optional[str] = None
    default_delivery_address: Optional[str] = None
    preferred_language: Optional[Literal["fr", "en", "zh"]] = None
    avatar_url: Optional[str] = None

class RefreshIn(BaseModel):
    refresh: str

class PushTokenIn(BaseModel):
    token: str
    platform: Literal["ios", "android", "web"] = "android"

class ColisIn(BaseModel):
    description: str
    category: str
    transport_mode: Literal["air", "sea"]
    weight_real: float = 0.0
    weight_volumetric: float = 0.0
    dimensions: dict = Field(default_factory=lambda: {"l": 0, "w": 0, "h": 0})
    declared_value: float = 0
    currency: Literal["CNY", "USD"] = "CNY"
    supplier_name: str
    platform: str
    order_ref: Optional[str] = ""
    insurance_enabled: bool = False
    delivery_address: Optional[str] = ""
    instructions: Optional[str] = ""
    invoice_base64: Optional[str] = None
    photos: Optional[List[str]] = None

# ----- Auth Endpoints -----
@api.post("/auth/register")
async def register(body: RegisterIn):
    email = body.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already registered")
    user_id = str(uuid.uuid4())
    # Generate client code: CM + 5 digits
    count = await db.users.count_documents({})
    client_code = f"CM{(count + 124):05d}"
    user_doc = {
        "id": user_id,
        "full_name": body.full_name,
        "email": email,
        "phone": body.phone,
        "city": body.city,
        "client_code": client_code,
        "password_hash": hash_password(body.password),
        "default_delivery_address": "",
        "preferred_language": body.preferred_language,
        "avatar_url": None,
        "created_at": now_iso(),
    }
    await db.users.insert_one(user_doc)
    user_doc.pop("password_hash", None)
    user_doc.pop("_id", None)
    access = create_token(user_id, "access")
    refresh = create_token(user_id, "refresh")
    return {"access": access, "refresh": refresh, "user": user_doc}

@api.post("/auth/login")
async def login(body: LoginIn):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(401, "Invalid credentials")
    access = create_token(user["id"], "access")
    refresh = create_token(user["id"], "refresh")
    user.pop("_id", None)
    user.pop("password_hash", None)
    return {"access": access, "refresh": refresh, "user": user}

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user

@api.post("/auth/forgot-password")
async def forgot(body: ForgotIn):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email})
    # Always return success for privacy. Generate code anyway.
    code = f"{random.randint(100000, 999999)}"
    if user:
        await db.password_resets.update_one(
            {"email": email},
            {"$set": {"code": code, "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat(), "used": False}},
            upsert=True,
        )
        logger.info(f"[OTP] {email} -> {code}")
    return {"ok": True, "dev_code": code if user else None}

@api.post("/auth/verify-otp")
async def verify_otp(body: VerifyOtpIn):
    email = body.email.lower().strip()
    rec = await db.password_resets.find_one({"email": email})
    if not rec or rec.get("code") != body.code or rec.get("used"):
        raise HTTPException(400, "Invalid code")
    return {"ok": True}

@api.post("/auth/reset-password")
async def reset_password(body: ResetIn):
    email = body.email.lower().strip()
    rec = await db.password_resets.find_one({"email": email})
    if not rec or rec.get("code") != body.code or rec.get("used"):
        raise HTTPException(400, "Invalid code")
    await db.users.update_one({"email": email}, {"$set": {"password_hash": hash_password(body.new_password)}})
    await db.password_resets.update_one({"email": email}, {"$set": {"used": True}})
    return {"ok": True}

@api.put("/auth/me")
async def update_me(body: UpdateProfileIn, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if updates:
        await db.users.update_one({"id": user["id"]}, {"$set": updates})
    fresh = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    return fresh

@api.post("/auth/refresh")
async def refresh_token(body: RefreshIn):
    try:
        payload = jwt.decode(body.refresh, JWT_SECRET, algorithms=[JWT_ALG])
        if payload.get("type") != "refresh":
            raise HTTPException(401, "Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(401, "User not found")
        return {"access": create_token(user["id"], "access"), "user": user}
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Refresh token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid refresh token")

@api.post("/auth/push-token")
async def register_push_token(body: PushTokenIn, user: dict = Depends(get_current_user)):
    await db.push_tokens.update_one(
        {"user_id": user["id"], "token": body.token},
        {"$set": {"user_id": user["id"], "token": body.token, "platform": body.platform, "updated_at": now_iso()}},
        upsert=True,
    )
    return {"ok": True}

# ----- Colis Endpoints -----
TIMELINE_ORDER = ["pending_reception", "received", "quoted", "grouped", "loading", "departed", "in_transit", "arrived", "delivered"]

def build_timeline(status: str, created_at: str) -> List[dict]:
    cur_idx = TIMELINE_ORDER.index(status) if status in TIMELINE_ORDER else 0
    steps = []
    for i, s in enumerate(TIMELINE_ORDER):
        if i < cur_idx:
            steps.append({"step": s, "completed_at": created_at, "status": "done"})
        elif i == cur_idx:
            steps.append({"step": s, "completed_at": created_at, "status": "current"})
        else:
            steps.append({"step": s, "completed_at": None, "status": "pending"})
    return steps

@api.get("/colis")
async def list_colis(user: dict = Depends(get_current_user)):
    items = await db.colis.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return items

@api.get("/colis/{cid}")
async def get_colis(cid: str, user: dict = Depends(get_current_user)):
    item = await db.colis.find_one({"id": cid, "user_id": user["id"]}, {"_id": 0})
    if not item:
        raise HTTPException(404, "Not found")
    return item

@api.post("/colis")
async def create_colis(body: ColisIn, user: dict = Depends(get_current_user)):
    cid = str(uuid.uuid4())
    # Atomic counter for tracking number (concurrency-safe)
    counter = await db.counters.find_one_and_update(
        {"_id": "colis_seq"},
        {"$inc": {"value": 1}},
        upsert=True,
        return_document=True,
    )
    seq = (counter or {}).get("value", 1) + 346  # start near 347 like seed
    prefix = "AIR" if body.transport_mode == "air" else "SEA"
    year = datetime.now(timezone.utc).year % 100
    tracking_number = f"{prefix}-{user['client_code']}-{seq:05d}-{year:02d}"
    now = now_iso()
    doc = {
        "id": cid,
        "user_id": user["id"],
        "tracking_number": tracking_number,
        "description": body.description,
        "category": body.category,
        "status": "pending_reception",
        "transport_mode": body.transport_mode,
        "photos": body.photos or [],
        "weight_real": body.weight_real,
        "weight_volumetric": body.weight_volumetric,
        "dimensions": body.dimensions,
        "declared_value": body.declared_value,
        "currency": body.currency,
        "supplier_name": body.supplier_name,
        "platform": body.platform,
        "order_ref": body.order_ref or "",
        "insurance_enabled": body.insurance_enabled,
        "delivery_address": body.delivery_address or "",
        "instructions": body.instructions or "",
        "invoice_base64": body.invoice_base64,
        "groupage_id": None,
        "container_number": None,
        "estimated_arrival": None,
        "timeline": build_timeline("pending_reception", now),
        "devis_url": None,
        "facture_url": None,
        "created_at": now,
    }
    await db.colis.insert_one(doc)
    doc.pop("_id", None)
    return doc

# ----- Groupages -----
@api.get("/groupages")
async def list_groupages(user: dict = Depends(get_current_user)):
    # Get user colis ids
    colis_ids = [c["id"] async for c in db.colis.find({"user_id": user["id"]}, {"id": 1})]
    items = await db.groupages.find({}, {"_id": 0}).sort("departure_date", -1).to_list(100)
    # Filter to those that contain at least one of user's colis OR show all (for visibility)
    return items

@api.get("/groupages/{gid}")
async def get_groupage(gid: str, user: dict = Depends(get_current_user)):
    item = await db.groupages.find_one({"id": gid}, {"_id": 0})
    if not item:
        raise HTTPException(404, "Not found")
    return item

@api.get("/groupages/next/info")
async def next_groupage(user: dict = Depends(get_current_user)):
    sea = await db.groupages.find_one({"mode": "sea", "status": {"$in": ["loading", "departed"]}}, {"_id": 0}, sort=[("departure_date", 1)])
    air = await db.groupages.find_one({"mode": "air", "status": {"$in": ["loading", "departed"]}}, {"_id": 0}, sort=[("departure_date", 1)])
    return {"sea": sea, "air": air}

# ----- Notifications -----
@api.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    items = await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return items

@api.post("/notifications/{nid}/read")
async def mark_read(nid: str, user: dict = Depends(get_current_user)):
    res = await db.notifications.update_one({"id": nid, "user_id": user["id"]}, {"$set": {"read": True}})
    if res.matched_count == 0:
        raise HTTPException(404, "Notification not found")
    return {"ok": True}

@api.post("/notifications/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"]}, {"$set": {"read": True}})
    return {"ok": True}

# ----- Stats -----
@api.get("/stats/kpi")
async def kpi(user: dict = Depends(get_current_user)):
    pipeline = [
        {"$match": {"user_id": user["id"]}},
        {"$group": {"_id": "$status", "count": {"$sum": 1}}},
    ]
    counts = {doc["_id"]: doc["count"] async for doc in db.colis.aggregate(pipeline)}
    pending = counts.get("pending_reception", 0) + counts.get("received", 0)
    warehouse = counts.get("quoted", 0) + counts.get("grouped", 0)
    transit = counts.get("loading", 0) + counts.get("departed", 0) + counts.get("in_transit", 0) + counts.get("arrived", 0)
    delivered = counts.get("delivered", 0)
    return {"pending": pending, "warehouse": warehouse, "transit": transit, "delivered": delivered}

@api.get("/")
async def root():
    return {"app": "Cargo Tracker API", "ok": True}

app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("ALLOWED_ORIGINS", "*").split(","),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ----- Startup: indexes + seed -----
async def seed_data():
    # ensure indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.colis.create_index("id", unique=True)
    await db.colis.create_index("user_id")
    await db.colis.create_index("tracking_number", unique=True)
    await db.groupages.create_index("id", unique=True)
    await db.notifications.create_index("user_id")

    # Initialize colis counter to existing count for backwards compat
    existing = await db.colis.count_documents({})
    cur = await db.counters.find_one({"_id": "colis_seq"})
    if not cur or cur.get("value", 0) < existing:
        await db.counters.update_one(
            {"_id": "colis_seq"},
            {"$set": {"value": existing}},
            upsert=True,
        )

    # demo user
    demo_email = "jean@cargo.cm"
    demo_user = await db.users.find_one({"email": demo_email})
    if not demo_user:
        uid = str(uuid.uuid4())
        await db.users.insert_one({
            "id": uid,
            "full_name": "Jean Fotso",
            "email": demo_email,
            "phone": "+237699123456",
            "city": "Douala",
            "client_code": "CM00124",
            "password_hash": hash_password("demo123"),
            "default_delivery_address": "Akwa, Rue Joss, Douala",
            "preferred_language": "fr",
            "avatar_url": None,
            "created_at": now_iso(),
        })
        demo_user = await db.users.find_one({"email": demo_email})

    uid = demo_user["id"]
    code = demo_user["client_code"]

    # Seed groupages if empty
    if await db.groupages.count_documents({}) == 0:
        g_sea = {
            "id": str(uuid.uuid4()),
            "container_number": "MSCU-7382910",
            "mode": "sea",
            "departure_date": (datetime.now(timezone.utc) - timedelta(days=12)).isoformat(),
            "estimated_arrival": (datetime.now(timezone.utc) + timedelta(days=18)).isoformat(),
            "status": "in_transit",
            "colis_ids": [],
            "origin_port": "Guangzhou",
            "destination_port": "Douala",
        }
        g_air = {
            "id": str(uuid.uuid4()),
            "container_number": "AWB-998732",
            "mode": "air",
            "departure_date": (datetime.now(timezone.utc) + timedelta(days=4)).isoformat(),
            "estimated_arrival": (datetime.now(timezone.utc) + timedelta(days=10)).isoformat(),
            "status": "loading",
            "colis_ids": [],
            "origin_port": "Shenzhen",
            "destination_port": "Douala",
        }
        await db.groupages.insert_many([g_sea, g_air])
        groupages = [g_sea, g_air]
    else:
        groupages = await db.groupages.find({}, {"_id": 0}).to_list(10)

    g_sea = next((g for g in groupages if g["mode"] == "sea"), None)
    g_air = next((g for g in groupages if g["mode"] == "air"), None)

    # Seed 5 packages for demo user if none
    if await db.colis.count_documents({"user_id": uid}) == 0:
        seed_colis = [
            {"desc": "Sneakers Nike Air", "cat": "shoes", "status": "received", "mode": "air", "supp": "Guangzhou Shoes Co.", "plat": "Alibaba", "wr": 4.5, "wv": 6.0, "val": 1200, "cur": "CNY"},
            {"desc": "Smartphone accessories", "cat": "electronics", "status": "quoted", "mode": "air", "supp": "Shenzhen Tech Ltd", "plat": "1688", "wr": 2.1, "wv": 3.0, "val": 800, "cur": "CNY"},
            {"desc": "Clothing batch", "cat": "clothing", "status": "grouped", "mode": "sea", "supp": "Hangzhou Garments", "plat": "Taobao", "wr": 22.0, "wv": 30.0, "val": 4500, "cur": "CNY"},
            {"desc": "LED lighting fixtures", "cat": "construction", "status": "in_transit", "mode": "sea", "supp": "Foshan Lighting", "plat": "Alibaba", "wr": 45.0, "wv": 60.0, "val": 8000, "cur": "CNY"},
            {"desc": "Children toys", "cat": "toys", "status": "delivered", "mode": "sea", "supp": "Yiwu Toys Group", "plat": "Alibaba", "wr": 18.0, "wv": 25.0, "val": 2300, "cur": "CNY"},
        ]
        for i, sc in enumerate(seed_colis):
            cid = str(uuid.uuid4())
            now = (datetime.now(timezone.utc) - timedelta(days=20 - i*3)).isoformat()
            prefix = "AIR" if sc["mode"] == "air" else "SEA"
            year = datetime.now(timezone.utc).year % 100
            tracking = f"{prefix}-{code}-{(347 + i):05d}-{year:02d}"
            groupage_ref = None
            container = None
            eta = None
            if sc["status"] in ["grouped", "in_transit"]:
                g = g_sea if sc["mode"] == "sea" else g_air
                if g:
                    groupage_ref = g["id"]
                    container = g["container_number"]
                    eta = g["estimated_arrival"]
            doc = {
                "id": cid,
                "user_id": uid,
                "tracking_number": tracking,
                "description": sc["desc"],
                "category": sc["cat"],
                "status": sc["status"],
                "transport_mode": sc["mode"],
                "photos": [],
                "weight_real": sc["wr"],
                "weight_volumetric": sc["wv"],
                "dimensions": {"l": 40, "w": 30, "h": 25},
                "declared_value": sc["val"],
                "currency": sc["cur"],
                "supplier_name": sc["supp"],
                "platform": sc["plat"],
                "order_ref": f"ORD-{1000+i}",
                "insurance_enabled": i % 2 == 0,
                "delivery_address": "Akwa, Rue Joss, Douala",
                "instructions": "",
                "invoice_base64": None,
                "groupage_id": groupage_ref,
                "container_number": container,
                "estimated_arrival": eta,
                "timeline": build_timeline(sc["status"], now),
                "devis_url": None,
                "facture_url": None,
                "created_at": now,
            }
            await db.colis.insert_one(doc)

    # Seed notifications
    if await db.notifications.count_documents({"user_id": uid}) == 0:
        sample_colis = await db.colis.find({"user_id": uid}, {"_id": 0}).to_list(10)
        types = ["received", "quoted", "grouped", "departed", "arrived", "delivered", "received", "quoted", "grouped", "delivered"]
        for i, t in enumerate(types):
            c = sample_colis[i % len(sample_colis)] if sample_colis else None
            await db.notifications.insert_one({
                "id": str(uuid.uuid4()),
                "user_id": uid,
                "type": t,
                "tracking_number": c["tracking_number"] if c else "AIR-CM00124-00347-25",
                "message_key": f"notifications.{t}",
                "read": i >= 4,
                "created_at": (datetime.now(timezone.utc) - timedelta(hours=i*5)).isoformat(),
                "colis_id": c["id"] if c else None,
            })

    # write test credentials
    try:
        os.makedirs("/app/memory", exist_ok=True)
        with open("/app/memory/test_credentials.md", "w") as f:
            f.write(f"""# Test Credentials

## Demo User (importer)
- Email: jean@cargo.cm
- Password: demo123
- Client Code: CM00124

## Auth Endpoints
- POST /api/auth/register
- POST /api/auth/login
- GET  /api/auth/me
- PUT  /api/auth/me
- POST /api/auth/forgot-password
- POST /api/auth/verify-otp
- POST /api/auth/reset-password
""")
    except Exception as e:
        logger.warning(f"creds write failed: {e}")

@app.on_event("startup")
async def on_startup():
    try:
        await seed_data()
        logger.info("Seed data OK")
    except Exception as e:
        logger.exception(f"Seed failed: {e}")

@app.on_event("shutdown")
async def on_shutdown():
    client.close()
