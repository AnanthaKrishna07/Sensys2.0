import os
import cv2
import numpy as np
import uuid
import logging
import json
from groq import Groq
from dotenv import load_dotenv

try:
    from moviepy.editor import VideoFileClip  # type: ignore
except ImportError:
    from moviepy import VideoFileClip

from models.image_model import ImageAnalyzer
from models.audio_model import AudioAnalyzer

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)
load_dotenv()

class VideoAnalyzer:
    """
    SENSYS Temporal Video Reasoning Engine
    Features: Peak Face Tracking + Conditional Groq Plot Reasoning
    """

    def __init__(self):
        logger.info("SENSYS: Initializing Temporal Multimodal Video Analyzer...")
        self.image_ai = ImageAnalyzer()
        self.audio_ai = AudioAnalyzer()
        
        GROQ_API_KEY = os.getenv("GROQ_API_KEY")
        self.groq_client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None

        self.label_map = {0: "Negative", 1: "Neutral", 2: "Positive", 3: "Sarcastic"}

    def analyze(self, video_path, text_ai_instance=None):
        results = {
            "vision": {"label": "Neutral", "label_id": 1, "confidence": 0.0}, 
            "audio": {"label": "Neutral", "label_id": 1, "confidence": 0.0}, 
            "final_fusion": {"label": "Neutral", "label_id": 1}
        }

        if not os.path.exists(video_path): 
            return results

        unique_id = str(uuid.uuid4())[:8]
        temp_audio = f"temp_audio_{unique_id}.wav"

        # ==================================================
        # 1️⃣ AUDIO EXTRACTION
        # ==================================================
        try:
            with VideoFileClip(video_path) as clip:
                if clip.audio is not None:
                    clip.audio.write_audiofile(temp_audio, fps=16000, nbytes=2, codec='pcm_s16le', logger=None)
                    results["audio"] = self.audio_ai.analyze(temp_audio)
                    if "confidence" not in results["audio"] and "score" in results["audio"]:
                        results["audio"]["confidence"] = results["audio"]["score"]
        except Exception as e:
            logger.error(f"❌ Video-Audio fault: {e}")
        finally:
            if os.path.exists(temp_audio):
                try: os.remove(temp_audio)
                except: pass

        # ==================================================
        # 2️⃣ VISION ANALYSIS (PEAK TRACKING)
        # ==================================================
        cap = None
        timeline_descriptions = []
        try:
            cap = cv2.VideoCapture(video_path)
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            fps = cap.get(cv2.CAP_PROP_FPS) or 30
            
            # Sample up to 6 frames evenly
            num_samples = max(min(int(total_frames / fps), 6), 3)
            sample_positions = np.linspace(0, total_frames - 1, num_samples, dtype=int)

            max_pos, max_neg = 0.0, 0.0
            
            for pos in sample_positions:
                cap.set(cv2.CAP_PROP_POS_FRAMES, int(pos))
                success, frame = cap.read()

                if success:
                    temp_frame = f"temp_frame_{unique_id}_{pos}.jpg"
                    cv2.imwrite(temp_frame, frame)

                    vision_result = self.image_ai.analyze(temp_frame, text_ai_instance=text_ai_instance)
                    
                    desc = vision_result.get("detected_emotion", "Unknown")
                    timeline_descriptions.append(f"Second {int(pos/fps)}: {desc}")

                    scores = vision_result.get("emotion_scores", {})
                    # Record the absolute highest emotional peaks found in any frame
                    if scores.get("positive_score", 0.0) > max_pos: max_pos = scores.get("positive_score", 0.0)
                    if scores.get("negative_score", 0.0) > max_neg: max_neg = scores.get("negative_score", 0.0)

                    if os.path.exists(temp_frame):
                        try: os.remove(temp_frame)
                        except: pass

            # 🛠️ FIXED: Lock in the facial expressions FIRST.
            v_label_id = 1
            v_conf = 0.85
            
            if max_pos > 0.40 and max_pos >= max_neg:
                v_label_id = 2
                v_conf = max_pos
                print(f"✅ Clear Positive visual frame detected (Score: {max_pos}). Locking visual output.")
            elif max_neg > 0.40 and max_neg > max_pos:
                v_label_id = 0
                v_conf = max_neg
                print(f"✅ Clear Negative visual frame detected (Score: {max_neg}). Locking visual output.")
            
            # 🛠️ GROQ TIMELINE FALLBACK: Only use Groq if DeepFace found NO strong human emotions
            elif self.groq_client and timeline_descriptions:
                print("ℹ️ Visuals are ambiguous/neutral. Asking Groq to evaluate the video plot...")
                timeline_str = "\n".join(timeline_descriptions)
                plot_prompt = f"""
                Analyze the sequence of events in this short video clip:
                {timeline_str}
                Is the overall vibe Positive, Negative, Neutral, or Sarcastic/Meme-like?
                Respond strictly in JSON: {{"label": "Positive|Negative|Neutral|Sarcastic", "confidence": 0.95}}
                """
                try:
                    plot_comp = self.groq_client.chat.completions.create(
                        model="llama-3.3-70b-versatile",
                        messages=[{"role": "user", "content": plot_prompt}],
                        temperature=0.1,
                        response_format={"type": "json_object"}
                    )
                    plot_data = json.loads(plot_comp.choices[0].message.content)
                    plot_label = plot_data.get("label", "Neutral")
                    
                    v_label_id = self.label_map.get(plot_label, 1) if plot_label != "Sarcastic" else 3
                    v_conf = float(plot_data.get("confidence", 0.85))
                    print(f"🧠 Groq Plot Verdict: {plot_label} ({round(v_conf*100, 1)}%)")
                except Exception as e:
                    print(f"⚠️ Groq Plot Analysis Failed: {e}")

            results["vision"] = {
                "label": list(self.label_map.values())[list(self.label_map.keys()).index(v_label_id)] if v_label_id in self.label_map else "Sarcastic", 
                "label_id": v_label_id, 
                "confidence": round(v_conf, 4)
            }

        except Exception as e:
            logger.error(f"❌ Visual processing failure: {e}")
        finally:
            if cap is not None: cap.release()

        # ==================================================
        # 3️⃣ ADAPTIVE CROSS-MODALITY FUSION
        # ==================================================
        vision_label_id = results["vision"]["label_id"]
        vision_conf = results["vision"]["confidence"]
        audio_label_id = results["audio"].get("label_id", 1) 
        audio_score = results["audio"].get("confidence", 0.0)

        print("\n--- 🔗 SENSYS LOCAL VIDEO FUSION ---")
        
        if vision_label_id == 1 and audio_label_id in [0, 2, 3] and audio_score >= 0.35:
            final_label_id = audio_label_id
        elif vision_label_id == 3:
            final_label_id = 3
        elif vision_label_id == 2 and audio_label_id == 0:
            final_label_id = 0 if audio_score > 0.50 else 2
        elif vision_label_id == audio_label_id:
            final_label_id = vision_label_id
        else:
            final_label_id = vision_label_id if vision_conf >= audio_score else audio_label_id

        results["final_fusion"] = {
            "label": "Sarcastic" if final_label_id == 3 else self.label_map.get(final_label_id, "Neutral"),
            "label_id": 1 if final_label_id == 3 else final_label_id 
        }

        print(f"Final Combined Video Decision: {results['final_fusion']['label']}")
        print("----------------------------------\n")

        return results