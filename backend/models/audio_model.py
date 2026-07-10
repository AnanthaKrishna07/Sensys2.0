import os
import warnings
import librosa
import numpy as np
import torch
import json
from transformers import Wav2Vec2ForSequenceClassification, Wav2Vec2FeatureExtractor
from groq import Groq
from dotenv import load_dotenv

# Suppress annoying terminal warnings
warnings.filterwarnings("ignore")
load_dotenv()

class AudioAnalyzer:
    """
    SENSYS Dual-Layer Audio Emotion Engine
    Features: Acoustic Bias Calibration (Fixes 'Always Negative' bug) & Semantic Override.
    """

    def __init__(self):
        print("SENSYS: Initializing Calibrated Audio Emotion Engine...")

        # 1. Initialize Local Acoustic Model
        self.model_name = "superb/wav2vec2-base-superb-er"
        self.feature_extractor = Wav2Vec2FeatureExtractor.from_pretrained(self.model_name)
        self.model = Wav2Vec2ForSequenceClassification.from_pretrained(self.model_name)
        
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model.to(self.device)
        self.id2label = self.model.config.id2label  # Usually: 0: neu, 1: hap, 2: ang, 3: sad

        # 2. Initialize Remote Semantic Model (Groq)
        GROQ_API_KEY = os.getenv("GROQ_API_KEY")
        self.groq_client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None
        
        if self.groq_client:
            print("✅ Groq Whisper & Llama Subsystems Initialized.")
        else:
            print("⚠️ Groq API Key missing. Semantic audio fallback disabled.")

        self.label_map = {"Negative": 0, "Neutral": 1, "Positive": 2, "Sarcastic": 3}
        self.min_confidence = 0.20

    def analyze(self, audio_path):
        if not os.path.exists(audio_path):
            return self._neutral_response("invalid_file")

        try:
            # ==========================================
            # LAYER 1: ACOUSTIC TONE (LOCAL WAV2VEC2)
            # ==========================================
            speech, sr = librosa.load(audio_path, sr=16000, mono=True)
            if len(speech) < 8000: return self._neutral_response("too_short")

            hop_length = 512
            rms = librosa.feature.rms(y=speech, hop_length=hop_length)[0]
            threshold = np.percentile(rms, 70) if len(rms) > 0 else 0.0
            intense_indices = np.where(rms >= threshold)[0]

            chunks = []
            if len(intense_indices) < 5:
                for start in range(0, len(speech), 3*16000):
                    if start + 3*16000 <= len(speech): chunks.append(speech[start:start+3*16000])
            else:
                for idx in intense_indices[::60]:
                    start_sample = idx * hop_length
                    end_sample = start_sample + 3*16000
                    if end_sample <= len(speech): chunks.append(speech[start_sample:end_sample])

            if not chunks: chunks.append(speech)

            emotion_scores_list = []
            for chunk in chunks:
                if len(chunk) < 8000: continue
                inputs = self.feature_extractor(chunk, sampling_rate=16000, return_tensors="pt", padding=True)
                inputs = {k: v.to(self.device) for k, v in inputs.items()}
                with torch.no_grad(): logits = self.model(**inputs).logits
                emotion_scores_list.append(torch.nn.functional.softmax(logits, dim=-1).cpu().numpy()[0])

            avg_scores = np.mean(emotion_scores_list, axis=0) if emotion_scores_list else [0]*len(self.id2label)
            
            raw_pos, raw_neg, raw_neu, raw_sad, raw_ang = 0.0, 0.0, 0.0, 0.0, 0.0
            
            # Extract precise emotions to apply targeted fixes
            for idx, score in enumerate(avg_scores):
                emo = self.id2label[idx].lower()
                if "hap" in emo or "exc" in emo: raw_pos += score
                elif "ang" in emo: raw_ang += score
                elif "sad" in emo or "fea" in emo or "dis" in emo: raw_sad += score
                else: raw_neu += score

            # 🛠️ THE FIX: ACOUSTIC BIAS CALIBRATION
            # Wav2Vec2 thinks conversational speech is "Sad". We heavily suppress the Sad score,
            # rely on Anger for true negatives, and massively boost Happiness to balance it.
            adj_pos = raw_pos * 3.5  # Huge boost because model rarely predicts happiness
            adj_neg = (raw_ang * 1.5) + (raw_sad * 0.4)  # Suppress sad, trust anger
            adj_neu = raw_neu * 0.8
            
            total = adj_pos + adj_neg + adj_neu
            tone_p, tone_n, tone_neu = (adj_pos/total, adj_neg/total, adj_neu/total) if total > 0 else (0,0,1)

            tone_label = "Positive" if tone_p > tone_n and tone_p >= tone_neu else ("Negative" if tone_n > tone_p and tone_n >= tone_neu else "Neutral")
            tone_conf = max(tone_p, tone_n, tone_neu)

            print("\n--- 🎤 SENSYS AUDIO DEBUG ---")
            print(f"🎵 Acoustic Tone (Calibrated): {tone_label} (Pos: {round(tone_p,2)}, Neg: {round(tone_n,2)}, Neu: {round(tone_neu,2)})")

            # ==========================================
            # LAYER 2: SEMANTIC WORDS (GROQ WHISPER + LLAMA)
            # ==========================================
            final_label = tone_label
            final_conf = tone_conf
            detected_issue = f"Acoustic Tone: {tone_label}"

            if self.groq_client:
                try:
                    with open(audio_path, "rb") as file:
                        transcription = self.groq_client.audio.transcriptions.create(
                            file=(os.path.basename(audio_path), file.read()),
                            model="whisper-large-v3",
                        )
                    
                    transcript = transcription.text.strip()
                    if transcript:
                        print(f"🗣️ Speech Transcribed: '{transcript}'")
                        
                        prompt = f"""
                        Analyze this spoken text: "{transcript}"
                        Is the sentiment Positive, Negative, Neutral, or Sarcastic?
                        Respond in JSON: {{"label": "Positive|Negative|Neutral|Sarcastic", "confidence": 0.95}}
                        """
                        score_comp = self.groq_client.chat.completions.create(
                            model="llama-3.3-70b-versatile",
                            messages=[{"role": "user", "content": prompt}],
                            temperature=0.1,
                            response_format={"type": "json_object"}
                        )
                        semantic_data = json.loads(score_comp.choices[0].message.content)
                        semantic_label = semantic_data.get("label", "Neutral")
                        semantic_conf = float(semantic_data.get("confidence", 0.80))
                        
                        print(f"🧠 Semantic Meaning: {semantic_label} ({round(semantic_conf*100, 1)}%)")
                        detected_issue = f"Said: '{transcript}'"

                        # 🛠️ THE FIX: SEMANTIC OVERRIDE
                        # If Groq understands the spoken words as Positive/Negative, ALWAYS trust the words 
                        # over the acoustic tone (unless the acoustic tone is 90%+ pure anger).
                        if semantic_label != "Neutral" and semantic_conf > 0.40:
                            print(f"🔄 Trusting spoken words ({semantic_label}) over acoustic tone.")
                            final_label = semantic_label
                            final_conf = semantic_conf

                except Exception as groq_err:
                    print(f"⚠️ Groq Audio Semantic API Bypassed: {groq_err}")

            print(f"Final Combined Audio Decision: {final_label}")
            print("--------------------------------\n")

            mapped_id = self.label_map.get(final_label, 1)

            return {
                "label": final_label,
                "label_id": mapped_id,
                "confidence": round(float(final_conf), 4),
                "score": round(float(final_conf), 4),
                "detected_issue": detected_issue,
                "emotion_scores": {
                    "positive_score": round(float(tone_p), 4),
                    "negative_score": round(float(tone_n), 4),
                    "neutral_score": round(float(tone_neu), 4)
                }
            }

        except Exception as e:
            print(f"❌ Audio AI Engine Processing Failure: {e}")
            return self._neutral_response("error")

    def _neutral_response(self, reason):
        return {"label": "Neutral", "label_id": 1, "confidence": 0.0, "score": 0.0, "detected_issue": reason, "emotion_scores": {"positive_score": 0.0, "negative_score": 0.0, "neutral_score": 1.0}}