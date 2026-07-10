import os
import warnings
import base64
import io
import json
from PIL import Image
from deepface import DeepFace
from groq import Groq
from dotenv import load_dotenv

# Suppress Hugging Face, TensorFlow, and structural terminal warnings
warnings.filterwarnings("ignore")

# Explicitly ensure environment values match local machine profiles
load_dotenv()

class ImageAnalyzer:
    """
    SENSYS Multimodal Image Emotion Analyzer
    Primary Tier: Local Face Detection via DeepFace
    Fallback Tier: Remote Groq Vision Text OCR Analysis & Sentiment Description
    """

    def __init__(self):
        print("SENSYS: Initializing Image Emotion Engine...")

        # Map labels to structural IDs for timeline synchronization
        self.label_map = {"Negative": 0, "Neutral": 1, "Positive": 2, "Sarcastic": 3}
        self.min_confidence = 0.50

        # Retrieve secret developer token from environment scope safely
        GROQ_API_KEY = os.getenv("GROQ_API_KEY")
        self.groq_client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None
        
        if self.groq_client:
            print("✅ Groq Vision Engine Core Initialized.")
        else:
            print("⚠️ Groq API Key missing from environment. Vision fallback will be disabled.")

    def encode_image(self, image_path):
        """
        Converts an image file safely into a base64 string.
        Strips bad formatting tags and downscales the asset to ensure 
        the data payload size doesn't hit Groq's maximum execution limits.
        """
        try:
            with Image.open(image_path) as img:
                img = img.convert("RGB")
                img.thumbnail((800, 800))
                buffer = io.BytesIO()
                img.save(buffer, format="JPEG", quality=85)
                return base64.b64encode(buffer.getvalue()).decode('utf-8')
        except Exception as e:
            print(f"⚠️ PIL fallback encoder tracking fault: {e}")
            with open(image_path, "rb") as image_file:
                return base64.b64encode(image_file.read()).decode('utf-8')

    def analyze(self, image_path, text_ai_instance=None):
        """
        Main Analysis Entry Route.
        Checks for a human face using DeepFace. If absent or failing, sends the 
        asset straight to the Groq API to run context transcription and scoring.
        """
        if not os.path.exists(image_path) or image_path in [None, "None", ""]:
            return self._neutral_response("invalid_file")

        # --------------------------------------------------
        # 1️⃣ TIER 1: DEEPFACE LOCAL FACE CHECK
        # --------------------------------------------------
        try:
            results = DeepFace.analyze(
                img_path=image_path,
                actions=['emotion'],
                enforce_detection=True, 
                detector_backend='opencv',
                silent=True
            )

            result = results[0] if isinstance(results, list) else results
            emotions = result['emotion']
            dominant_emotion = result['dominant_emotion']
            dominant_confidence = emotions[dominant_emotion] / 100.0

            print("\n--- 👁️ SENSYS VISION DEBUG (DEEPFACE) ---")
            print(f"Face Registered! Dominant Emotion: {dominant_emotion.upper()} ({round(dominant_confidence * 100, 2)}%)")

            if dominant_confidence < self.min_confidence:
                raise ValueError("Confidence too low, routing to Vision OCR.")

            positive_score = emotions.get('happy', 0) / 100.0
            negative_score = (emotions.get('sad', 0) + emotions.get('angry', 0) + 
                              emotions.get('fear', 0) + emotions.get('disgust', 0)) / 100.0
            neutral_score = (emotions.get('neutral', 0) + emotions.get('surprise', 0)) / 100.0

            if positive_score > negative_score and positive_score >= neutral_score:
                label = "Positive"
                final_confidence = positive_score
            elif negative_score > positive_score and negative_score >= neutral_score:
                label = "Negative"
                final_confidence = negative_score
            else:
                label = "Neutral"
                final_confidence = neutral_score

            return {
                "label": label,
                "label_id": self.label_map.get(label, 1),
                "confidence": round(final_confidence, 4),
                "detected_emotion": f"Local Face Detected: {dominant_emotion}",
                "engine_used": "DeepFace",
                "emotion_scores": {
                    "positive_score": round(positive_score, 4),
                    "negative_score": round(negative_score, 4),
                    "neutral_score": round(neutral_score, 4)
                }
            }

        except Exception:
            # --------------------------------------------------
            # 2️⃣ TIER 2: NO FACE FOUND -> GROQ LLM FUSION ENGINE
            # --------------------------------------------------
            print("\n--- 👁️ SENSYS VISION DEBUG (GROQ MULTIMODAL ROUTE) ---")
            
            try:
                if not self.groq_client:
                    raise Exception("Groq API token interface was not initialized.")

                base64_image = self.encode_image(image_path)
                
                # 🛠️ FIXED: Use the current, supported vision-capable model ID
                model_id = "meta-llama/llama-4-scout-17b-16e-instruct"

                vision_completion = self.groq_client.chat.completions.create(
                    model=model_id,
                    messages=[
                        {
                            "role": "user",
                            "content": [
                                {"type": "text", "text": "Describe this image and identify the sentiment (Positive/Negative/Neutral/Sarcastic)."},
                                {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{base64_image}"}}
                            ],
                        }
                    ],
                    temperature=0.1
                )
                
                extracted_context = vision_completion.choices[0].message.content.strip()
                
                # 🛠️ FIXED: Validation check prevents API error messages from being analyzed
                if "decommissioned" in extracted_context.lower() or "error" in extracted_context.lower():
                    print(f"❌ API returned system error: {extracted_context}")
                    return self._neutral_response("API_Model_Error")

                print(f"👁️ Groq Context Extraction: '{extracted_context}'")

                # Score the extracted text using the Llama 3.3 70B model for accuracy
                score_prompt = f"""
                Analyze the following image description: "{extracted_context}"
                Determine if the overall vibe is Positive, Negative, Neutral, or Sarcastic.
                Return ONLY a valid JSON object in this exact format:
                {{"label": "Positive|Negative|Neutral|Sarcastic", "confidence": 0.95}}
                """

                score_completion = self.groq_client.chat.completions.create(
                    model="llama-3.3-70b-versatile",
                    messages=[{"role": "user", "content": score_prompt}],
                    temperature=0.1,
                    response_format={"type": "json_object"}
                )

                response_data = json.loads(score_completion.choices[0].message.content)
                lbl = response_data.get("label", "Neutral")
                conf = float(response_data.get("confidence", 0.85))

                mapped_id = self.label_map.get(lbl, 1) if lbl != "Sarcastic" else 3

                return {
                    "label": lbl,
                    "label_id": mapped_id,
                    "confidence": round(conf, 4),
                    "detected_emotion": extracted_context[:150] + "...",
                    "engine_used": "Groq Multimodal Vision",
                    "emotion_scores": {
                        "positive_score": round(conf, 4) if lbl == "Positive" else 0.0,
                        "negative_score": round(conf, 4) if lbl == "Negative" else 0.0,
                        "neutral_score": round(conf, 4) if lbl in ["Neutral", "Sarcastic"] else 0.0
                    }
                }
                    
            except Exception as e:
                print(f"❌ Groq API Processing Failure: {e}")
                return self._neutral_response(f"groq_error: {str(e)}")

    def _neutral_response(self, reason):
        return {
            "label": "Neutral",
            "label_id": 1,
            "confidence": 0.0,
            "detected_emotion": reason,
            "engine_used": "None",
            "emotion_scores": {
                "positive_score": 0.0,
                "negative_score": 0.0,
                "neutral_score": 1.0
            }
        }