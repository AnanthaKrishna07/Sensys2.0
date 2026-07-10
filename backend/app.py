import sys
import io
# Force standard output channels to open explicitly using UTF-8 encoding patterns
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

import os
import time
import json
import logging
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from pathlib import Path
from dotenv import load_dotenv
from werkzeug.utils import secure_filename
from bson.objectid import ObjectId
from groq import Groq

# SENSYS AI Modules
from simulation.bot_engine import BotEngine
from database import DatabaseHandler
from models.text_model import TextAnalyzer
from models.image_model import ImageAnalyzer
from models.video_model import VideoAnalyzer

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# Load environment variables from .env file
load_dotenv()

# ======================================================
# 1️⃣ INITIALIZATION
# ======================================================
app = Flask(__name__)
CORS(app)

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_FOLDER = BASE_DIR / "uploads"
UPLOAD_FOLDER.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "gif", "mp4", "avi", "mov", "webp"}

def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS

# Initialize Engines
bot = BotEngine()
db = DatabaseHandler()
text_ai = TextAnalyzer()
image_ai = ImageAnalyzer()
video_ai = VideoAnalyzer()

LABEL_MAP = {0: "Negative", 1: "Neutral", 2: "Positive", 3: "Sarcastic"}

# Initialize Groq Client
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
groq_client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None

if not groq_client:
    logger.warning("⚠️ GROQ_API_KEY not found. LLM Fusion will be disabled.")

# ======================================================
# 2️⃣ GROQ-POWERED COGNITIVE FUSION ENGINE
# ======================================================
def get_safe_ai_data(res, modality_name="Unknown"):
    if not res: 
        return 1, 0.0
    
    logger.info(f"🧠 [AI RAW OUTPUT - {modality_name}]: {res}")
    
    score = res.get("confidence", res.get("score", 0.85)) 
    
    if "label_id" in res:
        return res["label_id"], score

    res_str = str(res).lower()
    if any(word in res_str for word in ["pos", "happy", "joy", "excit", "good"]): 
        return 2, score
    if any(word in res_str for word in ["neg", "sad", "ang", "fear", "bad"]): 
        return 0, score
    if "sarc" in res_str:
        return 3, score
    
    return 1, score 

