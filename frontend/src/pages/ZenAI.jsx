import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Plus,
  Send,
  Square,
  Trash2,
  MessageSquare,
  Copy,
  Check,
  Volume2,
  VolumeX,
  RotateCcw,
  Globe,
  Mic,
  MicOff,
  PanelLeftClose,
  PanelLeftOpen,
  ExternalLink,
  Code2,
  BookOpen,
  MapPin,
  PenTool,
  ThumbsUp,
  ThumbsDown,
  Search,
  LocateFixed,
} from 'lucide-react';
import ZenMarkdown from '../components/zen/ZenMarkdown';
import { Badge } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';
import { useUserLocation } from '../context/LocationContext';

const STORAGE_KEY = 'zen_ai_conversations_v1';

const MODES = [
  { id: 'fast', label: 'Fast', desc: 'Crisp, direct responses' },
  { id: 'research', label: 'Research', desc: 'Live web & Wikipedia citations' },
  { id: 'location', label: 'Location Expert', desc: 'Local civic & GIS focus' },
];

const LANGUAGES = ['English', 'Tamil', 'Hindi', 'Malayalam', 'Kannada'];

const STARTER_PROMPTS = [
  {
    icon: Code2,
    color: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/20',
    title: 'Code & Build',
    prompt: 'Write a clean React hook to debounce search input with TypeScript examples.',
  },
  {
    icon: BookOpen,
    color: 'text-blue-500 bg-blue-500/10 border-blue-500/20',
    title: 'Research & Explain',
    prompt: 'Explain how Retrieval-Augmented Generation (RAG) reduces AI hallucinations in simple steps.',
  },
  {
    icon: MapPin,
    color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
    title: 'Location Intelligence',
    prompt: 'Give me an overview of Chennai — geography, history, infrastructure, and culture.',
  },
  {
    icon: PenTool,
    color: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
    title: 'Write & Draft',
    prompt: 'Draft a clear, professional public notice announcing a community clean-up drive this Sunday.',
  },
];

