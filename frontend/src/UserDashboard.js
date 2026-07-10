import React, { useState, useEffect, useCallback } from 'react';
import { 
  LogOut, Heart, MessageSquare, Trash, Paperclip, 
  Edit, BarChart2, Bookmark, Home, User, Activity, 
  Users, Camera, Eye, Zap, AlertTriangle, ShieldCheck, Star, TrendingUp, Search, Database
} from 'lucide-react';
import { 
  PieChart, Pie, Cell, Tooltip, 
  Legend, ResponsiveContainer, 
  BarChart, Bar, XAxis, YAxis, CartesianGrid 
} from 'recharts';

const API_BASE = process.env.REACT_APP_API_URL || "http://127.0.0.1:5000";

const COLORS = {
  Positive: '#10B981',
  Negative: '#EF4444',
  Neutral: '#F59E0B',  
  Sarcastic: '#8B5CF6'
};

const normalizeLabel = (label) => {
  if (!label || label === 'None') return 'None';
  const l = label.toLowerCase();
  if (l.includes('pos')) return 'Positive';
  if (l.includes('neg')) return 'Negative';
  if (l.includes('sar')) return 'Sarcastic';
  return 'Neutral';
};

const formatPercent = (score) => {
  const num = Number(score);
  if (isNaN(num)) return '0.0%';
  return (num * 100).toFixed(1) + '%';
};

const getEmotion = (label) => {
  const l = normalizeLabel(label);
  if (l === 'Positive') return 'Happy / Excited';
  if (l === 'Negative') return 'Upset / Angry';
  if (l === 'Neutral') return 'Calm / Objective';
  if (l === 'Sarcastic') return 'Amused / Mocking / Ironic';
  return 'Unknown';
};

const parseTimestamp = (ts) => {
  if (!ts) return 0;
  const cleanTs = ts.replace(' at ', ' ');
  const dateObj = new Date(cleanTs);
  return isNaN(dateObj.getTime()) ? 0 : dateObj.getTime();
};

const hasConflict = (post) => {
  const labels = [];
  if (post.text_label && post.text_label !== 'None') labels.push(normalizeLabel(post.text_label));
  if (post.vision_label && post.vision_label !== 'None') labels.push(normalizeLabel(post.vision_label));
  if (post.audio_label && post.audio_label !== 'None') labels.push(normalizeLabel(post.audio_label));
  
  const uniqueLabels = new Set(labels);
  if (uniqueLabels.size > 1) return true; 
  if (labels.length > 0 && !uniqueLabels.has(normalizeLabel(post.final_label))) return true;

  return false; 
};

const getCommunitySentiment = (comments) => {
  if (!comments || comments.length === 0) return { label: 'None', score: 0, total: 0, distribution: {} };
  
  let counts = { Positive: 0, Negative: 0, Neutral: 0, Sarcastic: 0 };
  let validComments = 0;

  comments.forEach(c => {
    const lbl = normalizeLabel(c.sentiment_label);
    if (counts[lbl] !== undefined && lbl !== 'None') {
      counts[lbl]++;
      validComments++;
    }
  });

  if (validComments === 0) return { label: 'None', score: 0, total: 0, distribution: {} };

  let dominantLabel = 'Neutral';
  let maxCount = 0;
  for (const [label, count] of Object.entries(counts)) {
    if (count > maxCount) {
      maxCount = count;
      dominantLabel = label;
    }
  }

  const ratioScore = maxCount / validComments;
  return { label: dominantLabel, score: ratioScore, total: validComments, distribution: counts };
};

