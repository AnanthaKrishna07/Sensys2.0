import random
import datetime
import logging

# Configure logging consistency across SENSYS
logger = logging.getLogger(__name__)

class BotEngine:
    """
    SENSYS Simulation Engine
    Generates synthetic social media posts for testing the multimodal AI pipelines.
    """
    def __init__(self):
        # Sample users representing different communication profiles
        self.users = [
            "TechExplorer", 
            "CriticalMind", 
            "NeutralObserver", 
            "HappyTraveler", 
            "DataWizard_Bot"
        ]
        
        # Expanded templates containing diverse ground truth statements
        self.templates = [
            {"text": "This is the best product in the market! Highly recommend.", "sentiment": "Positive"},
            {"text": "Absolutely love the new features in this update.", "sentiment": "Positive"},
            {"text": "Extremely disappointed with the service. Waste of money.", "sentiment": "Negative"},
            {"text": "The quality has dropped significantly lately. Very sad.", "sentiment": "Negative"},
            {"text": "Is this available in blue? Just curious.", "sentiment": "Neutral"},
            {"text": "The delivery was on time, but the packaging was okay.", "sentiment": "Neutral"},
            {"text": "Testing out the new SENSYS multimodal platform today!", "sentiment": "Positive"},
            {"text": "Wow, what a wonderful surprise to see this working seamlessly.", "sentiment": "Positive"},
            {"text": "This interface is confusing and keeps throwing unexpected errors.", "sentiment": "Negative"}
        ]

        # Pre-baked generic mock comments to make dashboards look highly realistic
        self.mock_comments_pool = [
            {"username": "SENSYS_User1", "text": "Interesting perspective, thanks for sharing!", "sentiment_label": "Neutral", "sentiment_score": 0.85},
            {"username": "AlphaTester", "text": "Agreed! I noticed this exact same behavior yesterday.", "sentiment_label": "Positive", "sentiment_score": 0.94},
            {"username": "DevQuery", "text": "Can someone explain how this calculation behaves?", "sentiment_label": "Neutral", "sentiment_score": 0.70}
        ]

    def generate_post(self):
        """
        Generates a random social media post containing text and occasionally image/video pointers.
        """
        user = random.choice(self.users)
        template = random.choice(self.templates)
        
        # 🚀 UPGRADE: Added 'video' option to the media distribution weights 
        # This completely exercises your new structural VideoAnalyzer class layer!
        media_type = random.choices(["text", "image", "video"], weights=[30, 50, 20])[0]
        
        post = {
            "post_id": hex(random.getrandbits(32))[2:],
            "username": user,
            "text": template["text"],
            "ground_truth": template["sentiment"],
            "media_type": media_type,
            "timestamp": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S"),
            "likes": random.randint(5, 500),
            "comments": random.sample(self.mock_comments_pool, k=random.randint(0, 2))
        }

        # Handle specific assets path assignments based on media type mapping rules
        if media_type == "image":
            img_num = random.randint(1, 5)
            post["media_url"] = f"uploads/sample_image_{img_num}.jpg"
        elif media_type == "video":
            vid_num = random.randint(1, 2)
            post["media_url"] = f"uploads/sample_video_{vid_num}.mp4"
        else:
            post["media_url"] = "None"
        
        return post

# --------------------------------------------------
# Test Block
# --------------------------------------------------
if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    bot = BotEngine()
    logger.info("Generating sample multimodal post...")
    print(bot.generate_post())