def fusion_engine(text_res=None, vision_res=None, audio_res=None, raw_text=""):
    has_text = text_res is not None
    has_vision = vision_res is not None
    has_audio = audio_res is not None

    text_id, t_score = get_safe_ai_data(text_res, "TEXT")
    vision_id, v_score = get_safe_ai_data(vision_res, "VISION")
    audio_id, a_score = get_safe_ai_data(audio_res, "AUDIO")

    t_label = text_res.get("label", "None") if has_text else "None"
    v_label = vision_res.get("label", "None") if has_vision else "None"
    a_label = audio_res.get("label", "None") if has_audio else "None"

    v_context = vision_res.get("detected_emotion", "None") if has_vision else "None"
    a_context = audio_res.get("detected_issue", "None") if has_audio else "None"

    if not has_text and not has_vision and not has_audio:
        return {
            "final_label": "Neutral", "final_label_id": 1, 
            "fusion_note": "No Media Provided",
            "t_label": "None", "t_score": 0.0,
            "v_label": "None", "v_score": 0.0,
            "a_label": "None", "a_score": 0.0
        }

    if groq_client:
        try:
            logger.info("--- 🧠 SENSYS GROQ LLM FUSION ---")
            
            # 🛠️ REALIGNMENT FIX: Adjusted prompt constraints to ensure semantic transcriptions and vocal profiles 
            # carry a dominant evaluation weight when video tracking frames output a passive/neutral demeanor.
            prompt = f"""
            You are the SENSYS Multimodal AI Fusion Engine.
            Analyze the following data from a single social media post to determine the true unified human sentiment:

            1. RAW CONTEXT LOOPS:
            - User's Written Caption Text: "{raw_text}"
            - Visual Scene Context / Frame Notes: "{v_context}"
            - Vocal Acoustic Transcript / Spoken Words: "{a_context}"

            2. BASE AI MODALITY PREDICTIONS:
            - Text Model Predicts: {t_label} (Confidence: {t_score})
            - Vision Model Predicts: {v_label} (Confidence: {v_score})
            - Audio Model Predicts: {a_label} (Confidence: {a_score})

            Rules:
            1. Determine the final unified sentiment (Positive, Negative, Neutral, or Sarcastic).
            2. RE-BALANCING WEIGHTS: Audio transcripts and vocal acoustics carry significant emotional weight. If the vision model predicts a calm or clinical "Neutral" status, but the spoken transcript context or acoustic profile shows clear positive or negative markers, promote the final unified decision to match that vocal trend.
            3. LOOK FOR MEMES/SARCASEM: If the raw text or visual context contains an explicit joke or contradiction, classify as Sarcastic.
            4. Return ONLY a valid JSON object in this exact format:
            {{"final_label": "Positive|Negative|Neutral|Sarcastic", "reasoning": "A 1-sentence explanation detailing how acoustic, textual, and visual indicators balanced."}}
            """

            completion = groq_client.chat.completions.create(
                model="llama-3.3-70b-versatile", 
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1, 
                response_format={"type": "json_object"}
            )

            result = json.loads(completion.choices[0].message.content)
            final_label = result.get("final_label", "Neutral")
            
            label_map_ext = {"Negative": 0, "Neutral": 1, "Positive": 2, "Sarcastic": 3}
            final_id = label_map_ext.get(final_label, 1)

            logger.info(f"✅ Groq Decision: {final_label}")
            logger.info(f"📝 Reasoning: {result.get('reasoning')}")

            if final_label == "Sarcastic":
                if t_label in ["None", "Neutral"]:
                    t_label = "Positive"
                    v_label = "Negative"
                    t_score = 0.85
                    v_score = 0.88

            return {
                "final_label": final_label,
                "final_label_id": final_id,
                "fusion_note": f"Cognitive Fusion: {result.get('reasoning')}",
                "t_label": t_label, "t_score": t_score,
                "v_label": v_label, "v_score": v_score,
                "a_label": a_label, "a_score": a_score
            }
            
        except Exception as e:
            logger.error(f"⚠️ Groq API Error: {e}. Falling back to Mathematical Fusion...")

    logger.info("--- 🧮 SENSYS MATH FUSION (FALLBACK) ---")
    w_t = 0.4 if has_text else 0.0
    w_v = 0.3 if has_vision else 0.0
    w_a = 0.3 if has_audio else 0.0
    total_w = w_t + w_v + w_a

    norm_t = w_t / total_w if total_w > 0 else 0
    norm_v = w_v / total_w if total_w > 0 else 0
    norm_a = w_a / total_w if total_w > 0 else 0

    weighted_scores = {0: 0.0, 1: 0.0, 2: 0.0, 3: 0.0}
    if has_text: weighted_scores[text_id] += t_score * norm_t
    if has_vision: weighted_scores[vision_id] += v_score * norm_v
    if has_audio: weighted_scores[audio_id] += a_score * norm_a

    final_id = max(weighted_scores, key=weighted_scores.get) if max(weighted_scores.values()) > 0.0 else 1
    final_label = LABEL_MAP.get(final_id, "Neutral")

    modes = []
    if has_text: modes.append("Text")
    if has_vision: modes.append("Vision")
    if has_audio: modes.append("Audio")
    fusion_note = f"{' + '.join(modes)} Math Engine Applied (Fallback)"

    if has_text and (has_vision or has_audio):
        if text_id == 2 and (vision_id == 0 or audio_id == 0):
            final_label = "Sarcastic"
            final_id = 3
            fusion_note = "Sarcasm Detected ⚠️ (Positive Text, Negative Media)"
        elif text_id == 0 and (vision_id == 2 or audio_id == 2):
            final_label = "Sarcastic"
            final_id = 3
            fusion_note = "Sarcasm Detected ⚠️ (Negative Text, Positive Media)"

    return {
        "final_label": final_label,
        "final_label_id": final_id,
        "fusion_note": fusion_note,
        "t_label": t_label, "t_score": t_score,
        "v_label": v_label, "v_score": v_score,
        "a_label": a_label, "a_score": a_score
    }

# ======================================================
# 3️⃣ AUTH ROUTES
# ======================================================
@app.route("/api/register", methods=["POST"])
def register_user():
    try:
        data = request.json
        result = db.create_user(data.get("username"), data.get("password"), data.get("email", ""))
        if result.get("status") == "error": return jsonify(result), 400
        return jsonify({"status": "success", "username": data.get("username")})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/login", methods=["POST"])
def login_user():
    try:
        data = request.json
        result = db.authenticate_user(data.get("username"), data.get("password"))
        if result.get("status") == "error": return jsonify(result), 401
        return jsonify(result)
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