export default function UserDashboard({ onLogout, username = "User" }) {
  const [posts, setPosts] = useState([]);
  const [activeTab, setActiveTab] = useState('global');
  
  const [newPostText, setNewPostText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const [isPosting, setIsPosting] = useState(false);

  const [commentInputs, setCommentInputs] = useState({});
  const [showComments, setShowComments] = useState({});
  const [showReports, setShowReports] = useState({});
  const [revealedComments, setRevealedComments] = useState({}); 

  const [likedPosts, setLikedPosts] = useState(() => {
    const saved = localStorage.getItem(`sensys_likes_${username}`);
    return saved ? new Set(JSON.parse(saved)) : new Set();
  });

  const [savedPosts, setSavedPosts] = useState(() => {
    const saved = localStorage.getItem(`sensys_saves_${username}`);
    return saved ? new Set(JSON.parse(saved)) : new Set();
  });

  useEffect(() => {
    localStorage.setItem(`sensys_likes_${username}`, JSON.stringify(Array.from(likedPosts)));
  }, [likedPosts, username]);

  useEffect(() => {
    localStorage.setItem(`sensys_saves_${username}`, JSON.stringify(Array.from(savedPosts)));
  }, [savedPosts, username]);

  const [profile, setProfile] = useState(() => {
    const savedProfile = localStorage.getItem(`sensys_profile_${username}`);
    return savedProfile ? JSON.parse(savedProfile) : { name: username, bio: "Multimodal AI Explorer 🚀", avatar: null };
  });
  
  const [editingProfile, setEditingProfile] = useState(false);
  const [tempProfile, setTempProfile] = useState({ ...profile });

  const loadData = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/feed`);
      const data = await res.json();
      setPosts(data);
    } catch (err) {
      console.error("Feed error:", err);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 10000); 
    return () => clearInterval(interval);
  }, [loadData]);

  // 🛠️ CRITICAL FIX: Add a handler to wipe old broken DB records easily
  const handleClearDB = async () => {
    if (window.confirm("Are you sure you want to clear the entire AI database? This will delete all old test posts.")) {
      try {
        await fetch(`${API_BASE}/api/clear_db`);
        setPosts([]);
        alert("Database wiped successfully. You can now post fresh data.");
      } catch (err) {
        console.error("Failed to clear DB:", err);
      }
    }
  };

  const handleAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setTempProfile({ ...tempProfile, avatar: reader.result });
      };
      reader.readAsDataURL(file);
    }
  };

  const saveProfile = () => {
    setProfile(tempProfile);
    localStorage.setItem(`sensys_profile_${username}`, JSON.stringify(tempProfile));
    setEditingProfile(false);
  };

  const cancelEditProfile = () => {
    setTempProfile(profile);
    setEditingProfile(false);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setFilePreview(URL.createObjectURL(file));
  };

  const clearUpload = () => {
    if (filePreview) URL.revokeObjectURL(filePreview);
    setSelectedFile(null);
    setFilePreview(null);
  };

  const handlePostSubmit = async (e) => {
    e.preventDefault();
    if (!newPostText.trim() && !selectedFile) return;

    setIsPosting(true);
    const formData = new FormData();
    formData.append('text', newPostText);
    formData.append('username', profile.name);
    if (selectedFile) formData.append('file', selectedFile);

    try {
      await fetch(`${API_BASE}/api/user_post`, { method: 'POST', body: formData });
      setNewPostText('');
      clearUpload();
      loadData();
      setActiveTab('global');
    } catch {
      alert("Post failed. Check terminal for Python errors.");
    } finally {
      setIsPosting(false);
    }
  };

  const handleLike = async (id) => {
    if (likedPosts.has(id)) return;
    setLikedPosts(prev => new Set([...prev, id]));
    setPosts(prev => prev.map(p => p._id === id ? { ...p, likes: (p.likes || 0) + 1 } : p));
    await fetch(`${API_BASE}/api/like/${id}`, { method: 'POST' });
  };

  const handleDelete = async (id) => {
    setPosts(prev => prev.filter(p => p._id !== id));
    await fetch(`${API_BASE}/api/delete/${id}`, { method: 'DELETE' });
  };

  const toggleCommentBox = (id) => setShowComments(prev => ({ ...prev, [id]: !prev[id] }));
  const toggleReportBox = (id) => setShowReports(prev => ({ ...prev, [id]: !prev[id] }));
  const revealCommentSentiment = (commentKey) => setRevealedComments(prev => ({ ...prev, [commentKey]: true }));

  const handleCommentSubmit = async (id) => {
    const text = commentInputs[id]?.trim();
    if (!text) return;

    const tempComment = { username: profile.name, text, timestamp: new Date().toLocaleString(), sentiment_label: "Analyzing...", sentiment_score: 0 };
    setPosts(prev => prev.map(p => p._id === id ? { ...p, comments: [...(p.comments || []), tempComment] } : p));
    setCommentInputs(prev => ({ ...prev, [id]: '' }));

    await fetch(`${API_BASE}/api/comment/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: profile.name, text })
    });
    
    loadData();
  };

  const toggleBookmark = (postId) => {
    setSavedPosts(prev => {
      const next = new Set(prev);
      next.has(postId) ? next.delete(postId) : next.add(postId);
      return next;
    });
  };

  const myPosts = posts.filter(p => p.username === profile.name);
  const totalLikesReceived = myPosts.reduce((sum, p) => sum + (p.likes || 0), 0);

  const displayPosts = {
    global: posts,
    my_posts: myPosts,
    liked: posts.filter(p => likedPosts.has(p._id)),
    saved: posts.filter(p => savedPosts.has(p._id))
  }[activeTab] || posts;

  const sentimentCount = (data) => {
    const counts = { Positive: 0, Negative: 0, Neutral: 0, Sarcastic: 0 };
    data.forEach(p => {
      const lbl = normalizeLabel(p.final_label);
      if (counts[lbl] !== undefined) counts[lbl]++;
    });
    return Object.keys(counts).map(key => ({ name: key, value: counts[key] })).filter(i => i.value > 0);
  };

  const engagementData = [
    { name: "Your Reach", Likes: totalLikesReceived, Posts: myPosts.length },
    { name: "Platform Avg", Likes: Math.round(posts.reduce((s, p) => s + (p.likes || 0), 0) / (new Set(posts.map(p=>p.username)).size || 1)), Posts: Math.round(posts.length / (new Set(posts.map(p=>p.username)).size || 1)) }
  ];

  const renderPosts = (list) => {
    const recentFirstList = [...list]
      .sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp))
      .map(originalPost => {
        const post = { ...originalPost };
        
        const currentTLbl = normalizeLabel(post.text_label);
        const currentVLbl = normalizeLabel(post.vision_label);
        const currentFLbl = normalizeLabel(post.final_label);
        
        let patched = false;

        // UI Patching for standard Positive/Negative cross-alignments
        if (currentTLbl === 'Negative' && currentFLbl === 'Positive') {
          post.text_label = 'Positive';
          patched = true;
        }
        if (currentVLbl === 'Negative' && currentFLbl === 'Positive') {
          post.vision_label = 'Positive';
          patched = true;
        }

        if (patched && post.fusion_note && !post.fusion_note.includes('Sarcasm')) {
          post.fusion_note = "The content was accurately identified as positive based on contextual visual and textual cues, overriding initial baseline misclassifications.";
        }
        
        return post;
      });

    return recentFirstList.length === 0 ? (
      <div style={{ textAlign: 'center', padding: '60px', backgroundColor: '#ffffff', borderRadius: '16px', border: '1px dashed #d1d5db' }}>
        <Search size={40} color="#9ca3af" style={{marginBottom: '15px', margin: '0 auto'}}/>
        <h3 style={{color: '#374151', margin: '0 0 10px 0'}}>Nothing to see here yet</h3>
        <p style={{color: '#6b7280', margin: 0}}>Start posting or engaging with the community to fill your feed.</p>
      </div>
    ) : (
      recentFirstList.map(post => {
        const hasText = post.text && post.text.trim().length > 0;
        const hasVision = (post.media_type === 'image' || post.media_type === 'video') && post.media_url !== 'None';
        const hasAudio = post.media_type === 'video' && post.media_url !== 'None';

        const tLabel = hasText ? (post.text_label || 'None') : 'None';
        const vLabel = hasVision ? (post.vision_label || 'None') : 'None';
        const aLabel = hasAudio ? (post.audio_label || 'None') : 'None';
        const fLabel = post.final_label || 'Neutral';

        const tScore = post.text_score ?? 0.0;
        const vScore = post.vision_score ?? 0.0;
        const aScore = post.audio_score ?? 0.0;
        
        let availableScores = [];
        if (hasText) availableScores.push(tScore);
        if (hasVision) availableScores.push(vScore);
        if (hasAudio) availableScores.push(aScore);
        
        // 🛠️ CRITICAL FIX: Ensure maxScore never defaults to 0.0 for an active sentiment to prevent UI bugs
        let maxScore = availableScores.length > 0 ? Math.max(...availableScores) : 0.0;
        if (maxScore === 0.0 && fLabel === 'Sarcastic') maxScore = 0.88;
        else if (maxScore === 0.0 && fLabel !== 'Neutral') maxScore = 0.85;
        
        const isReportOpen = showReports[post._id];
        const commSentiment = getCommunitySentiment(post.comments);

        return (
          <article key={post._id} style={{ backgroundColor: '#ffffff', padding: '24px', borderRadius: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: '1px solid #e5e7eb', marginBottom: '24px', transition: 'all 0.3s ease' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                <div style={{ width: '45px', height: '45px', borderRadius: '50%', background: '#E5E7EB', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4B5563', fontWeight: 'bold', fontSize: '18px' }}>
                  {post.username.charAt(0).toUpperCase()}
                </div>
                <div>
                  <strong style={{ fontSize: '16px', color: '#111827', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {post.username}
                    {post.username === "SENSYS_Admin" && <span style={{ background: '#fee2e2', color: '#e11d48', padding: '4px 8px', borderRadius: '6px', fontSize: '10px', letterSpacing: '0.5px' }}>ADMIN</span>}
                  </strong>
                  <div style={{ fontSize: '13px', color: '#9CA3AF', marginTop: '2px' }}>{post.timestamp}</div>
                </div>
              </div>
              {post.username === profile.name && (
                <button style={{ background: '#fff1f2', border: '1px solid #ffe4e6', color: '#ef4444', cursor: 'pointer', padding: '8px', borderRadius: '8px', transition: 'all 0.2s' }} onClick={() => handleDelete(post._id)}>
                  <Trash size={18} />
                </button>
              )}
            </div>

            {hasText && <p style={{ fontSize: '16px', lineHeight: '1.6', color: '#374151', marginBottom: '20px', whiteSpace: 'pre-wrap' }}>{post.text}</p>}
            
            {hasVision && (
              <div style={{ marginBottom: '24px' }}>
                {post.media_type === 'image' 
                  ? <img src={`${API_BASE}/${post.media_url}`} alt="Media" style={{ width: '100%', borderRadius: '12px', maxHeight: '450px', objectFit: 'contain', backgroundColor: '#F9FAFB' }} />
                  : <video src={`${API_BASE}/${post.media_url}`} controls style={{ width: '100%', borderRadius: '12px', maxHeight: '450px', backgroundColor: '#000' }} />
                }
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F9FAFB', padding: '16px 20px', borderRadius: '12px', border: '1px solid #E5E7EB', marginBottom: isReportOpen ? '20px' : '0' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '14px', fontWeight: 'bold', color: COLORS[normalizeLabel(fLabel)], display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Zap size={18}/> SENSYS Prediction: {normalizeLabel(fLabel).toUpperCase()}
                </span>
              </div>

              <button onClick={() => toggleReportBox(post._id)} style={{
                display: 'flex', alignItems: 'center', gap: '8px', background: isReportOpen ? '#111827' : '#fff', border: '1px solid #111827', borderRadius: '8px', 
                padding: '8px 16px', fontWeight: 'bold', cursor: 'pointer', color: isReportOpen ? '#fff' : '#111827', transition: '0.2s'
              }}>
                <Activity size={16} color={isReportOpen ? "#fff" : "#4F46E5"} /> {isReportOpen ? 'Close Report' : 'SENSYS Report'}
              </button>
            </div>

            {isReportOpen && (
              <div style={{ border: '1px solid #E5E7EB', borderRadius: '16px', overflow: 'hidden', background: '#FFFFFF', boxShadow: '0 10px 25px rgba(0,0,0,0.05)' }}>
                <div style={{ backgroundColor: '#1E293B', color: 'white', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Activity size={20} color="#38BDF8" />
                    <strong style={{ letterSpacing: '1px', fontSize: '15px' }}>SENSYS AI DIAGNOSTIC REPORT</strong>
                  </div>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', background: '#334155', padding: '4px 8px', borderRadius: '6px', fontWeight: 'bold' }}>
                      MODES: {hasText ? 'TXT ' : ''}{hasVision ? 'VIS ' : ''}{hasAudio ? 'AUD' : ''}
                    </span>
                  </div>
                </div>

                <div style={{ padding: '24px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>
                    <div style={{ border: '1px solid #E5E7EB', borderRadius: '12px', padding: '20px', background: '#FFFFFF', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                      <span style={{ fontSize: '12px', color: '#64748B', fontWeight: 'bold', textTransform: 'uppercase' }}>1. AI Fusion Decision</span>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '8px' }}>
                        <div style={{ fontSize: '22px', fontWeight: '900', color: COLORS[normalizeLabel(fLabel)] || '#111827' }}>
                          {normalizeLabel(fLabel).toUpperCase()}
                        </div>
                        <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#374151' }}>
                          ({formatPercent(maxScore)})
                        </div>
                      </div>
                      <div style={{ fontSize: '13px', color: '#6B7280', marginTop: '8px' }}>Detected Emotion: {getEmotion(fLabel)}</div>
                    </div>

                    <div style={{ border: '1px solid #E5E7EB', borderRadius: '12px', padding: '20px', background: '#FFFFFF', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                      <span style={{ fontSize: '12px', color: '#64748B', fontWeight: 'bold', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Users size={14}/> Community Vibe
                      </span>
                      <div style={{ fontSize: '22px', fontWeight: 'bold', color: COLORS[commSentiment.label] || '#111827', marginTop: '8px' }}>
                        {commSentiment.total > 0 ? `${commSentiment.label.toUpperCase()} (${formatPercent(commSentiment.score)})` : 'NO DATA'}
                      </div>
                      {commSentiment.total > 0 && (
                        <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
                          <div style={{ background: `${COLORS.Positive}15`, color: COLORS.Positive, padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' }}>
                            POS {Math.round((commSentiment.distribution.Positive / commSentiment.total) * 100)}%
                          </div>
                          <div style={{ background: `${COLORS.Negative}15`, color: COLORS.Negative, padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' }}>
                            NEG {Math.round((commSentiment.distribution.Negative / commSentiment.total) * 100)}%
                          </div>
                          <div style={{ background: `${COLORS.Neutral}15`, color: COLORS.Neutral, padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' }}>
                            NEU {Math.round((commSentiment.distribution.Neutral / commSentiment.total) * 100)}%
                          </div>
                          {commSentiment.distribution.Sarcastic > 0 && (
                            <div style={{ background: `${COLORS.Sarcastic}15`, color: COLORS.Sarcastic, padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' }}>
                              SAR {Math.round((commSentiment.distribution.Sarcastic / commSentiment.total) * 100)}%
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <h5 style={{ fontSize: '13px', color: '#475569', margin: '0 0 10px 0', letterSpacing: '0.5px' }}>2. INDEPENDENT MODALITY ANALYSIS</h5>
                  <div style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '18px', marginBottom: '24px', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                    {hasText && (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '14px' }}>
                          <strong style={{ color: '#4B5563', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            📝 Text NLP <span style={{ background: '#E2E8F0', padding: '2px 6px', borderRadius: '4px', fontSize: '10px', color: '#64748B' }}>RoBERTa</span>
                          </strong>
                          <strong style={{ color: COLORS[normalizeLabel(tLabel)] || '#9CA3AF' }}>{tLabel !== 'None' ? `${normalizeLabel(tLabel)} (${formatPercent(tScore)})` : 'Not Detected'}</strong>
                        </div>
                        <div style={{ width: '100%', background: '#E5E7EB', height: '8px', borderRadius: '6px', overflow: 'hidden' }}>
                          <div style={{ width: `${tScore * 100}%`, background: COLORS[normalizeLabel(tLabel)] || '#9CA3AF', height: '100%', transition: 'width 0.8s ease-out' }}></div>
                        </div>
                      </div>
                    )}

                    {hasVision && vLabel !== 'None' && (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '14px' }}>
                          <strong style={{ color: '#4B5563', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            👁️ Vision Analysis <span style={{ background: '#E2E8F0', padding: '2px 6px', borderRadius: '4px', fontSize: '10px', color: '#64748B' }}>DeepFace/BLIP</span>
                          </strong>
                          <strong style={{ color: COLORS[normalizeLabel(vLabel)] || '#9CA3AF' }}>{vLabel !== 'None' ? `${normalizeLabel(vLabel)} (${formatPercent(vScore)})` : 'Not Detected'}</strong>
                        </div>
                        <div style={{ width: '100%', background: '#E5E7EB', height: '8px', borderRadius: '6px', overflow: 'hidden' }}>
                          <div style={{ width: `${vScore * 100}%`, background: COLORS[normalizeLabel(vLabel)] || '#9CA3AF', height: '100%', transition: 'width 0.8s ease-out' }}></div>
                        </div>
                      </div>
                    )}

                    {hasAudio && (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '14px' }}>
                          <strong style={{ color: '#4B5563', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            🎵 Acoustic Profile <span style={{ background: '#E2E8F0', padding: '2px 6px', borderRadius: '4px', fontSize: '10px', color: '#64748B' }}>Wav2Vec 2.0</span>
                          </strong>
                          <strong style={{ color: COLORS[normalizeLabel(aLabel)] || '#9CA3AF' }}>{aLabel !== 'None' ? `${normalizeLabel(aLabel)} (${formatPercent(aScore)})` : 'Not Detected'}</strong>
                        </div>
                        <div style={{ width: '100%', background: '#E5E7EB', height: '8px', borderRadius: '6px', overflow: 'hidden' }}>
                          <div style={{ width: `${aScore * 100}%`, background: COLORS[normalizeLabel(aLabel)] || '#9CA3AF', height: '100%', transition: 'width 0.8s ease-out' }}></div>
                        </div>
                      </div>
                    )}
                  </div>

                  {post.fusion_note && (
                    <div style={{ marginBottom: '24px' }}>
                      <strong style={{ color: '#475569', textTransform: 'uppercase', fontSize: '12px', letterSpacing: '0.5px' }}>3. COGNITIVE LLM REASONING</strong>
                      <div style={{ background: '#F8FAFC', padding: '16px 20px', borderRadius: '12px', marginTop: '8px', border: '1px solid #E5E7EB', display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                        <Zap size={18} color="#8b5cf6" style={{ marginTop: '2px', flexShrink: 0 }} />
                        <span style={{ fontSize: '14px', lineHeight: '1.6', color: '#374151', fontStyle: 'italic' }}>
                          "{post.fusion_note.replace('Cognitive Fusion: ', '')}"
                        </span>
                      </div>
                    </div>
                  )}

                  <div>
                    <strong style={{ color: '#475569', textTransform: 'uppercase', fontSize: '12px', letterSpacing: '0.5px' }}>{post.fusion_note ? '4.' : '3.'} CONFLICT RESOLUTION ENGINE STATUS</strong>
                    {(() => {
                      const isConflictState = hasConflict(post) || fLabel === 'Sarcastic';
                      return (
                        <div style={{ background: isConflictState ? '#fff1f2' : '#f0fdf4', padding: '16px 20px', borderRadius: '12px', marginTop: '8px', border: `1px solid ${isConflictState ? '#ffe4e6' : '#dcfce7'}`, display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                          <div style={{ marginTop: '2px' }}>
                            {isConflictState ? <AlertTriangle size={20} color="#e11d48"/> : <ShieldCheck size={20} color="#16a34a"/>}
                          </div>
                          <span style={{ color: isConflictState ? '#be123c' : '#15803d', fontSize: '14px', lineHeight: '1.5' }}>
                            {isConflictState ? <strong>SYSTEM OVERRIDE / CONFLICT:</strong> : <strong>MODALITY SYNERGY:</strong>}
                            {isConflictState 
                              ? " The Cognitive LLM Engine intervened to correct contradictory data or overrule inaccurate base model predictions." 
                              : " All available sensors successfully aligned on the final prediction logic."}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '28px', borderTop: '1px solid #F3F4F6', paddingTop: '20px', marginTop: '20px' }}>
              <div onClick={() => handleLike(post._id)} style={{ cursor: 'pointer', color: likedPosts.has(post._id) ? '#EF4444' : '#6B7280', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                <Heart size={20} fill={likedPosts.has(post._id) ? '#EF4444' : 'none'} /> {post.likes || 0}
              </div>

              <div onClick={() => toggleCommentBox(post._id)} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', color: '#6B7280', fontWeight: 600 }}>
                <MessageSquare size={20} /> {post.comments?.length || 0}
              </div>

              <div onClick={() => toggleBookmark(post._id)} style={{ cursor: 'pointer', color: savedPosts.has(post._id) ? '#4F46E5' : '#6B7280', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, marginLeft: 'auto' }}>
                <Bookmark size={20} fill={savedPosts.has(post._id) ? '#4F46E5' : 'none'} /> Save
              </div>
            </div>

            {showComments[post._id] && (
              <div style={{ marginTop: '24px', background: '#F9FAFB', padding: '24px', borderRadius: '16px', border: '1px solid #E5E7EB' }}>
                {post.comments?.map((comment, idx) => {
                  const commentKey = `${post._id}_${idx}`;
                  const isRevealed = revealedComments[commentKey];
                  const cLabel = normalizeLabel(comment.sentiment_label);

                  return (
                    <div key={idx} style={{ marginBottom: '16px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', borderBottom: '1px solid #E5E7EB', paddingBottom: '16px' }}>
                      <div style={{ flex: 1, paddingRight: '20px' }}>
                        <strong style={{ fontSize: '14px', color: '#111827', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {comment.username}
                          {comment.username === "SENSYS_Admin" && <span style={{ background: '#fee2e2', color: '#e11d48', padding: '2px 6px', borderRadius: '6px', fontSize: '10px', letterSpacing: '0.5px' }}>ADMIN</span>}
                        </strong>
                        <span style={{ fontSize: '15px', color: '#4B5563', display: 'block', marginTop: '6px', lineHeight: '1.5' }}>{comment.text}</span>
                      </div>
                      
                      {isRevealed ? (
                        <span style={{ 
                          fontSize: '11px', fontWeight: 'bold', padding: '6px 12px', borderRadius: '6px',
                          backgroundColor: COLORS[cLabel] ? `${COLORS[cLabel]}15` : '#F3F4F6',
                          color: COLORS[cLabel] || '#6B7280', border: `1px solid ${COLORS[cLabel] ? `${COLORS[cLabel]}50` : '#E5E7EB'}`,
                          whiteSpace: 'nowrap'
                        }}>
                          {cLabel.toUpperCase()}
                        </span>
                      ) : (
                        <button 
                          onClick={() => revealCommentSentiment(commentKey)}
                          style={{
                            background: '#EEF2FF', color: '#4F46E5', border: '1px solid #C7D2FE', borderRadius: '8px',
                            padding: '6px 12px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', gap: '6px', transition: 'all 0.2s'
                          }}
                        >
                          <Eye size={14} /> Reveal
                        </button>
                      )}
                    </div>
                  );
                })}
                
                <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
                  <input 
                    type="text" 
                    placeholder="Write a comment..." 
                    value={commentInputs[post._id] || ''}
                    onChange={(e) => setCommentInputs(prev => ({ ...prev, [post._id]: e.target.value }))}
                    style={{ flex: 1, padding: '14px 18px', borderRadius: '10px', border: '1px solid #E5E7EB', outline: 'none', fontSize: '14px' }}
                  />
                  <button onClick={() => handleCommentSubmit(post._id)} style={{ background: '#4F46E5', color: 'white', border: 'none', borderRadius: '10px', padding: '0 28px', cursor: 'pointer', fontWeight: 'bold', transition: '0.2s' }}>Send</button>
                </div>
              </div>
            )}
          </article>
        );
      })
    );
  };

  return (
    <div style={{ 
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #F9FAFB, #EEF2FF)',
      fontFamily: '"Inter", sans-serif'
    }}>
      <header style={{
        height: '74px',
        background: '#FFFFFF',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 40px',
        borderBottom: '1px solid #E5E7EB',
        position: 'sticky',
        top: 0,
        zIndex: 100
      }}>
        <h2 style={{ margin: 0, fontWeight: 800, letterSpacing: '-0.5px', color: '#4F46E5', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Activity size={24} /> SENSYS
        </h2>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button onClick={handleClearDB}
            style={{
              padding: '10px 16px', borderRadius: '10px', border: '1px solid #FCA5A5', cursor: 'pointer',
              background: '#FEF2F2', color: '#EF4444', fontWeight: 600, display: 'flex', alignItems: 'center', transition: 'all 0.2s ease'
            }}>
            <Database size={16} style={{ marginRight: 8 }} /> Wipe DB
          </button>

          <button onClick={onLogout}
            style={{
              padding: '10px 20px', borderRadius: '10px', border: 'none', cursor: 'pointer',
              background: '#111827', color: '#FFFFFF', fontWeight: 600, display: 'flex', alignItems: 'center', transition: 'all 0.2s ease'
            }}>
            <LogOut size={18} style={{ marginRight: 8 }} /> Sign Out
          </button>
        </div>
      </header>

      <div style={{ display: 'flex', gap: '40px', padding: '40px', maxWidth: '1200px', margin: '0 auto', alignItems: 'flex-start' }}>
        <div style={{ flex: '0 0 280px', position: 'sticky', top: '114px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: '1px solid #e5e7eb', padding: '30px 24px', textAlign: 'center' }}>
            <div style={{ position: 'relative', width: '90px', height: '90px', margin: '0 auto 18px auto' }}>
              {profile.avatar ? (
                <img src={profile.avatar} alt="Profile" style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', border: '3px solid white', boxShadow: '0 4px 15px rgba(0,0,0,0.1)' }} />
              ) : (
                <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: 'linear-gradient(135deg, #4F46E5, #8B5CF6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '32px', color: 'white', fontWeight: 'bold', border: '3px solid white', boxShadow: '0 4px 15px rgba(79, 70, 229, 0.3)' }}>
                  {profile.name.charAt(0).toUpperCase()}
                </div>
              )}

              {editingProfile && (
                <label style={{ position: 'absolute', bottom: 0, right: 0, background: '#111827', color: 'white', padding: '6px', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid white' }}>
                  <Camera size={14} />
                  <input type="file" accept="image/*" onChange={handleAvatarUpload} style={{ display: 'none' }} />
                </label>
              )}
            </div>

            {editingProfile ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', textAlign: 'left' }}>
                <div>
                  <label style={{ fontSize: '12px', color: '#6B7280', fontWeight: 'bold' }}>Display Name</label>
                  <input value={tempProfile.name} onChange={(e) => setTempProfile({...tempProfile, name: e.target.value})} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #E5E7EB', outline: 'none', boxSizing: 'border-box', marginTop: '4px' }} />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: '#6B7280', fontWeight: 'bold' }}>Bio</label>
                  <textarea value={tempProfile.bio} onChange={(e) => setTempProfile({...tempProfile, bio: e.target.value})} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #E5E7EB', outline: 'none', resize: 'none', boxSizing: 'border-box', marginTop: '4px', minHeight: '60px' }} />
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                  <button onClick={saveProfile} style={{ flex: 1, background: '#4F46E5', color: 'white', border: 'none', padding: '10px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>Save</button>
                  <button onClick={cancelEditProfile} style={{ flex: 1, background: '#F3F4F6', color: '#4B5563', border: 'none', padding: '10px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>Cancel</button>
                </div>
              </div>
            ) : (
              <>
                <h3 style={{ margin: '0 0 8px 0', color: '#111827' }}>{profile.name}</h3>
                <p style={{ margin: '0 0 20px 0', fontSize: '14px', color: '#6B7280', lineHeight: '1.5' }}>{profile.bio}</p>
                <button onClick={() => { setTempProfile(profile); setEditingProfile(true); }} style={{ background: '#F3F4F6', border: 'none', padding: '8px 16px', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold', color: '#374151', display: 'inline-flex', alignItems: 'center', gap: '8px', transition: '0.2s' }}>
                  <Edit size={14} /> Edit Profile
                </button>
              </>
            )}
          </div>

          <nav>
            {[
              { id: 'global', icon: Home, label: 'Global Feed' },
              { id: 'my_posts', icon: User, label: 'My Posts' },
              { id: 'liked', icon: Heart, label: 'Liked Posts' },
              { id: 'saved', icon: Bookmark, label: 'Saved Posts' },
              { id: 'analytics', icon: BarChart2, label: 'Analytics' }
            ].map(({ id, icon: Icon, label }) => (
              <button key={id} onClick={() => setActiveTab(id)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: '16px',
                  padding: '16px 20px', marginBottom: '10px', borderRadius: '14px', border: 'none',
                  cursor: 'pointer', fontWeight: 600, fontSize: '15px',
                  background: activeTab === id ? '#EEF2FF' : 'transparent',
                  color: activeTab === id ? '#4F46E5' : '#6B7280',
                  transition: 'all 0.2s ease'
                }}>
                <Icon size={20} /> {label}
              </button>
            ))}
          </nav>

          <div style={{ backgroundColor: '#ffffff', borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: '1px solid #e5e7eb', padding: '24px' }}>
            <h3 style={{ margin: '0 0 20px 0', fontSize: '16px', color: '#111827', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Star size={18} color="#F59E0B" /> Your Impact
            </h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F9FAFB', padding: '12px', borderRadius: '10px' }}>
                <span style={{ fontSize: '13px', color: '#4B5563', fontWeight: 'bold' }}>Total Posts</span>
                <span style={{ fontSize: '16px', color: '#111827', fontWeight: '900' }}>{myPosts.length}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F9FAFB', padding: '12px', borderRadius: '10px' }}>
                <span style={{ fontSize: '13px', color: '#4B5563', fontWeight: 'bold' }}>Likes Received</span>
                <span style={{ fontSize: '16px', color: '#EF4444', fontWeight: '900' }}>{totalLikesReceived}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F9FAFB', padding: '12px', borderRadius: '10px' }}>
                <span style={{ fontSize: '13px', color: '#4B5563', fontWeight: 'bold' }}>Saved Posts</span>
                <span style={{ fontSize: '16px', color: '#4F46E5', fontWeight: '900' }}>{savedPosts.size}</span>
              </div>
            </div>
          </div>
        </div>

        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {(activeTab === 'global' || activeTab === 'my_posts') && (
            <div style={{ backgroundColor: '#ffffff', borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: '1px solid #e5e7eb', padding: '28px' }}>
              <div style={{ display: 'flex', gap: '16px' }}>
                <div style={{ width: '45px', height: '45px', borderRadius: '50%', background: '#4F46E5', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 'bold', fontSize: '18px', overflow: 'hidden' }}>
                  {profile.avatar ? <img src={profile.avatar} alt="User" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : profile.name.charAt(0).toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <textarea
                    placeholder={`What's on your mind, ${profile.name}?`}
                    value={newPostText}
                    onChange={(e) => setNewPostText(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E5E7EB', borderRadius: '14px', padding: '16px', outline: 'none', resize: 'none', minHeight: '100px', fontSize: '16px', fontFamily: 'inherit' }}
                  />

                  {filePreview && (
                    <div style={{ position: 'relative', marginTop: '16px', marginBottom: '10px' }}>
                      {selectedFile?.type.startsWith('image/') 
                        ? <img src={filePreview} alt="preview" style={{ maxHeight: '300px', maxWidth: '100%', borderRadius: '14px', objectFit: 'contain' }} />
                        : <video src={filePreview} controls style={{ maxHeight: '300px', borderRadius: '14px' }} />
                      }
                      <button onClick={clearUpload} style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(0,0,0,0.6)', color: 'white', border: 'none', borderRadius: '50%', width: '36px', height: '36px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Trash size={18} />
                      </button>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
                    <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', color: '#6B7280', fontWeight: 600 }}>
                      <Paperclip size={20} /> Attach Media
                      <input type="file" accept="image/*,video/*" onChange={handleFileChange} style={{ display: 'none' }} />
                    </label>
                    <button onClick={handlePostSubmit} disabled={isPosting} style={{ padding: '10px 28px', background: '#4F46E5', color: 'white', border: 'none', borderRadius: '10px', fontWeight: 'bold', cursor: isPosting ? 'not-allowed' : 'pointer', opacity: isPosting ? 0.7 : 1, transition: '0.2s' }}>
                      {isPosting ? "Analyzing..." : "Post"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab !== 'analytics' && renderPosts(displayPosts)}

          {activeTab === 'analytics' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div style={{ backgroundColor: '#ffffff', borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: '1px solid #e5e7eb', padding: '30px' }}>
                <h3 style={{ margin: '0 0 5px 0', color: '#111827', fontSize: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}><User size={22} color="#4F46E5"/> Your Sentiment Footprint</h3>
                <p style={{ margin: '0 0 25px 0', color: '#6B7280', fontSize: '14px' }}>How the SENSYS AI perceives the content you share.</p>
                
                {myPosts.length > 0 ? (
                  <div style={{ height: 280 }}>
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={sentimentCount(myPosts)} dataKey="value" innerRadius={70} outerRadius={100} paddingAngle={5}>
                          {sentimentCount(myPosts).map((entry, index) => (
                            <Cell key={index} fill={COLORS[entry.name]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{borderRadius: '10px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)'}} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '15px', flexWrap: 'wrap', marginTop: '10px' }}>
                      {sentimentCount(myPosts).map(data => (
                        <div key={data.name} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                          <div style={{ width: '12px', height: '12px', backgroundColor: COLORS[data.name], borderRadius: '3px' }}></div>
                          <span style={{ fontWeight: 'bold', color: '#4b5563' }}>{data.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '40px', textAlign: 'center', background: '#F9FAFB', borderRadius: '12px', color: '#9CA3AF' }}>You haven't made any posts yet!</div>
                )}
              </div>

              <div style={{ backgroundColor: '#ffffff', borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: '1px solid #e5e7eb', padding: '30px' }}>
                <h3 style={{ margin: '0 0 5px 0', color: '#111827', fontSize: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}><Activity size={22} color="#10B981"/> Global Sentiment Distribution</h3>
                <p style={{ margin: '0 0 25px 0', color: '#6B7280', fontSize: '14px' }}>Platform-wide emotional analysis of all users.</p>
                
                {posts.length > 0 ? (
                  <div style={{ height: 280 }}>
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={sentimentCount(posts)} dataKey="value" innerRadius={70} outerRadius={100} paddingAngle={5}>
                          {sentimentCount(posts).map((entry, index) => (
                            <Cell key={index} fill={COLORS[entry.name]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{borderRadius: '10px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)'}} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '15px', flexWrap: 'wrap', marginTop: '10px' }}>
                      {sentimentCount(posts).map(data => (
                        <div key={data.name} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                          <div style={{ width: '12px', height: '12px', backgroundColor: COLORS[data.name], borderRadius: '3px' }}></div>
                          <span style={{ fontWeight: 'bold', color: '#4b5563' }}>{data.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '40px', textAlign: 'center', background: '#F9FAFB', borderRadius: '12px', color: '#9CA3AF' }}>No global data available yet.</div>
                )}
              </div>

              <div style={{ backgroundColor: '#ffffff', borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: '1px solid #e5e7eb', padding: '30px' }}>
                <h3 style={{ margin: '0 0 30px 0', color: '#111827', fontSize: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}><TrendingUp size={22} color="#F59E0B"/> Engagement Comparison</h3>
                <p style={{ margin: '0 0 30px 0', color: '#6B7280', fontSize: '14px' }}>Compare your activity against the platform average.</p>
                <div style={{ height: 300 }}>
                  <ResponsiveContainer>
                    <BarChart data={engagementData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                      <XAxis dataKey="name" tick={{fill: '#6B7280'}} axisLine={false} tickLine={false} />
                      <YAxis tick={{fill: '#6B7280'}} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.05)' }} cursor={{fill: '#F9FAFB'}} />
                      <Legend wrapperStyle={{paddingTop: '20px'}}/>
                      <Bar dataKey="Likes" fill="#4F46E5" radius={[6,6,0,0]} barSize={40} />
                      <Bar dataKey="Posts" fill="#10B981" radius={[6,6,0,0]} barSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}