function createConversation(title = 'New Chat') {
  return {
    id: `zen-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    updatedAt: Date.now(),
    messages: [],
  };
}

function loadConversations() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return [createConversation()];
}

export default function ZenAI() {
  const { toast } = useToast();
  const { userLocation } = useUserLocation();

  const [conversations, setConversations] = useState(loadConversations);
  const [activeId, setActiveId] = useState(() => loadConversations()[0]?.id || '');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarSearch, setSidebarSearch] = useState('');

  const [input, setInput] = useState('');
  const [mode, setMode] = useState('fast');
  const [language, setLanguage] = useState('English');
  const [webSearch, setWebSearch] = useState(true);
  const [attachGps, setAttachGps] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [engineStatus, setEngineStatus] = useState({
    active_engine: 'Zen AI',
    llm_configured: null,
  });

  const [copiedMsgId, setCopiedMsgId] = useState('');
  const [speakingMsgId, setSpeakingMsgId] = useState('');
  const [listening, setListening] = useState(false);
  const [feedback, setFeedback] = useState({});

  const abortRef = useRef(null);
  const recognitionRef = useRef(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) || conversations[0],
    [conversations, activeId]
  );

  // Persist conversations
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations.slice(0, 40)));
    } catch {
      // ignore quota errors
    }
  }, [conversations]);

  // Fetch Zen AI engine status once
  useEffect(() => {
    fetch('/api/zen-ai', { method: 'GET', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.active_engine) setEngineStatus(d);
      })
      .catch(() => {});
  }, []);

  // Scroll to bottom on new messages
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeConversation?.messages?.length, generating]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [input]);

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId('');
  };

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const handleNewChat = () => {
    abortRef.current?.abort();
    setGenerating(false);
    const fresh = createConversation();
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setInput('');
    textareaRef.current?.focus();
  };

  const handleDeleteChat = (id, e) => {
    e.stopPropagation();
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length === 0) {
        const fresh = createConversation();
        setActiveId(fresh.id);
        return [fresh];
      }
      if (activeId === id) {
        setActiveId(next[0].id);
      }
      return next;
    });
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setGenerating(false);
  };

  const sendMessage = async (promptOverride = null, historyOverride = null) => {
    const text = String(promptOverride ?? input).trim();
    if (!text || generating) return;

    const targetId = activeConversation?.id || conversations[0]?.id;
    const baseMessages = historyOverride ?? (activeConversation?.messages || []);
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
    };

    const nextMessages = [...baseMessages, userMsg];
    setInput('');
    setGenerating(true);

    setConversations((prev) =>
      prev.map((c) =>
        c.id === targetId
          ? {
              ...c,
              title: baseMessages.length === 0 ? text.slice(0, 42) : c.title,
              updatedAt: Date.now(),
              messages: nextMessages,
            }
          : c
      )
    );

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/zen-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
          mode,
          language,
          webSearch: webSearch || mode === 'research',
          userLocation: attachGps && userLocation?.name ? userLocation : null,
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Zen AI returned HTTP ${res.status}`);
      }

      const aiMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply || 'I could not generate a response.',
        model: data.model || 'Zen AI',
        provider: data.provider || 'zen',
        sources: Array.isArray(data.sources) ? data.sources : [],
        timestamp: Date.now(),
      };

      if (data.model) {
        setEngineStatus((s) => ({
          ...s,
          active_engine: data.model,
          llm_configured: data.provider === 'gemini' || data.provider === 'openai',
        }));
      }

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? { ...c, updatedAt: Date.now(), messages: [...nextMessages, aiMsg] }
            : c
        )
      );
    } catch (err) {
      if (err.name === 'AbortError') {
        toast({ title: 'Stopped', description: 'Generation stopped.', variant: 'info' });
      } else {
        const errMsg = {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: `Sorry, I ran into a connection issue: **${err.message || 'Unable to reach Zen AI service.'}**\n\nPlease try again in a moment.`,
          model: 'Zen AI · Error',
          sources: [],
          timestamp: Date.now(),
        };
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetId
              ? { ...c, updatedAt: Date.now(), messages: [...nextMessages, errMsg] }
              : c
          )
        );
      }
    } finally {
      setGenerating(false);
      abortRef.current = null;
    }
  };

  const handleRegenerate = (msgIndex) => {
    if (generating || !activeConversation) return;
    const prevMsgs = activeConversation.messages.slice(0, msgIndex);
    const lastUser = [...prevMsgs].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const historyBeforeLastUser = prevMsgs.slice(0, prevMsgs.lastIndexOf(lastUser));
    sendMessage(lastUser.content, historyBeforeLastUser);
  };

  const handleCopyMessage = async (msg) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      toast({ title: 'Copied', description: 'Response copied to clipboard.', variant: 'success' });
      setTimeout(() => setCopiedMsgId(''), 1500);
    } catch {
      toast({ title: 'Copy Failed', description: 'Clipboard permission unavailable.', variant: 'warning' });
    }
  };

  const handleSpeak = (msg) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      toast({ title: 'Not Supported', description: 'Voice playback is unavailable in this browser.', variant: 'warning' });
      return;
    }
    if (speakingMsgId === msg.id) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    const plain = String(msg.content || '').replace(/```[\s\S]*?```/g, ' code block ').replace(/[#*`>_]/g, '');
    const utter = new SpeechSynthesisUtterance(plain);
    utter.onend = () => setSpeakingMsgId('');
    utter.onerror = () => setSpeakingMsgId('');
    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const toggleVoiceInput = () => {
    const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) {
      toast({ title: 'Not Supported', description: 'Voice dictation is not supported in this browser.', variant: 'warning' });
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = language === 'Tamil' ? 'ta-IN' : language === 'Hindi' ? 'hi-IN' : language === 'Malayalam' ? 'ml-IN' : language === 'Kannada' ? 'kn-IN' : 'en-IN';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const filteredConversations = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, sidebarSearch]);

  const messages = activeConversation?.messages || [];

  return (
    <div className="max-w-[1600px] mx-auto px-2 sm:px-4 py-3 sm:py-4">
      <div className="flex h-[calc(100vh-148px)] min-h-[580px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-sm">
        {/* Conversation History Sidebar */}
        <AnimatePresence initial={false}>
          {sidebarOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 272, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="hidden md:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 overflow-hidden"
            >
              <div className="p-3 space-y-2.5 border-b border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 text-white text-xs font-bold shadow-sm transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Chat</span>
                </button>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="search"
                    value={sidebarSearch}
                    onChange={(e) => setSidebarSearch(e.target.value)}
                    placeholder="Search chats..."
                    aria-label="Search Zen AI conversations"
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                <p className="px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                  Recent Chats ({filteredConversations.length})
                </p>
                {filteredConversations.map((chat) => {
                  const active = chat.id === activeConversation?.id;
                  return (
                    <div
                      key={chat.id}
                      onClick={() => setActiveId(chat.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setActiveId(chat.id)}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                        active
                          ? 'bg-blue-600/10 text-blue-700 dark:text-cyan-300 border border-blue-500/25 font-semibold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/70 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-75" />
                        <span className="truncate">{chat.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteChat(chat.id, e)}
                        title="Delete chat"
                        aria-label={`Delete ${chat.title}`}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/15 hover:text-rose-500 transition-all shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="p-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">Zen AI</span>
                  <Badge variant={engineStatus.llm_configured ? 'success' : 'info'} dot>
                    {engineStatus.llm_configured ? 'LLM Live' : 'Open-Data'}
                  </Badge>
                </div>
                <p className="text-[10px] truncate">{engineStatus.active_engine}</p>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Main Chat Surface */}
        <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-slate-950">
          {/* Top Bar */}
          <div className="px-3 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                aria-label="Toggle chat sidebar"
                className="hidden md:inline-flex p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="New chat"
                className="md:hidden p-1.5 rounded-lg bg-blue-600 text-white"
              >
                <Plus className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 via-cyan-500 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="leading-tight">
                  <h1 className="font-display font-extrabold text-sm text-slate-900 dark:text-white tracking-tight">
                    Zen AI
                  </h1>
                  <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[180px] sm:max-w-none">
                    {engineStatus.active_engine}
                  </p>
                </div>
              </div>
            </div>

            {/* Mode + Language Selectors */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-800">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    title={m.desc}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      mode === m.id
                        ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-cyan-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Response language"
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-cyan-500"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Messages Viewport */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 custom-scrollbar">
            {messages.length === 0 ? (
              <div className="max-w-3xl mx-auto h-full flex flex-col items-center justify-center text-center space-y-8 py-8">
                <div className="space-y-3">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-blue-600 via-cyan-500 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-cyan-500/20">
                    <Sparkles className="w-8 h-8" />
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    How can Zen AI help you today?
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                    Ask anything — code, explain concepts, draft reports, research topics with live citations, or explore places in 5 languages.
                  </p>
                </div>

                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                  {STARTER_PROMPTS.map((sp) => {
                    const Icon = sp.icon;
                    return (
                      <button
                        key={sp.title}
                        type="button"
                        onClick={() => sendMessage(sp.prompt)}
                        className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-cyan-500/50 hover:bg-white dark:hover:bg-slate-900 transition-all group space-y-2"
                      >
                        <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${sp.color}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-cyan-400 transition-colors">
                          {sp.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {sp.prompt}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-6">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16 }}
                      className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 via-cyan-500 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0 mt-0.5">
                          <Sparkles className="w-4 h-4" />
                        </div>
                      )}

                      <div className={`${isUser ? 'max-w-[82%]' : 'flex-1 min-w-0'} space-y-2`}>
                        {isUser ? (
                          <div className="px-4 py-3 rounded-2xl rounded-tr-sm bg-blue-600 text-white text-sm leading-relaxed whitespace-pre-wrap shadow-sm">
                            {msg.content}
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              <span className="text-slate-900 dark:text-white font-bold">Zen AI</span>
                              {msg.model && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                  {msg.model.replace(/^Zen AI · /, '')}
                                </span>
                              )}
                            </div>

                            <ZenMarkdown content={msg.content} />

                            {/* Source Citations */}
                            {Array.isArray(msg.sources) && msg.sources.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {msg.sources.map((src, si) => (
                                  <a
                                    key={si}
                                    href={src.url || '#'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-semibold text-slate-700 dark:text-slate-300 hover:border-cyan-500 hover:text-cyan-500 transition-colors max-w-[240px]"
                                  >
                                    <Globe className="w-3 h-3 shrink-0 text-cyan-500" />
                                    <span className="truncate">{src.title}</span>
                                    {src.url && <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />}
                                  </a>
                                ))}
                              </div>
                            )}

                            {/* Message Action Bar */}
                            <div className="flex items-center gap-1 pt-0.5 text-slate-400">
                              <button
                                type="button"
                                onClick={() => handleCopyMessage(msg)}
                                title="Copy response"
                                aria-label="Copy response"
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-white transition-colors"
                              >
                                {copiedMsgId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSpeak(msg)}
                                title={speakingMsgId === msg.id ? 'Stop reading' : 'Read aloud'}
                                aria-label={speakingMsgId === msg.id ? 'Stop reading' : 'Read aloud'}
                                className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                                  speakingMsgId === msg.id ? 'text-cyan-500' : 'hover:text-slate-700 dark:hover:text-white'
                                }`}
                              >
                                {speakingMsgId === msg.id ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegenerate(idx)}
                                disabled={generating}
                                title="Regenerate response"
                                aria-label="Regenerate response"
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-white transition-colors disabled:opacity-40"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setFeedback((f) => ({ ...f, [msg.id]: 'up' }))}
                                aria-label="Helpful"
                                className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                                  feedback[msg.id] === 'up' ? 'text-emerald-500' : 'hover:text-emerald-500'
                                }`}
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setFeedback((f) => ({ ...f, [msg.id]: 'down' }))}
                                aria-label="Not helpful"
                                className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                                  feedback[msg.id] === 'down' ? 'text-rose-500' : 'hover:text-rose-500'
                                }`}
                              >
                                <ThumbsDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}

                {generating && (
                  <div className="flex gap-3 items-start">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 via-cyan-500 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
                      <Sparkles className="w-4 h-4 animate-pulse" />
                    </div>
                    <div className="flex items-center gap-2 pt-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="flex gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-bounce" style={{ animationDelay: '300ms' }} />
                      </span>
                      <span>Zen AI is thinking...</span>
                    </div>
                  </div>
                )}

                <div ref={endRef} />
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="px-3 sm:px-6 pb-3 pt-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
            <div className="max-w-3xl mx-auto space-y-2">
              <div className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus-within:border-cyan-500 focus-within:ring-2 focus-within:ring-cyan-500/15 transition-all p-2">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Message Zen AI... (Shift+Enter for new line)"
                  aria-label="Message Zen AI"
                  className="w-full resize-none bg-transparent px-2.5 py-1.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none max-h-44 custom-scrollbar"
                />

                <div className="flex items-center justify-between gap-2 pt-1 px-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setWebSearch((v) => !v)}
                      aria-pressed={webSearch}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        webSearch
                          ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-700 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Web &amp; Sources</span>
                    </button>

                    {userLocation?.name && (
                      <button
                        type="button"
                        onClick={() => setAttachGps((v) => !v)}
                        aria-pressed={attachGps}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                          attachGps
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white'
                        }`}
                      >
                        <LocateFixed className="w-3.5 h-3.5" />
                        <span className="truncate max-w-[100px]">{userLocation.name}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      title={listening ? 'Stop voice input' : 'Voice input'}
                      aria-label={listening ? 'Stop voice input' : 'Voice input'}
                      className={`p-2 rounded-xl transition-colors ${
                        listening
                          ? 'bg-rose-500 text-white animate-pulse'
                          : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>

                    {generating ? (
                      <button
                        type="button"
                        onClick={handleStop}
                        aria-label="Stop generating"
                        className="p-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition-opacity"
                      >
                        <Square className="w-4 h-4 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => sendMessage()}
                        disabled={!input.trim()}
                        aria-label="Send message"
                        className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <p className="text-center text-[10px] text-slate-400">
                Zen AI can make mistakes. Verify important facts with cited sources.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
