import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import VisualChart from '../components/VisualChart';
import ImageGallery from '../components/ImageGallery';
import LocalLeadershipAndTourism from '../components/LocalLeadershipAndTourism';
import LocationMap from '../components/LocationMap';
import NewsFeedSection from '../components/NewsFeedSection';
import {
  FileText,
  Save,
  Edit3,
  Copy,
  Clock,
  ArrowLeft,
  Presentation,
  Languages,
  Sparkles,
  RotateCcw,
  Volume2,
  Square,
} from 'lucide-react';
import { Badge, Button, EmptyState, SurfaceCard } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';

const VOICE_LANG_MAP = {
  English: 'en-IN',
  Tamil: 'ta-IN',
  Hindi: 'hi-IN',
  Malayalam: 'ml-IN',
  Kannada: 'kn-IN',
};

export default function OutputPreview({ outputData, onUpdateOutput }) {
  const navigate = useNavigate();
  const { toast } = useToast();

  // All hooks declared unconditionally (fixes React Rules-of-Hooks crash)
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState(outputData?.title || '');
  const [editedContent, setEditedContent] = useState(outputData?.content || '');
  const [originalSnapshot, setOriginalSnapshot] = useState(null);
  const [activeLanguage, setActiveLanguage] = useState(outputData?.language || 'English');
  const [translating, setTranslating] = useState(false);
  const [humanizing, setHumanizing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [exportingPPTX, setExportingPPTX] = useState(false);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [exportingDOCX, setExportingDOCX] = useState(false);
  const [copied, setCopied] = useState(false);
  const speechSupportedRef = useRef(
    typeof window !== 'undefined' && 'speechSynthesis' in window
  );

  // Sync local state when a new outputData record is selected
  useEffect(() => {
    setEditedTitle(outputData?.title || '');
    setEditedContent(outputData?.content || '');
    setActiveLanguage(outputData?.language || 'English');
    setOriginalSnapshot(null);
    setIsEditing(false);
    if (speechSupportedRef.current) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [outputData?.title, outputData?.location, outputData?.retrieved_at]);

  // Stop speech cleanly on unmount
  useEffect(() => {
    return () => {
      if (speechSupportedRef.current) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!outputData) {
    return (
      <div className="p-6 sm:p-12 max-w-3xl mx-auto">
        <EmptyState
          icon={FileText}
          title="No Generated Output Selected"
          description="Submit a location query from Generate Content or select a saved record from Output History to inspect verified intelligence."
          action={
            <Button onClick={() => navigate('/generate')}>
              Go to Content Generator
            </Button>
          }
        />
      </div>
    );
  }

  const syncParent = (nextTitle, nextContent, nextLang = activeLanguage) => {
    if (onUpdateOutput) {
      onUpdateOutput({
        ...outputData,
        title: nextTitle,
        content: nextContent,
        language: nextLang,
      });
    }
  };

  const handleLanguageChange = async (newLang) => {
    if (speechSupportedRef.current) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
    setActiveLanguage(newLang);
    setTranslating(true);
    const res = await api.translateContent({
      title: editedTitle,
      content: editedContent,
      target_language: newLang,
    });
    setTranslating(false);
    if (res.success && res.data) {
      const nextTitle = res.data.title || editedTitle;
      const nextContent = res.data.content || editedContent;
      setEditedTitle(nextTitle);
      setEditedContent(nextContent);
      syncParent(nextTitle, nextContent, newLang);
      toast({
        title: `Report switched to ${newLang}`,
        variant: 'success',
        duration: 2500,
      });
    } else {
      toast({
        title: 'Translation Unavailable',
        description: res.error || 'Could not translate report right now.',
        variant: 'error',
      });
    }
  };

  const handleHumanize = async () => {
    setHumanizing(true);
    if (!originalSnapshot) {
      setOriginalSnapshot({ title: editedTitle, content: editedContent, language: activeLanguage });
    }
    const res = await api.humanizeContent({
      title: editedTitle,
      content: editedContent,
      language: activeLanguage,
    });
    setHumanizing(false);
    if (res.success && res.data?.content) {
      const nextTitle = res.data.title || editedTitle;
      const nextContent = res.data.content;
      setEditedTitle(nextTitle);
      setEditedContent(nextContent);
      syncParent(nextTitle, nextContent, activeLanguage);
      toast({
        title: 'Writing Humanized',
        description: 'Converted into clearer, natural public-friendly language.',
        variant: 'success',
      });
    } else {
      toast({
        title: 'Humanize Unavailable',
        description: res.error || 'Could not humanize report right now.',
        variant: 'error',
      });
    }
  };

  const handleRestoreOriginal = () => {
    if (!originalSnapshot) return;
    setEditedTitle(originalSnapshot.title);
    setEditedContent(originalSnapshot.content);
    setActiveLanguage(originalSnapshot.language);
    syncParent(originalSnapshot.title, originalSnapshot.content, originalSnapshot.language);
    setOriginalSnapshot(null);
    toast({ title: 'Restored Original Draft', variant: 'info', duration: 2000 });
  };

  const handleToggleSpeech = () => {
    if (!speechSupportedRef.current) {
      toast({
        title: 'Voice Not Supported',
        description: 'Your browser does not support Web Speech read-aloud.',
        variant: 'warning',
      });
      return;
    }
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const cleanText = `${editedTitle}. ${editedContent}`
      .replace(/[#*_`>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 6000);
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const targetBcp47 = VOICE_LANG_MAP[activeLanguage] || 'en-IN';
    utterance.lang = targetBcp47;
    utterance.rate = 0.96;

    const voices = window.speechSynthesis.getVoices();
    const exactMatch =
      voices.find((v) => v.lang.toLowerCase() === targetBcp47.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetBcp47.slice(0, 2).toLowerCase()));
    if (exactMatch) utterance.voice = exactMatch;

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleSave = async () => {
    const res = await api.saveHistory({
      title: editedTitle,
      location: outputData.location,
      output_format: outputData.outputFormat,
      content: editedContent,
      audience: outputData.audience,
      language: activeLanguage,
      sources_count: outputData.sources?.length || 0,
      created_at: new Date().toISOString(),
    });

    toast({
      title: res.success ? 'Saved to History' : 'Saved to Local Session',
      description: `"${editedTitle}" is available in your Output Archive.`,
      variant: 'success',
    });
  };

  const handleExportPPTX = async () => {
    setExportingPPTX(true);
    const res = await api.exportPPTX({
      title: editedTitle,
      location: outputData.location,
      content: editedContent,
      categories: outputData.categories || [],
      audience: outputData.audience || 'Public',
      objective: outputData.objective || 'Report',
      sources: outputData.sources || [],
      unavailable_categories: outputData.unavailable_categories || [],
      images: outputData.images || [],
      chart_data: outputData.chart_data || null,
      tourism_and_culture: outputData.tourism_and_culture || null,
      recent_events: outputData.recent_events || [],
      categories_content: outputData.categories_content || {},
      geo_baseline: outputData.geo_baseline || null,
    });
    setExportingPPTX(false);

    if (res.success) {
      toast({
        title: 'PowerPoint Exported',
        description: `Downloaded .pptx deck for ${outputData.location}.`,
        variant: 'success',
      });
    } else {
      toast({
        title: 'Export Failed',
        description: res.error || 'Could not export PowerPoint file.',
        variant: 'error',
      });
    }
  };

  const handleExportPDF = async () => {
    setExportingPDF(true);
    const res = await api.exportPDF({
      title: editedTitle,
      location: outputData.location,
      content: editedContent,
      audience: outputData.audience || 'Public',
      objective: outputData.objective || 'Report',
      sources: outputData.sources || [],
      unavailable_categories: outputData.unavailable_categories || [],
    });
    setExportingPDF(false);
    if (res.success) {
      toast({ title: 'PDF Report Exported', description: `Downloaded PDF for ${outputData.location}.`, variant: 'success' });
    } else {
      toast({ title: 'Opening Print-to-PDF', description: 'Use browser Save as PDF in the print dialog.', variant: 'info' });
      window.print();
    }
  };

  const handleExportDOCX = async () => {
    setExportingDOCX(true);
    const res = await api.exportDOCX({
      title: editedTitle,
      location: outputData.location,
      content: editedContent,
      audience: outputData.audience || 'Public',
      objective: outputData.objective || 'Report',
      sources: outputData.sources || [],
      unavailable_categories: outputData.unavailable_categories || [],
    });
    setExportingDOCX(false);
    if (res.success) {
      toast({ title: 'Word (.docx) Exported', description: `Downloaded .docx report for ${outputData.location}.`, variant: 'success' });
    } else {
      toast({ title: 'DOCX Unavailable', description: res.error || 'Backend DOCX export offline.', variant: 'error' });
    }
  };

  const handleExportText = (format) => {
    let fileContent = editedContent;
    let mimeType = 'text/plain';
    let ext = 'txt';

    if (format === 'markdown') {
      fileContent =
        `# ${editedTitle}\n\n${editedContent}\n\n---\nSources:\n` +
        (outputData.sources?.map((s) => `- ${s.source_name}: ${s.url}`).join('\n') || '');
      mimeType = 'text/markdown';
      ext = 'md';
    } else if (format === 'json') {
      fileContent = JSON.stringify(
        {
          title: editedTitle,
          location: outputData.location,
          content: editedContent,
          sources: outputData.sources,
          unavailable_categories: outputData.unavailable_categories,
          retrieved_at: outputData.retrieved_at,
        },
        null,
        2
      );
      mimeType = 'application/json';
      ext = 'json';
    }

    const blob = new Blob([fileContent], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TerraCiviq_${outputData.raw_location || 'output'}_${outputData.outputFormat}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: `Exported .${ext.toUpperCase()}`, variant: 'info' });
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(`${editedTitle}\n\n${editedContent}`);
    setCopied(true);
    toast({ title: 'Copied to clipboard', variant: 'info', duration: 2000 });
    setTimeout(() => setCopied(false), 2000);
  };

  const geo = outputData.geo_baseline;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      {/* Top Toolbar */}
      <SurfaceCard glass className="no-print p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/generate')}
            aria-label="Back to generator"
            className="p-2 rounded-xl surface-panel text-slate-600 dark:text-slate-300 hover:text-cyan-500 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
              {outputData.location}
            </h1>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
              <Badge variant="info">{outputData.outputFormat}</Badge>
              <span>Audience: {outputData.audience}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {outputData.retrieved_at ? new Date(outputData.retrieved_at).toLocaleTimeString() : 'Just now'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <Languages className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
            <select
              aria-label="Report language"
              value={activeLanguage}
              disabled={translating}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              <option value="English">English</option>
              <option value="Tamil">Tamil (தமிழ்)</option>
              <option value="Hindi">Hindi (हिन्दी)</option>
              <option value="Malayalam">Malayalam (മലയാളം)</option>
              <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
            </select>
            {translating && <span className="text-[10px] text-cyan-500 font-mono">...</span>}
          </div>

          <Button
            variant={isSpeaking ? 'amber' : 'secondary'}
            size="sm"
            onClick={handleToggleSpeech}
            title={`Listen in ${activeLanguage}`}
          >
            {isSpeaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-500" />}
            <span>{isSpeaking ? 'Stop Audio' : 'Listen'}</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            loading={humanizing}
            onClick={handleHumanize}
            title="Rewrite in warm, natural human tone"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
            <span>{humanizing ? 'Humanizing...' : 'Humanize'}</span>
          </Button>

          {originalSnapshot && (
            <Button variant="ghost" size="sm" onClick={handleRestoreOriginal}>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Original</span>
            </Button>
          )}

          <Button
            variant={isEditing ? 'amber' : 'secondary'}
            size="sm"
            onClick={() => setIsEditing(!isEditing)}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isEditing ? 'Done Editing' : 'Edit'}</span>
          </Button>

          <Button variant="secondary" size="sm" onClick={handleCopy}>
            <Copy className="w-3.5 h-3.5" />
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </Button>

          <Button variant="secondary" size="sm" onClick={handleSave}>
            <Save className="w-3.5 h-3.5 text-cyan-500" />
            <span>Save</span>
          </Button>

          <Button size="sm" loading={exportingPPTX} onClick={handleExportPPTX}>
            <Presentation className="w-3.5 h-3.5" />
            <span>{exportingPPTX ? 'Building...' : '.PPTX'}</span>
          </Button>

          <Button variant="secondary" size="sm" loading={exportingPDF} onClick={handleExportPDF}>
            <FileText className="w-3.5 h-3.5 text-rose-500" />
            <span>{exportingPDF ? 'Building...' : '.PDF'}</span>
          </Button>

          <Button variant="secondary" size="sm" loading={exportingDOCX} onClick={handleExportDOCX}>
            <FileText className="w-3.5 h-3.5 text-blue-600" />
            <span>{exportingDOCX ? 'Building...' : '.DOCX'}</span>
          </Button>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-mono">
            <button
              type="button"
              onClick={() => handleExportText('markdown')}
              className="px-2.5 py-1.5 bg-slate-100/70 dark:bg-slate-800/70 hover:text-cyan-500 font-semibold border-r border-slate-200 dark:border-slate-700"
            >
              .MD
            </button>
            <button
              type="button"
              onClick={() => handleExportText('txt')}
              className="px-2.5 py-1.5 bg-slate-100/70 dark:bg-slate-800/70 hover:text-cyan-500 font-semibold"
            >
              .TXT
            </button>
          </div>
        </div>
      </SurfaceCard>

      {/* Main Content Document */}
      <SurfaceCard className="p-6 sm:p-8 space-y-5">
        {isEditing ? (
          <div className="space-y-4">
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                Document Title
              </label>
              <input
                type="text"
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                className="input-field font-display text-lg font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                Content Body
              </label>
              <textarea
                rows={16}
                value={editedContent}
                onChange={(e) => setEditedContent(e.target.value)}
                className="input-field font-mono text-xs sm:text-sm leading-relaxed custom-scrollbar"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{outputData.outputFormat}</Badge>
                <Badge variant="neutral">{activeLanguage}</Badge>
                {originalSnapshot && <Badge variant="success">Humanized</Badge>}
              </div>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {editedTitle}
              </h2>
            </div>

            <div className="text-slate-700 dark:text-slate-300 leading-relaxed text-sm whitespace-pre-wrap">
              {editedContent}
            </div>
          </div>
        )}
      </SurfaceCard>

      {/* Real Geospatial Context Map when Nominatim returned coordinates */}
      {geo?.lat && geo?.lon && (
        <SurfaceCard className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              Geospatial Map View
            </span>
          </div>
          <LocationMap
            lat={Number(geo.lat)}
            lon={Number(geo.lon)}
            zoom={15.6}
            locationLabel={outputData.location}
            displayName={geo.display_name}
            className="h-64"
          />
        </SurfaceCard>
      )}

      {/* Statistical Chart (with Zero-Hallucination Fallback) */}
      {outputData.chart_data && <VisualChart chartData={outputData.chart_data} />}

      {/* Tourism & Landmarks */}
      <LocalLeadershipAndTourism
        location={outputData.location}
        tourismAndCulture={outputData.tourism_and_culture}
      />

      {/* Verified Wikimedia Gallery */}
      {outputData.images && outputData.images.length > 0 && (
        <ImageGallery images={outputData.images} location={outputData.location} />
      )}

      {/* Incident & Regional News with Photos */}
      {(() => {
        const newsItems = (outputData.sources || []).filter(
          (s) => s.category === 'recent_events' && s.title
        );
        if (newsItems.length === 0) return null;
        return (
          <NewsFeedSection
            events={newsItems}
            location={outputData.location}
            requestedTimeframe={outputData.recent_events_timeframe || '7d'}
            title={`${outputData.location} — Verified Incident & News Coverage`}
          />
        );
      })()}
    </div>
  );
}
