import React, { useState, useEffect, useCallback } from 'react';
import { 
  LogOut, Heart, MessageSquare, Trash, Activity, 
  Eye, Zap, AlertTriangle, ShieldCheck, Search, Users, RefreshCw, Plus
} from 'lucide-react';
import { 
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer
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
  if (l === 'Sarcastic') return 'Amused / Mocking';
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

export default function AdminDashboard({ onLogout, username = "24mp2281" }) {
  const [posts, setPosts] = useState([]);
  const [activeSubTab, setActiveSubTab] = useState('live_feed');
  const [isLive, setIsLive] = useState(true);
  const [isSimulating, setIsSimulating] = useState(false);

  const [userFilter, setUserFilter] = useState('all');
  const [sentimentFilter, setSentimentFilter] = useState('all');
  const [sortFilter, setSortFilter] = useState('newest');
  const [conflictsOnly, setConflictsOnly] = useState(false);

  const [showReports, setShowReports] = useState({});
  const [revealedComments, setRevealedComments] = useState({});
  const [newUser, setNewUser] = useState('');

  const loadData = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/feed`);
      const data = await res.json();
      setPosts(data);
    } catch (err) {
      console.error("Admin analytical pull error:", err);
    }
  }, []);

  useEffect(() => {
    loadData();
    let interval = null;
    if (isLive) {
      interval = setInterval(loadData, 5000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [loadData, isLive]);

  const handleSimulatePost = async () => {
    setIsSimulating(true);
    try {
      const res = await fetch(`${API_BASE}/api/simulate`, { method: 'POST' });
      if (res.ok) {
        await loadData();
      }
    } catch (err) {
      console.error("Simulation insertion failure:", err);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleDeletePost = async (id) => {
    setPosts(prev => prev.filter(p => p._id !== id));
    try {
      await fetch(`${API_BASE}/api/delete/${id}`, { method: 'DELETE' });
    } catch (err) {
      console.error("Post deletion trace runtime error:", err);
    }
  };

  const handleAddUser = (e) => {
    e.preventDefault();
    if (!newUser.trim()) return;
    alert(`User context "${newUser.trim()}" successfully provisioned to policy engine templates.`);
    setNewUser('');
  };

  const toggleReportBox = (id) => setShowReports(prev => ({ ...prev, [id]: !prev[id] }));
  const revealCommentSentiment = (key) => setRevealedComments(prev => ({ ...prev, [key]: true }));

  const uniqueUsers = Array.from(new Set(posts.map(p => p.username))).filter(Boolean);

  const totalPostsCount = posts.length;
  const overridesCount = posts.filter(p => hasConflict(p) || normalizeLabel(p.final_label) === 'Sarcastic').length;
  const resolvedCount = totalPostsCount - posts.filter(p => !p.final_label).length;

  const sentimentCount = (dataList) => {
    const counts = { Positive: 0, Negative: 0, Neutral: 0, Sarcastic: 0 };
    dataList.forEach(p => {
      const lbl = normalizeLabel(p.final_label);
      if (counts[lbl] !== undefined) counts[lbl]++;
    });
    return Object.keys(counts).map(key => ({ name: key, value: counts[key] })).filter(i => i.value > 0);
  };

  const filteredPosts = posts
    .filter(p => {
      if (userFilter !== 'all' && p.username !== userFilter) return false;
      if (sentimentFilter !== 'all' && normalizeLabel(p.final_label) !== sentimentFilter) return false;
      if (conflictsOnly && !(hasConflict(p) || normalizeLabel(p.final_label) === 'Sarcastic')) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortFilter === 'newest') return parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp);
      if (sortFilter === 'oldest') return parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp);
      if (sortFilter === 'most_liked') return (b.likes || 0) - (a.likes || 0);
      if (sortFilter === 'most_commented') return (b.comments?.length || 0) - (a.comments?.length || 0);
      return 0;
    });

  return (
    <div style={styles.dashboardLayout}>
      <header style={styles.header}>
        <div style={styles.brandGroup}>
          <Activity size={26} color="#4F46E5" />
          <div>
            <h2 style={styles.headerTitle}>SENSYS Administrator</h2>
            <span style={styles.headerSub}>Master Control Dashboard</span>
          </div>
        </div>

        <div style={styles.tabsGroup}>
          <button 
            onClick={() => setActiveSubTab('live_feed')} 
            style={{...styles.tabButton, ...(activeSubTab === 'live_feed' ? styles.activeTab : {})}}
          >
            <RefreshCw size={16} /> Live Feed
          </button>
          <button 
            onClick={() => setActiveSubTab('user_management')} 
            style={{...styles.tabButton, ...(activeSubTab === 'user_management' ? styles.activeTab : {})}}
          >
            <Users size={16} /> User Management
          </button>
        </div>
        
        <button onClick={onLogout} style={styles.signOutButton}>
          <LogOut size={16} /> Sign Out
        </button>
      </header>

      <div style={styles.mainGrid}>
        <div style={styles.leftColumn}>
          {activeSubTab === 'live_feed' ? (
            <>
              <div style={styles.controlCard}>
                <div style={styles.controlCardHeader}>
                  <div>
                    <h3 style={styles.cardTitle}>System Feed & Moderation</h3>
                    <p style={styles.cardSub}>Monitor live multimodal sentiment across the platform.</p>
                  </div>
                  <div style={styles.actionButtonGroup}>
                    <button 
                      onClick={() => setIsLive(!isLive)} 
                      style={{
                        ...styles.connectionToggle, 
                        backgroundColor: isLive ? '#f0fdf4' : '#f3f4f6',
                        color: isLive ? '#16a34a' : '#4b5563',
                        borderColor: isLive ? '#bbf7d0' : '#d1d5db'
                      }}
                    >
                      <span style={{...styles.pulseDot, backgroundColor: isLive ? '#16a34a' : '#9ca3af'}}></span>
                      {isLive ? 'Live Connection' : 'Stream Paused'}
                    </button>
                    <button 
                      onClick={handleSimulatePost} 
                      disabled={isSimulating} 
                      style={styles.simulateButton}
                    >
                      <Zap size={16} /> {isSimulating ? 'Simulating...' : 'Simulate Post'}
                    </button>
                  </div>
                </div>

                <div style={styles.filterRow}>
                  <select value={userFilter} onChange={(e) => setUserFilter(e.target.value)} style={styles.dropdown}>
                    <option value="all">All Users</option>
                    {uniqueUsers.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>

                  <select value={sentimentFilter} onChange={(e) => setSentimentFilter(e.target.value)} style={styles.dropdown}>
                    <option value="all">All Sentiments</option>
                    <option value="Positive">Positive</option>
                    <option value="Negative">Negative</option>
                    <option value="Neutral">Neutral</option>
                    <option value="Sarcastic">Sarcastic</option>
                  </select>

                  <select value={sortFilter} onChange={(e) => setSortFilter(e.target.value)} style={styles.dropdown}>
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                    <option value="most_liked">Most Liked</option>
                    <option value="most_commented">Most Commented</option>
                  </select>

                  <button 
                    onClick={() => setConflictsOnly(!conflictsOnly)}
                    style={{
                      ...styles.conflictToggle,
                      backgroundColor: conflictsOnly ? '#7f1d1d' : '#ffffff',
                      color: conflictsOnly ? '#ffffff' : '#374151',
                      borderColor: conflictsOnly ? '#7f1d1d' : '#d1d5db'
                    }}
                  >
                    <AlertTriangle size={15} /> Show Conflicts Only
                  </button>
                </div>
              </div>

              {filteredPosts.length === 0 ? (
                <div style={styles.emptyContainer}>
                  <Search size={40} color="#9ca3af" />
                  <h3 style={styles.emptyTitle}>No matching entries under active engine scopes</h3>
                </div>
              ) : (
                filteredPosts.map(post => {
                  const hasText = post.text && post.text.trim().length > 0;
                  const hasVision = post.media_type === 'image' || post.media_type === 'video';
                  const hasAudio = post.media_type === 'video';

                  const tLabel = hasText ? (post.text_label || 'None') : 'None';
                  const vLabel = hasVision ? (post.vision_label || 'None') : 'None';
                  const aLabel = hasAudio ? (post.audio_label || 'None') : 'None';
                  const fLabel = post.final_label || 'Neutral';

                  const tScore = post.text_score ?? 0.0;
                  const vScore = post.vision_score ?? 0.0;
                  const aScore = post.audio_score ?? 0.0;
                  
                  let scores = [];
                  if (hasText) scores.push(tScore);
                  if (hasVision) scores.push(vScore);
                  if (hasAudio) scores.push(aScore);
                  const maxScore = scores.length > 0 ? Math.max(...scores) : 0.0;

                  const isReportOpen = showReports[post._id];
                  const isConflictState = hasConflict(post) || normalizeLabel(fLabel) === 'Sarcastic';
                  const commSentiment = getCommunitySentiment(post.comments);

                  return (
                    <article key={post._id} style={styles.postCard}>
                      <div style={styles.postHeader}>
                        <div style={styles.userInfoWrapper}>
                          <div style={styles.avatarMock}>{post.username.charAt(0).toUpperCase()}</div>
                          <div>
                            <strong style={styles.profileName}>{post.username}</strong>
                            <div style={styles.profileTimestamp}>{post.timestamp}</div>
                          </div>
                        </div>
                        <button onClick={() => handleDeletePost(post._id)} style={styles.deletePostButton}>
                          <Trash size={16} />
                        </button>
                      </div>

                      <div style={styles.layerBadgesWrapper}>
                        {hasText && <span style={styles.layerBadge}>TXT: {normalizeLabel(tLabel).toUpperCase()}</span>}
                        {hasVision && <span style={styles.layerBadge}>VIS: {normalizeLabel(vLabel).toUpperCase()}</span>}
                        {hasAudio && <span style={styles.layerBadge}>AUD: {normalizeLabel(aLabel).toUpperCase()}</span>}
                      </div>

                      {hasText && <p style={styles.postText}>{post.text}</p>}
                      
                      {hasVision && (
                        <div style={styles.mediaContainer}>
                          {post.media_type === 'image' 
                            ? <img src={`${API_BASE}/${post.media_url}`} alt="Simulation Asset" style={styles.imageAsset} />
                            : <video src={`${API_BASE}/${post.media_url}`} controls style={styles.videoAsset} />
                          }
                        </div>
                      )}

                      <div style={styles.predictionRow}>
                        <span style={{ fontSize: '14px', fontWeight: 'bold', color: COLORS[normalizeLabel(fLabel)], display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Zap size={16}/> SENSYS Prediction: {normalizeLabel(fLabel).toUpperCase()}
                        </span>
                        <button onClick={() => toggleReportBox(post._id)} style={styles.deepDiveToggle}>
                          <Activity size={14} /> {isReportOpen ? 'Hide Report' : 'View Deep Dive'}
                        </button>
                      </div>

                      {isConflictState && (
                        <div style={styles.inlineSystemNote}>
                          <AlertTriangle size={16} color="#be123c" />
                          <span>System Note: Cognitive AI Intervention Applied</span>
                        </div>
                      )}

                      {isReportOpen && (
                        <div style={styles.diagnosticBlock}>
                          <div style={styles.diagnosticHeader}>
                            <strong style={{ fontSize: '13px', letterSpacing: '0.5px' }}>SENSYS AI DIAGNOSTIC REPORT</strong>
                            <span style={styles.modeIndicator}>MODES: {hasText ? 'TEXT ' : ''}{hasVision ? 'VIS ' : ''}{hasAudio ? 'AUD' : ''}</span>
                          </div>

                          <div style={styles.diagnosticContainer}>
                            <div style={styles.gridTwoColumns}>
                              <div style={styles.metricWidget}>
                                <span style={styles.widgetLabel}>1. AI Fusion Decision</span>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '6px' }}>
                                  <div style={{ fontSize: '20px', fontWeight: '900', color: COLORS[normalizeLabel(fLabel)] }}>{normalizeLabel(fLabel).toUpperCase()}</div>
                                  <div style={{ fontSize: '14px', fontWeight: 'bold', color: '#475569' }}>({formatPercent(maxScore)})</div>
                                </div>
                                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>Profile: {getEmotion(fLabel)}</div>
                              </div>

                              <div style={styles.metricWidget}>
                                <span style={styles.widgetLabel}>Community Vibe</span>
                                <div style={{ fontSize: '20px', fontWeight: 'bold', color: COLORS[commSentiment.label] || '#111827', marginTop: '6px' }}>
                                  {commSentiment.total > 0 ? `${commSentiment.label.toUpperCase()} (${formatPercent(commSentiment.score)})` : 'NO DATA'}
                                </div>
                              </div>
                            </div>

                            <span style={styles.sectionLabel}>2. INDEPENDENT MODALITY ANALYSIS</span>
                            <div style={styles.modalityListBlock}>
                              {hasText && (
                                <div>
                                  <div style={styles.progressLabelRow}>
                                    <span>📝 Text Engine (NLP)</span>
                                    <strong style={{color: COLORS[normalizeLabel(tLabel)]}}>{normalizeLabel(tLabel)} ({formatPercent(tScore)})</strong>
                                  </div>
                                  <div style={styles.progressTrack}><div style={{ width: `${tScore * 100}%`, backgroundColor: COLORS[normalizeLabel(tLabel)], height: '100%' }}></div></div>
                                </div>
                              )}
                              {hasVision && (
                                <div>
                                  <div style={styles.progressLabelRow}>
                                    <span>👁️ Vision Engine (DeepFace)</span>
                                    <strong style={{color: COLORS[normalizeLabel(vLabel)]}}>{normalizeLabel(vLabel)} ({formatPercent(vScore)})</strong>
                                  </div>
                                  <div style={styles.progressTrack}><div style={{ width: `${vScore * 100}%`, backgroundColor: COLORS[normalizeLabel(vLabel)], height: '100%' }}></div></div>
                                </div>
                              )}
                              {hasAudio && (
                                <div>
                                  <div style={styles.progressLabelRow}>
                                    <span>🎵 Acoustic Profile (Wav2Vec)</span>
                                    <strong style={{color: COLORS[normalizeLabel(aLabel)]}}>{normalizeLabel(aLabel)} ({formatPercent(aScore)})</strong>
                                  </div>
                                  <div style={styles.progressTrack}><div style={{ width: `${aScore * 100}%`, backgroundColor: COLORS[normalizeLabel(aLabel)], height: '100%' }}></div></div>
                                </div>
                              )}
                            </div>

                            {post.fusion_note && (
                              <div style={{ marginTop: '16px' }}>
                                <span style={styles.widgetLabel}>3. COGNITIVE LLM REASONING</span>
                                <div style={styles.fusionNoteContent}>"{post.fusion_note.replace('Cognitive Fusion: ', '')}"</div>
                              </div>
                            )}

                            <div style={{ marginTop: '16px' }}>
                              <div style={{ ...styles.conflictStatusBanner, backgroundColor: isConflictState ? '#fff1f2' : '#f0fdf4', borderColor: isConflictState ? '#ffe4e6' : '#dcfce7' }}>
                                {isConflictState ? <AlertTriangle size={18} color="#e11d48"/> : <ShieldCheck size={18} color="#16a34a"/>}
                                <span style={{ color: isConflictState ? '#be123c' : '#15803d', fontSize: '13px' }}>
                                  {isConflictState ? <strong>SYSTEM OVERRIDE / CONFLICT:</strong> : <strong>MODALITY SYNERGY:</strong>}
                                  {isConflictState ? " Discrepancy detected between standard modality nodes. Cognitive loop overrode baseline thresholds." : " All modality processing threads successfully aligned."}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      <div style={styles.postCardFooter}>
                        <div style={styles.footerMetricIcon}><Heart size={16} /> {post.likes || 0}</div>
                        <div style={styles.footerMetricIcon}><MessageSquare size={16} /> {post.comments?.length || 0}</div>
                      </div>

                      {post.comments && post.comments.length > 0 && (
                        <div style={styles.commentsListWrapper}>
                          {post.comments.map((comment, cIdx) => {
                            const key = `${post._id}_${cIdx}`;
                            const isRevealed = revealedComments[key];
                            const cLabel = normalizeLabel(comment.sentiment_label);

                            return (
                              <div key={cIdx} style={styles.commentItemNode}>
                                <div>
                                  <strong style={{ fontSize: '13px', color: '#111827' }}>{comment.username}</strong>
                                  <p style={styles.commentItemText}>{comment.text}</p>
                                </div>
                                {isRevealed ? (
                                  <span style={{...styles.commentLabelBadge, backgroundColor: `${COLORS[cLabel]}15`, color: COLORS[cLabel], borderColor: `${COLORS[cLabel]}40`}}>
                                    {cLabel.toUpperCase()}
                                  </span>
                                ) : (
                                  <button onClick={() => revealCommentSentiment(key)} style={styles.revealCommentButton}>
                                    <Eye size={12} /> Reveal
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </>
          ) : (
            <div style={styles.controlCard}>
              <h3 style={styles.cardTitle}>User Directory & Node Provisioning</h3>
              <p style={styles.cardSub}>Register, audit, or restrict network handles accessing SENSYS inference pipelines.</p>
              
              <form onSubmit={handleAddUser} style={styles.addUserForm}>
                <input 
                  type="text" 
                  placeholder="Enter unique new system identifier..." 
                  value={newUser}
                  onChange={(e) => setNewUser(e.target.value)}
                  style={styles.formInput} 
                  required
                />
                <button type="submit" style={styles.addUserButton}>
                  <Plus size={16} /> Add User
                </button>
              </form>

              <div style={styles.tableResponsiveContainer}>
                <table style={styles.directoryTable}>
                  <thead>
                    <tr style={styles.tableHeaderRow}>
                      <th style={styles.tableHeaderCell}>System Username</th>
                      <th style={styles.tableHeaderCell}>Pipeline Footprint</th>
                      <th style={styles.tableHeaderCell}>Actions Scope</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uniqueUsers.map(user => {
                      const count = posts.filter(p => p.username === user).length;
                      return (
                        <tr key={user} style={styles.tableBodyRow}>
                          <td style={styles.tableBodyCell}><strong>{user}</strong></td>
                          <td style={styles.tableBodyCell}>{count} analytics payloads injected</td>
                          <td style={styles.tableBodyCell}>
                            <button onClick={() => setUserFilter(user)} style={styles.actionInlineLink}>View Posts</button>
                            <button onClick={() => alert('Access restriction policies require identity provider scope authority.')} style={styles.actionInlineDelete}>Restrict</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div style={styles.rightColumn}>
          <div style={styles.statsCountersContainer}>
            <div style={styles.counterCard}>
              <span style={styles.counterLabel}>TOTAL POSTS</span>
              <div style={styles.counterValue}>{totalPostsCount}</div>
            </div>
            <div style={styles.counterCard}>
              <span style={styles.counterLabel}>RESOLVED</span>
              <div style={{...styles.counterValue, color: '#10b981'}}>{resolvedCount}</div>
            </div>
            <div style={styles.counterCard}>
              <span style={styles.counterLabel}>OVERRIDES</span>
              <div style={{...styles.counterValue, color: '#8b5cf6'}}>{overridesCount}</div>
            </div>
          </div>

          <div style={styles.chartWidgetCard}>
            <h4 style={styles.rightPanelHeading}>Global Sentiment Distribution</h4>
            {posts.length > 0 ? (
              <div style={{ height: 240, position: 'relative' }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie 
                      data={sentimentCount(posts)} 
                      dataKey="value" 
                      innerRadius={65} 
                      outerRadius={95} 
                      startAngle={180} 
                      endAngle={0} 
                      paddingAngle={4}
                    >
                      {sentimentCount(posts).map((entry, idx) => (
                        <Cell key={idx} fill={COLORS[entry.name]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={styles.chartTooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>

                <div style={styles.chartLegendGrid}>
                  {sentimentCount(posts).map(data => (
                    <div key={data.name} style={styles.legendFlexItem}>
                      <div style={{ width: '10px', height: '10px', backgroundColor: COLORS[data.name], borderRadius: '2px' }}></div>
                      <span style={{ fontWeight: 'bold', color: '#475569' }}>{data.name} ({data.value})</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={styles.chartFallbackPlaceholder}>Awaiting operational metadata logs...</div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

const styles = {
  dashboardLayout: {
    minHeight: '100vh',
    backgroundColor: '#f8fafc',
    fontFamily: '"Inter", -apple-system, sans-serif'
  },
  header: {
    height: '74px',
    backgroundColor: '#ffffff',
    borderBottom: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 40px',
    position: 'sticky',
    top: 0,
    zIndex: 100
  },
  brandGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px'
  },
  headerTitle: {
    margin: 0,
    fontSize: '17px',
    fontWeight: 800,
    color: '#0f172a',
    letterSpacing: '-0.3px'
  },
  headerSub: {
    fontSize: '12px',
    color: '#64748b',
    fontWeight: 500
  },
  tabsGroup: {
    display: 'flex',
    background: '#f1f5f9',
    padding: '4px',
    borderRadius: '10px',
    gap: '4px'
  },
  tabButton: {
    border: 'none',
    background: 'transparent',
    padding: '8px 16px',
    borderRadius: '8px',
    fontSize: '13px',
    fontWeight: 600,
    color: '#64748b',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    transition: 'all 0.15s ease'
  },
  activeTab: {
    background: '#ffffff',
    color: '#4F46E5',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
  },
  signOutButton: {
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    padding: '8px 16px',
    fontSize: '13px',
    fontWeight: 600,
    color: '#334155',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  mainGrid: {
    display: 'flex',
    gap: '32px',
    padding: '32px 40px',
    maxWidth: '1440px',
    margin: '0 auto',
    alignItems: 'flex-start'
  },
  leftColumn: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: '24px'
  },
  rightColumn: {
    width: '360px',
    position: 'sticky',
    top: '106px',
    display: 'flex',
    flexDirection: 'column',
    gap: '24px'
  },
  controlCard: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #e2e8f0',
    padding: '24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
  },
  controlCardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '20px'
  },
  cardTitle: {
    margin: 0,
    fontSize: '16px',
    fontWeight: 700,
    color: '#0f172a'
  },
  cardSub: {
    margin: '4px 0 0 0',
    fontSize: '13px',
    color: '#64748b'
  },
  actionButtonGroup: {
    display: 'flex',
    gap: '12px'
  },
  connectionToggle: {
    border: '1px solid',
    borderRadius: '8px',
    padding: '8px 14px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  pulseDot: {
    width: '7px',
    height: '7px',
    borderRadius: '50%'
  },
  simulateButton: {
    backgroundColor: '#4F46E5',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    padding: '8px 16px',
    fontSize: '12px',
    fontWeight: 700,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  filterRow: {
    display: 'flex',
    gap: '12px',
    borderTop: '1px solid #f1f5f9',
    paddingTop: '16px',
    flexWrap: 'wrap'
  },
  dropdown: {
    padding: '8px 12px',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    fontSize: '13px',
    fontWeight: 500,
    color: '#334155',
    backgroundColor: '#ffffff',
    outline: 'none'
  },
  conflictToggle: {
    background: '#ffffff',
    border: '1px solid',
    borderRadius: '8px',
    padding: '8px 14px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    marginLeft: 'auto'
  },
  postCard: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #e2e8f0',
    padding: '24px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.01)'
  },
  postHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '14px'
  },
  userInfoWrapper: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px'
  },
  avatarMock: {
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    backgroundColor: '#f1f5f9',
    color: '#475569',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 700,
    fontSize: '15px'
  },
  profileName: {
    fontSize: '15px',
    color: '#0f172a'
  },
  profileTimestamp: {
    fontSize: '12px',
    color: '#94a3b8',
    marginTop: '1px'
  },
  deletePostButton: {
    background: 'transparent',
    border: 'none',
    color: '#94a3b8',
    cursor: 'pointer',
    padding: '6px',
    borderRadius: '6px'
  },
  layerBadgesWrapper: {
    display: 'flex',
    gap: '6px',
    marginBottom: '14px'
  },
  layerBadge: {
    fontSize: '11px',
    fontWeight: 700,
    color: '#475569',
    backgroundColor: '#f1f5f9',
    padding: '3px 8px',
    borderRadius: '4px'
  },
  postText: {
    fontSize: '15px',
    color: '#334155',
    lineHeight: '1.5',
    margin: '0 0 16px 0'
  },
  mediaContainer: {
    marginBottom: '16px',
    borderRadius: '10px',
    overflow: 'hidden',
    border: '1px solid #f1f5f9'
  },
  imageAsset: {
    width: '100%',
    maxHeight: '400px',
    objectFit: 'contain',
    backgroundColor: '#fafafa'
  },
  videoAsset: {
    width: '100%',
    maxHeight: '400px',
    backgroundColor: '#000000'
  },
  predictionRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    padding: '12px 16px',
    borderRadius: '10px'
  },
  deepDiveToggle: {
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '6px',
    padding: '6px 12px',
    fontSize: '12px',
    fontWeight: 600,
    color: '#475569',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  inlineSystemNote: {
    marginTop: '12px',
    backgroundColor: '#fff1f2',
    border: '1px solid #ffe4e6',
    borderRadius: '10px',
    padding: '10px 14px',
    fontSize: '13px',
    fontWeight: 600,
    color: '#be123c',
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  postCardFooter: {
    display: 'flex',
    gap: '20px',
    borderTop: '1px solid #f1f5f9',
    paddingTop: '14px',
    marginTop: '14px'
  },
  counterLabel: {
    fontSize: '11px',
    fontWeight: 'bold',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: '0.5px'
  },
  counterValue: {
    fontSize: '24px',
    fontWeight: 900,
    color: '#111827',
    marginTop: '4px'
  },
  diagnosticBlock: {
    border: '1px solid #E5E7EB',
    borderRadius: '12px',
    overflow: 'hidden',
    background: '#FFFFFF',
    marginTop: '16px'
  },
  diagnosticHeader: {
    backgroundColor: '#1E293B',
    color: 'white',
    padding: '12px 16px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  modeIndicator: {
    fontSize: '10px',
    background: '#334155',
    padding: '3px 6px',
    borderRadius: '4px',
    fontWeight: 'bold'
  },
  diagnosticContainer: {
    padding: '16px'
  },
  gridTwoColumns: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '12px',
    marginBottom: '16px'
  },
  metricWidget: {
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    padding: '12px',
    background: '#FFFFFF'
  },
  widgetLabel: {
    fontSize: '11px',
    color: '#64748B',
    fontWeight: 'bold',
    textTransform: 'uppercase'
  },
  sectionLabel: {
    fontSize: '11px',
    color: '#475569',
    display: 'block',
    margin: '0 0 8px 0',
    letterSpacing: '0.5px',
    fontWeight: 'bold'
  },
  modalityListBlock: {
    background: '#FFFFFF',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    padding: '14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    marginBottom: '16px'
  },
  progressLabelRow: {
    display: 'flex',
    justifyContent: 'space-between',
    marginBottom: '4px',
    fontSize: '13px'
  },
  progressTrack: {
    width: '100%',
    background: '#E5E7EB',
    height: '6px',
    borderRadius: '3px',
    overflow: 'hidden'
  },
  fusionNoteContent: {
    background: '#F8FAFC',
    padding: '12px 14px',
    borderRadius: '8px',
    marginTop: '6px',
    border: '1px solid #E5E7EB',
    fontSize: '13px',
    color: '#374151',
    fontStyle: 'italic',
    lineHeight: '1.4'
  },
  conflictStatusBanner: {
    padding: '12px 14px',
    borderRadius: '8px',
    border: '1px solid',
    display: 'flex',
    alignItems: 'center',
    gap: '10px'
  },
  footerMetricIcon: {
    color: '#6B7280',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '13px',
    fontWeight: 600
  },
  commentsListWrapper: {
    marginTop: '16px',
    background: '#F9FAFB',
    padding: '16px',
    borderRadius: '10px',
    border: '1px solid #E5E7EB',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px'
  },
  commentItemNode: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    borderBottom: '1px solid #E5E7EB',
    paddingBottom: '10px'
  },
  commentItemText: {
    fontSize: '14px',
    color: '#4B5563',
    margin: '4px 0 0 0',
    lineHeight: '1.4'
  },
  commentLabelBadge: {
    fontSize: '10px',
    fontWeight: 'bold',
    padding: '3px 8px',
    borderRadius: '4px',
    border: '1px solid',
    whiteSpace: 'nowrap'
  },
  revealCommentButton: {
    background: '#EEF2FF',
    color: '#4F46E5',
    border: '1px solid #C7D2FE',
    borderRadius: '6px',
    padding: '4px 10px',
    fontSize: '11px',
    fontWeight: 'bold',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '4px'
  },
  statsCountersContainer: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr 1fr',
    gap: '12px',
    width: '100%'
  },
  counterCard: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '12px',
    padding: '16px',
    textAlign: 'center',
    boxShadow: '0 1px 3px rgba(0,0,0,0.01)'
  },
  chartWidgetCard: {
    backgroundColor: '#ffffff',
    borderRadius: '20px',
    border: '1px solid #e5e7eb',
    padding: '24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.01)'
  },
  rightPanelHeading: {
    margin: '0 0 16px 0',
    color: '#0f172a',
    fontSize: '15px',
    fontWeight: 700
  },
  chartTooltipStyle: {
    borderRadius: '10px',
    border: 'none',
    boxShadow: '0 4px 15px rgba(0,0,0,0.1)'
  },
  chartLegendGrid: {
    display: 'flex',
    justifyContent: 'center',
    gap: '12px',
    flexWrap: 'wrap',
    marginTop: '0px',
    position: 'absolute',
    bottom: '10px',
    width: '100%'
  },
  legendFlexItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '12px'
  },
  chartFallbackPlaceholder: {
    padding: '40px',
    textAlign: 'center',
    background: '#f8fafc',
    borderRadius: '12px',
    color: '#94a3b8',
    fontSize: '13px'
  },
  addUserForm: {
    display: 'flex',
    gap: '12px',
    marginBottom: '20px',
    marginTop: '16px'
  },
  formInput: {
    flex: 1,
    padding: '10px 14px',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    fontSize: '14px',
    outline: 'none'
  },
  addUserButton: {
    backgroundColor: '#10b981',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    padding: '0 16px',
    fontSize: '13px',
    fontWeight: 700,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  tableResponsiveContainer: {
    border: '1px solid #e2e8f0',
    borderRadius: '10px',
    overflow: 'hidden'
  }
};