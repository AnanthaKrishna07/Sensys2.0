import os
import logging
from datetime import datetime, timezone
from bson.objectid import ObjectId
from pymongo import ASCENDING, MongoClient
from pymongo.errors import PyMongoError
from werkzeug.security import generate_password_hash, check_password_hash

# Configure logging parameters
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

class DatabaseHandler:
    """
    Handles all MongoDB CRUD infrastructure transactions for SENSYS.
    Decoupling operations keeps Flask runtime orchestration clear.
    """

    def __init__(self):
        # Fallback parameters ensure stable local integration runs
        mongo_uri = os.getenv("MONGO_URI", "mongodb://localhost:27017/")
        db_name = os.getenv("MONGO_DB_NAME", "sensys_db")

        try:
            self.client = MongoClient(mongo_uri)
            self.db = self.client[db_name]
            
            # Map Collection Targets
            self.posts_collection = self.db["posts"]
            self.users_collection = self.db["users"]

            # Maintain uniqueness constraints and baseline templates
            self._create_indexes()
            self._seed_admin()
            logger.info("SENSYS: Database handler pipeline initialized successfully.")

        except PyMongoError as e:
            logger.error(f"Database infrastructure connection error: {e}")

    # =========================================================
    # SETUP & INDEXING
    # =========================================================
    def _create_indexes(self):
        try:
            self.users_collection.create_index([("username", ASCENDING)], unique=True)
            self.users_collection.create_index([("email", ASCENDING)], unique=True)
            self.posts_collection.create_index([("created_at", ASCENDING)])
            logger.info("⚡ Database lookup indexes verified.")
        except PyMongoError as e:
            logger.error(f"Lookup index constraint application failure: {e}")

    def _seed_admin(self):
        admin_username = os.getenv("SENSYS_ADMIN_USER", "24mp2281")
        admin_password = os.getenv("SENSYS_ADMIN_PASS", "ChangeMe123!")

        if self.users_collection.find_one({"username": admin_username}):
            return

        hashed_password = generate_password_hash(admin_password)
        self.users_collection.insert_one({
            "username": admin_username,
            "password": hashed_password,
            "role": "admin",
            "email": "admin@sensys.local",
            "created_at": datetime.now(timezone.utc)
        })
        logger.info(f"Master Admin identity framework '{admin_username}' provisioned.")

    # =========================================================
    # POST OPERATIONS
    # =========================================================
    def insert_post(self, post_data):
        try:
            post_data.update({
                "created_at": datetime.now(timezone.utc),
                "likes": post_data.get("likes", 0),
                "comments": post_data.get("comments", [])
            })
            result = self.posts_collection.insert_one(post_data)
            return str(result.inserted_id)
        except PyMongoError as e:
            logger.error(f"Inference document cache append failure: {e}")
            return None

    def fetch_posts(self):
        try:
            posts = list(self.posts_collection.find({}).sort("created_at", -1))
            for post in posts:
                post["_id"] = str(post["_id"])
            return posts
        except PyMongoError as e:
            logger.error(f"Metadata feed retrieval fault: {e}")
            return []

    def delete_post(self, post_id):
        """
        Retrieves the post document before removal to ensure media files 
        can be unlinked safely without orphan disk allocation.
        """
        try:
            post = self.posts_collection.find_one({"_id": ObjectId(post_id)})
            if not post:
                return None
                
            self.posts_collection.delete_one({"_id": ObjectId(post_id)})
            return post
        except Exception as e:
            logger.error(f"Purge transaction failure on node execution: {e}")
            return None

    def like_post(self, post_id):
        try:
            result = self.posts_collection.update_one(
                {"_id": ObjectId(post_id)},
                {"$inc": {"likes": 1}}
            )
            return result.modified_count > 0
        except Exception as e:
            logger.error(f"Engagement update modification dropped: {e}")
            return False

    def add_comment(self, post_id, comment_data):
        try:
            result = self.posts_collection.update_one(
                {"_id": ObjectId(post_id)},
                {"$push": {"comments": comment_data}}
            )
            return result.modified_count > 0
        except Exception as e:
            logger.error(f"Comment append array operation failed: {e}")
            return False

    # =========================================================
    # USER OPERATIONS
    # =========================================================
    def create_user(self, username, password, email, role="user"):
        try:
            if self.users_collection.find_one({"username": username}):
                return {"status": "error", "message": "Username taken"}
            if self.users_collection.find_one({"email": email}):
                return {"status": "error", "message": "Email already registered"}
            
            hashed_password = generate_password_hash(password)
            self.users_collection.insert_one({
                "username": username,
                "password": hashed_password,
                "email": email,
                "role": role,
                "created_at": datetime.now(timezone.utc)
            })
            return {"status": "success"}
        except PyMongoError as e:
            logger.error(f"Registration persistence transaction fault: {e}")
            return {"status": "error", "message": "Registration failed"}

    def authenticate_user(self, username_or_email, password):
        try:
            user = self.users_collection.find_one({
                "$or": [{"username": username_or_email}, {"email": username_or_email}]
            })
            if user and check_password_hash(user["password"], password):
                return {"status": "success", "username": user["username"], "role": user.get("role", "user")}
            return {"status": "error", "message": "Invalid credentials"}
        except Exception as e:
            logger.error(f"Identity assertion routing fault: {e}")
            return {"status": "error", "message": "Login transaction failure"}

    def close_connection(self):
        self.client.close()
        logger.info("🔌 Database connection closed.")