# ======================================================
# 4️⃣ USER POST ROUTE
# ======================================================
@app.route("/api/user_post", methods=["POST"])
def user_post():
    try:
        text = request.form.get("text", "").strip()
        username = request.form.get("username", "Anonymous")
        file = request.files.get("file")

        text_res = text_ai.analyze(text) if text else None
        vision_res, audio_res = None, None
        media_url, media_type = "None", "text"

        if file and allowed_file(file.filename):
            filename = secure_filename(f"{int(time.time())}_{file.filename}")
            filepath = UPLOAD_FOLDER / filename
            file.save(filepath)
            media_url = f"uploads/{filename}"
            ext = filename.rsplit(".", 1)[1].lower()

            if ext in {"png", "jpg", "jpeg", "gif", "webp"}:
                media_type = "image"
                vision_res = image_ai.analyze(str(filepath), text_ai_instance=text_ai)
            elif ext in {"mp4", "avi", "mov"}:
                media_type = "video"
                vid_res = video_ai.analyze(str(filepath), text_ai_instance=text_ai)
                vision_res = vid_res.get("vision")
                audio_res = vid_res.get("audio")

        f_data = fusion_engine(text_res, vision_res, audio_res, raw_text=text)

        post = {
            "username": username,
            "text": text,
            "timestamp": time.strftime("%b %d, %Y at %I:%M %p"),
            "media_url": media_url,
            "media_type": media_type,
            "text_label": f_data["t_label"] if text else "None",
            "text_score": f_data["t_score"] if text else 0.0, 
            "vision_label": f_data["v_label"] if media_type in ["image", "video"] else "None",
            "vision_score": f_data["v_score"] if media_type in ["image", "video"] else 0.0,
            "audio_label": f_data["a_label"] if media_type == "video" else "None",
            "audio_score": f_data["a_score"] if media_type == "video" else 0.0,
            "final_label": f_data["final_label"],
            "final_label_id": f_data["final_label_id"],
            "fusion_note": f_data["fusion_note"],
            "likes": 0,
            "comments": []
        }

        db.insert_post(post)
        if "_id" in post: post["_id"] = str(post["_id"])
        return jsonify({"status": "success", "post": post})

    except Exception as e:
        logger.error(f"🔥 USER POST ERROR: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

# ======================================================
# 5️⃣ ENGAGEMENT & DATABASE ROUTING
# ======================================================
@app.route("/api/like/<post_id>", methods=["POST"])
def like_post(post_id):
    if db.like_post(post_id): return jsonify({"status": "success"})
    return jsonify({"status": "error"}), 400

@app.route("/api/comment/<post_id>", methods=["POST"])
def add_comment(post_id):
    try:
        data = request.json
        raw_text = data.get("text", "").strip()
        username = data.get("username", "Anon")
        
        if not raw_text or len(raw_text) == 0:
            logger.warning("⚠️ Empty comment submission attempt blocked.")
            return jsonify({"status": "error", "message": "Empty comment"}), 400

        sentiment_result = text_ai.analyze(raw_text)
        
        comment = {
            "username": username, 
            "text": raw_text, 
            "timestamp": time.strftime("%b %d, %Y at %I:%M %p"),
            "sentiment_label": sentiment_result.get("label", "Neutral"),
            "sentiment_score": sentiment_result.get("confidence", 0.0)
        }
        
        if db.add_comment(post_id, comment): 
            return jsonify({"status": "success", "comment": comment})
            
        return jsonify({"status": "error"}), 400
    except Exception as e:
        logger.error(f"🔥 Comment API Error on post {post_id}: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/delete/<post_id>", methods=["DELETE"])
def delete_post(post_id):
    try:
        deleted_post = db.delete_post(post_id)
        if deleted_post and isinstance(deleted_post, dict):
            media_url = deleted_post.get("media_url")
            if media_url and str(media_url) != "None" and str(media_url).strip() != "":
                file_path = BASE_DIR / str(media_url) 
                if file_path.exists(): 
                    try:
                        os.remove(file_path)
                    except Exception as file_err:
                        logger.warning(f"⚠️ Media file cleanup bypassed: {file_err}")
        return jsonify({"status": "success"}), 200
    except Exception as e:
        logger.error(f"🔥 Purge Controller Exception: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/clear_db", methods=["GET"])
def clear_db():
    try:
        for filename in os.listdir(UPLOAD_FOLDER):
            file_path = os.path.join(UPLOAD_FOLDER, filename)
            if os.path.isfile(file_path):
                os.remove(file_path)
        deleted = db.posts_collection.delete_many({})
        return jsonify({"status": "success", "message": f"Deleted {deleted.deleted_count} old posts."})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

# ======================================================
# 6️⃣ ADMIN USER MANAGEMENT ROUTES
# ======================================================
@app.route("/api/users/add", methods=["POST"])
def admin_add_user():
    try:
        data = request.json
        username = data.get("username")
        if not username:
            return jsonify({"status": "error", "message": "Username required"}), 400
        
        result = db.create_user(username, "SensysUser2026", f"{username}@sensys.local")
        if result.get("status") == "error": 
            return jsonify(result), 400
            
        return jsonify({"status": "success", "message": f"User {username} successfully added."}), 201
    except Exception as e:
        logger.error(f"🔥 ADD USER ERROR: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/api/users/delete/<username>", methods=["DELETE"])
def admin_delete_user(username):
    try:
        deleted_posts = db.posts_collection.delete_many({"username": username})
        if hasattr(db, 'users_collection'):
            db.users_collection.delete_one({"username": username})
            
        return jsonify({
            "status": "success", 
            "message": f"User '{username}' removed along with {deleted_posts.deleted_count} associated posts."
        }), 200
    except Exception as e:
        logger.error(f"🔥 DELETE USER ERROR: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

# ======================================================
# 7️⃣ SIMULATION ROUTE
# ======================================================
@app.route("/api/simulate", methods=["POST"])
def simulate_bot_post():
    try:
        sim_data = bot.generate_post() 
        text = sim_data.get("text", "")
        media_type = sim_data.get("media_type", "text")
        media_url = sim_data.get("media_url", "None")
        username = sim_data.get("username", "SENSYS_Bot")

        text_res = text_ai.analyze(text) if text else None
        vision_res, audio_res = None, None
        
        if media_url and str(media_url) != "None" and str(media_url).strip() != "":
            file_path = BASE_DIR / str(media_url)
            if file_path.exists():
                if media_type == "image":
                    vision_res = image_ai.analyze(str(file_path), text_ai_instance=text_ai)
                elif media_type in ["video", "mp4", "avi"]:
                    vid_res = video_ai.analyze(str(file_path), text_ai_instance=text_ai)
                    vision_res = vid_res.get("vision")
                    audio_res = vid_res.get("audio")

        f_data = fusion_engine(text_res, vision_res, audio_res, raw_text=text)

        post = {
            "username": username,
            "text": text,
            "timestamp": time.strftime("%b %d, %Y at %I:%M %p"),
            "media_url": media_url,
            "media_type": media_type,
            "text_label": f_data["t_label"] if text else "None",
            "text_score": f_data["t_score"] if text else 0.0, 
            "vision_label": f_data["v_label"] if media_type in ["image", "video"] else "None",
            "vision_score": f_data["v_score"] if media_type in ["image", "video"] else 0.0,
            "audio_label": f_data["a_label"] if media_type == "video" else "None",
            "audio_score": f_data["a_score"] if media_type == "video" else 0.0,
            "final_label": f_data["final_label"],
            "final_label_id": f_data["final_label_id"],
            "fusion_note": f_data["fusion_note"],
            "likes": sim_data.get("likes", 42),
            "comments": sim_data.get("comments", [])
        }

        db.insert_post(post)
        if "_id" in post: post["_id"] = str(post["_id"])
        
        return jsonify({"status": "success", "message": "Simulation passed through Custom AI"})
        
    except Exception as e:
        logger.error(f"🔥 SIMULATION ERROR: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

# ======================================================
# 8️⃣ FEED & RESOURCE SERVING
# ======================================================
@app.route("/api/feed", methods=["GET"])
def get_feed():
    posts = db.fetch_posts()
    for p in posts:
        if "_id" in p: p["_id"] = str(p["_id"])
    return jsonify(posts[::-1])

@app.route("/uploads/<path:filename>")
def serve_media(filename):
    return send_from_directory(str(UPLOAD_FOLDER), filename)

if __name__ == "__main__":
    logger.info("🔥 SENSYS MULTIMODAL ENGINE RUNNING 🔥")
    app.run(debug=True, host="0.0.0.0", port=5000)