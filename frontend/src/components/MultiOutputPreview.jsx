import React, { useState } from 'react';
import { api } from '../services/api';
import VisualChart from './VisualChart';
import ImageGallery from './ImageGallery';
import LocalLeadershipAndTourism from './LocalLeadershipAndTourism';
import LocationMap from './LocationMap';
import {
  Linkedin,
  Facebook,
  Instagram,
  Presentation,
  Copy,
  Save,
  Globe,
  ShieldCheck,
  Download,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { Button, SurfaceCard } from './ui/Primitives';
import { useToast } from '../context/ToastContext';

export default function MultiOutputPreview({ multiData, onSaveItem }) {
  const { toast } = useToast();

  if (!multiData || !multiData.outputs) {
    return (
      <SurfaceCard className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
        No multi-platform outputs available. Select target channels and generate content.
      </SurfaceCard>
    );
  }

  const platforms = Object.keys(multiData.outputs);
  const [activeTab, setActiveTab] = useState(platforms[0] || 'linkedin');
  const [editingContent, setEditingContent] = useState({});
  const [verificationStatuses, setVerificationStatuses] = useState({});
  const [copiedTab, setCopiedTab] = useState(null);

  const currentPlatformData = multiData.outputs[activeTab];

  const getPlatformIcon = (plat) => {
    switch (plat) {
      case 'linkedin':
        return <Linkedin className="w-4 h-4 text-sky-500" />;
      case 'facebook':
        return <Facebook className="w-4 h-4 text-blue-500" />;
      case 'instagram':
        return <Instagram className="w-4 h-4 text-pink-500" />;
      case 'powerpoint':
        return <Presentation className="w-4 h-4 text-amber-500" />;
      default:
        return <FileText className="w-4 h-4 text-slate-400" />;
    }
  };

  const getPlatformLabel = (plat) => {
    switch (plat) {
      case 'linkedin':
        return 'LinkedIn';
      case 'facebook':
        return 'Facebook';
      case 'instagram':
        return 'Instagram';
      case 'powerpoint':
        return 'PowerPoint (.pptx)';
      default:
        return plat.toUpperCase();
    }
  };

  const currentText =
    editingContent[activeTab] !== undefined
      ? editingContent[activeTab]
      : currentPlatformData?.content || '';

  const currentVerification =
    verificationStatuses[activeTab] || currentPlatformData?.verification_status || 'Source Supported';

  const handleTextChange = (txt) => {
    setEditingContent({
      ...editingContent,
      [activeTab]: txt,
    });
  };

  const handleVerificationChange = (newStatus) => {
    setVerificationStatuses({
      ...verificationStatuses,
      [activeTab]: newStatus,
    });
    toast({
      title: 'Verification Updated',
      description: `${getPlatformLabel(activeTab)} marked as ${newStatus}.`,
      variant: 'info',
    });
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(currentText);
    setCopiedTab(activeTab);
    toast({ title: 'Copied to clipboard', variant: 'info', duration: 2000 });
    setTimeout(() => setCopiedTab(null), 2000);
  };

  const handleSave = async () => {
    const item = {
      title: currentPlatformData?.title || `${getPlatformLabel(activeTab)} Post for ${multiData.location}`,
      location: multiData.location,
      output_format: getPlatformLabel(activeTab),
      platform: activeTab,
      content: currentText,
      hashtags: currentPlatformData?.hashtags || [],
      audience: multiData.audience || 'Public',
      language: multiData.language || 'English',
      verification_status: currentVerification,
      sources_count: multiData.sources?.length || 0,
      created_at: new Date().toISOString(),
    };

    const res = await api.saveHistory(item);
    if (res.success && onSaveItem) {
      onSaveItem(res.data);
    }
    toast({
      title: res.success ? 'Saved to History' : 'Saved Locally',
      description: `${getPlatformLabel(activeTab)} draft archived.`,
      variant: 'success',
    });
  };

  const handleDownloadPPTX = async () => {
    let res;
    if (activeTab === 'powerpoint' && currentPlatformData?.presentation_id) {
      res = await api.downloadPresentation(
        currentPlatformData.presentation_id,
        currentPlatformData.file_name || `TerraCiviq_${multiData.location}_Presentation.pptx`
      );
    } else {
      res = await api.exportPPTX({
        title: `Presentation for ${multiData.location}`,
        location: multiData.location,
        content: currentText,
        categories: multiData.categories || [],
        audience: multiData.audience || 'Public',
        objective: multiData.objective || 'Report',
        sources: multiData.sources || [],
        unavailable_categories: multiData.unavailable_categories || [],
        images: multiData.images || [],
        chart_data: multiData.chart_data || null,
        tourism_and_culture: multiData.tourism_and_culture || null,
        recent_events: multiData.recent_events || [],
        geo_baseline: multiData.geo_baseline || null,
        theme: multiData.theme || 'zenithian_creative_flow',
      });
    }

    if (res?.success) {
      toast({
        title: 'PowerPoint Downloaded',
        description: `Presentation file ready for ${multiData.location}.`,
        variant: 'success',
      });
    } else {
      toast({
        title: 'Download Failed',
        description: res?.error || 'Unable to download PowerPoint file.',
        variant: 'error',
      });
    }
  };

  const geo = multiData.geo_baseline;

  return (
    <div className="space-y-6">
      {/* Platform Switcher Bar */}
      <SurfaceCard glass className="p-2 flex flex-wrap gap-2">
        {platforms.map((plat) => {
          const isActive = activeTab === plat;
          return (
            <button
              key={plat}
              type="button"
              onClick={() => setActiveTab(plat)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                isActive
                  ? 'bg-cyan-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/5'
              }`}
            >
              {getPlatformIcon(plat)}
              <span>{getPlatformLabel(plat)}</span>
            </button>
          );
        })}
      </SurfaceCard>

      {/* Review Banner */}
      <SurfaceCard className="p-3.5 border-cyan-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-cyan-500 shrink-0" />
          <span>
            <strong>Publishing Review:</strong> Verify retrieved source citations before external publication.
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono text-slate-500">STATUS:</span>
          <select
            value={currentVerification}
            onChange={(e) => handleVerificationChange(e.target.value)}
            aria-label="Verification status"
            className="input-field py-1 px-2.5 text-xs w-auto"
          >
            <option value="Needs Review">Needs Review</option>
            <option value="Source Supported">Source Supported</option>
            <option value="Approved">Approved</option>
          </select>
        </div>
      </SurfaceCard>

      {/* Active Output Card */}
      <SurfaceCard className="p-6 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {getPlatformIcon(activeTab)}
            </div>
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {getPlatformLabel(activeTab)} Output
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Location: {multiData.location}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleCopy}>
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedTab === activeTab ? 'Copied' : 'Copy'}</span>
            </Button>

            <Button variant="secondary" size="sm" onClick={handleSave}>
              <Save className="w-3.5 h-3.5 text-cyan-500" />
              <span>Save</span>
            </Button>

            {activeTab === 'powerpoint' && (
              <Button variant="amber" size="sm" onClick={handleDownloadPPTX}>
                <Download className="w-3.5 h-3.5" />
                <span>Download .PPTX</span>
              </Button>
            )}
          </div>
        </div>

        {/* PowerPoint Slide Outline */}
        {activeTab === 'powerpoint' && currentPlatformData?.slide_outline && (
          <div className="p-4 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Presentation className="w-4 h-4 text-amber-500" />
              Slide Deck Outline ({currentPlatformData.slide_count} Slides)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {currentPlatformData.slide_outline.map((slideTitle, i) => (
                <div
                  key={i}
                  className="p-2.5 rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-medium"
                >
                  {slideTitle}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Editable Body */}
        <div className="space-y-2">
          <label className="block text-[11px] font-mono font-semibold text-slate-500 uppercase tracking-wider">
            Editable Content Body
          </label>
          <textarea
            rows={12}
            value={currentText}
            onChange={(e) => handleTextChange(e.target.value)}
            className="input-field leading-relaxed custom-scrollbar"
          />
        </div>

        {/* Hashtags */}
        {currentPlatformData?.hashtags && currentPlatformData.hashtags.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-mono font-semibold text-slate-500 uppercase tracking-wider">
              Tags
            </span>
            <div className="flex flex-wrap gap-1.5">
              {currentPlatformData.hashtags.map((tag, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-0.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-700 dark:text-cyan-300 font-mono text-xs font-semibold"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {geo?.lat && geo?.lon && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              Geospatial Reference
            </span>
            <LocationMap
              lat={Number(geo.lat)}
              lon={Number(geo.lon)}
              zoom={11}
              locationLabel={multiData.location}
              displayName={geo.display_name}
              className="h-56"
            />
          </div>
        )}

        {/* Chart */}
        {(multiData.chart_data || currentPlatformData?.chart_data) && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <VisualChart chartData={multiData.chart_data || currentPlatformData?.chart_data} />
          </div>
        )}

        {/* Tourism & Landmarks */}
        <LocalLeadershipAndTourism
          location={multiData.location}
          tourismAndCulture={multiData.tourism_and_culture || currentPlatformData?.tourism_and_culture}
        />

        {/* Visual Gallery */}
        {multiData.images && multiData.images.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <ImageGallery images={multiData.images} location={multiData.location} />
          </div>
        )}

        {/* Citations */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-cyan-500" />
            Source References ({multiData.sources?.length || 0})
          </h4>
          <div className="flex flex-wrap gap-2 text-xs">
            {multiData.sources?.map((s, idx) => (
              <a
                key={idx}
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-cyan-500/40 hover:text-cyan-500 inline-flex items-center gap-1.5 max-w-xs font-medium transition-colors"
              >
                <span className="truncate">{s.source_name}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      </SurfaceCard>
    </div>
  );
}
