import os
from transformers import pipeline, AutoTokenizer, AutoModelForSequenceClassification

class TextAnalyzer:
    """
    SENSYS Text Sentiment Analyzer

    Supports:
    - Custom Fine-tuned SENSYS Model (Primary)
    - Multilingual fallback (Secondary)
    - Confidence thresholding
    - Robust label standardization
    """

    def __init__(self):
        print("\nSENSYS: Initializing Text Emotion Engine...")

        # --------------------------------------------------
        # 1. Path to Custom Trained Model
        # --------------------------------------------------
        base_dir = os.path.dirname(os.path.abspath(__file__))
        model_path = os.path.join(base_dir, "trained_text_model")

        try:
            if os.path.exists(model_path):
                print(f"✅ Loading YOUR custom SENSYS trained model from: {model_path}")

                # Load tokenizer and trained weights
                self.tokenizer = AutoTokenizer.from_pretrained(model_path)
                self.model = AutoModelForSequenceClassification.from_pretrained(model_path)

                self.nlp = pipeline(
                    "text-classification",
                    model=self.model,
                    tokenizer=self.tokenizer
                )
            else:
                raise FileNotFoundError("Custom model folder not found.")

        except Exception as e:
            print(f"⚠️ Failed to load custom model: {e}")
            print("⏳ Falling back to default HuggingFace multilingual model...")

            self.nlp = pipeline(
                "sentiment-analysis",
                model="nlptown/bert-base-multilingual-uncased-sentiment"
            )

        # Standard label mapping
        self.label_map = {
            "Negative": 0,
            "Neutral": 1,
            "Positive": 2,
        }

        # Minimum confidence threshold
        self.min_confidence = 0.50

    # --------------------------------------------------
    # MAIN ANALYSIS
    # --------------------------------------------------
    def analyze(self, text):
        if not text or str(text).strip() == "":
            return self._neutral_response("empty_text")

        try:
            text = str(text).strip()

            # --------------------------------------------------
            # 1. Soft Keyword Boost (Not Override)
            # --------------------------------------------------
            text_lower = text.lower()

            keyword_boost = {
                "positive": ["awesome", "great", "excellent", "പൊളി", "शानदार"],
                "negative": ["terrible", "hate", "bad", "മോശം", "घटिया"],
                "neutral": ["okay", "maybe", "fine", "ठीक"]
            }

            boost_scores = {
                "Positive": 0.0,
                "Negative": 0.0,
                "Neutral": 0.0,
            }

            for word in keyword_boost["positive"]:
                if word in text_lower:
                    boost_scores["Positive"] += 0.15

            for word in keyword_boost["negative"]:
                if word in text_lower:
                    boost_scores["Negative"] += 0.15

            for word in keyword_boost["neutral"]:
                if word in text_lower:
                    boost_scores["Neutral"] += 0.10

            # --------------------------------------------------
            # 2. AI Inference
            # --------------------------------------------------
            results = self.nlp(text, truncation=True, max_length=512)
            result = results[0]

            raw_label = str(result["label"]).upper()
            raw_score = float(result["score"])

            print("\n--- 🧠 SENSYS TEXT DEBUG ---")
            print(f"Input: {text}")
            print(f"Raw Model Output: {result}")

            # --------------------------------------------------
            # 3. Standardized Label Mapping
            # --------------------------------------------------
            star_map = {
                "1 STAR": "Negative",
                "2 STARS": "Negative",
                "3 STARS": "Neutral",
                "4 STARS": "Positive",
                "5 STARS": "Positive",
            }

            hf_map = {
                "LABEL_0": "Negative",
                "LABEL_1": "Neutral",
                "LABEL_2": "Positive",
                "NEGATIVE": "Negative",
                "NEUTRAL": "Neutral",
                "POSITIVE": "Positive",
            }

            if raw_label in star_map:
                predicted_label = star_map[raw_label]
            elif raw_label in hf_map:
                predicted_label = hf_map[raw_label]
            else:
                # Catch-all for custom labels
                if "POS" in raw_label:
                    predicted_label = "Positive"
                elif "NEG" in raw_label:
                    predicted_label = "Negative"
                else:
                    predicted_label = "Neutral"

            # --------------------------------------------------
            # 4. Apply Keyword Boost
            # --------------------------------------------------
            adjusted_score = min(
                1.0, 
                raw_score + boost_scores.get(predicted_label, 0.0)
            )

            print(f"Adjusted Score: {round(adjusted_score, 4)}")

            # --------------------------------------------------
            # 5. Confidence Check
            # --------------------------------------------------
            if adjusted_score < self.min_confidence:
                print("Low confidence → Neutral")
                print("--------------------------------\n")
                return self._neutral_response("low_confidence")

            print(f"Final Sentiment: {predicted_label}")
            print("--------------------------------\n")

            return {
                "label": predicted_label,
                "label_id": self.label_map[predicted_label],
                "confidence": round(adjusted_score, 4),
            }

        except Exception as e:
            print(f"❌ Text AI Error: {e}")
            return self._neutral_response("error")

    # --------------------------------------------------
    # Helper Function
    # --------------------------------------------------
    def _neutral_response(self, reason):
        return {
            "label": "Neutral",
            "label_id": self.label_map["Neutral"],
            "confidence": 0.0,
            "detected_issue": reason,
        }

# --------------------------------------------------
# Test Block
# --------------------------------------------------
if __name__ == "__main__":
    analyzer = TextAnalyzer()

    samples = [
        "This is an incredibly well-designed AI engine!",
        "I absolutely hate how slow this process is.",
        "The weather is cloudy today.",
        "പൊളി സാധനം",
    ]

    for text in samples:
        result = analyzer.analyze(text)
        print("Result:", result)