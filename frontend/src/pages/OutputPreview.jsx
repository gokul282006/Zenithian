import React, { useState } from 'react';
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
  Globe,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Clock,
  ArrowLeft,
  Presentation,
  ExternalLink,
} from 'lucide-react';
import { Badge, Button, EmptyState, SurfaceCard } from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';

export default function OutputPreview({ outputData }) {
  const navigate = useNavigate();
  const { toast } = useToast();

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

  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState(outputData.title);
  const [editedContent, setEditedContent] = useState(outputData.content);
  const [exportingPPTX, setExportingPPTX] = useState(false);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [exportingDOCX, setExportingDOCX] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleSave = async () => {
    const res = await api.saveHistory({
      title: editedTitle,
      location: outputData.location,
      output_format: outputData.outputFormat,
      content: editedContent,
      audience: outputData.audience,
      language: outputData.language,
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
    a.download = `Zenithian_${outputData.raw_location || 'output'}_${outputData.outputFormat}.${ext}`;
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
      <SurfaceCard glass className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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
              <Badge variant="info">{outputData.outputFormat}</Badge>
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
              Geospatial Verification Pin
            </span>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {Number(geo.lat).toFixed(4)}, {Number(geo.lon).toFixed(4)}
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

      {/* Footer Metadata: Sources & Limitations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <SurfaceCard className="p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-cyan-500" />
            Verified Source References ({outputData.sources?.length || 0})
          </h3>
          {outputData.sources && outputData.sources.length > 0 ? (
            <div className="space-y-2 max-h-52 overflow-y-auto custom-scrollbar pr-1">
              {outputData.sources.map((src, idx) => (
                <a
                  key={idx}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-2 hover:border-cyan-500/40 transition-colors"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {src.source_name}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                </a>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Public Open Data Repositories (Wikipedia, OpenStreetMap, Wikidata)
            </p>
          )}
        </SurfaceCard>

        <SurfaceCard className="p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            Information Limitations Notice
          </h3>
          {outputData.unavailable_categories && outputData.unavailable_categories.length > 0 ? (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs space-y-1">
              <p className="font-bold">Missing Public Records</p>
              <p>
                No public data records were retrieved for:{' '}
                <strong>{outputData.unavailable_categories.join(', ')}</strong>.
              </p>
              <p className="text-[11px] opacity-80">
                Zenithian strictly refrains from inventing facts for missing categories.
              </p>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                All requested categories returned verified open data extracts. No unverified claims were synthesized.
              </span>
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}
