import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import {
  History as HistoryIcon,
  MapPin,
  Trash2,
  Eye,
  FileText,
  Search,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Button,
  ConfirmModal,
  EmptyState,
  SectionHeader,
  Skeleton,
  SurfaceCard,
} from '../components/ui/Primitives';
import { useToast } from '../context/ToastContext';

export default function History({ onViewOutput }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [historyItems, setHistoryItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadHistory = async () => {
    setLoading(true);
    const res = await api.getHistory();
    if (res.success) {
      setHistoryItems(res.history);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await api.deleteHistory(deleteTarget.id);
    toast({
      title: 'Output Deleted',
      description: `Removed "${deleteTarget.title}" from archive.`,
      variant: 'info',
    });
    setDeleteTarget(null);
    loadHistory();
  };

  const handleView = (item) => {
    if (onViewOutput) {
      onViewOutput({
        title: item.title,
        content: item.content,
        location: item.location,
        outputFormat: item.output_format,
        audience: item.audience,
        language: item.language,
        retrieved_at: item.created_at,
        sources: [],
        unavailable_categories: [],
      });
    }
    navigate('/output');
  };

  const filteredItems = historyItems.filter((item) => {
    const query = search.toLowerCase();
    return (
      item.title?.toLowerCase().includes(query) ||
      item.location?.toLowerCase().includes(query) ||
      item.output_format?.toLowerCase().includes(query)
    );
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <SectionHeader
        eyebrow="Saved Briefings & Decks"
        title="Output Archive"
        icon={HistoryIcon}
        description="Inspect, edit, or export previously generated location intelligence documents."
        action={
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by location or title..."
              aria-label="Filter output archive"
              className="input-field pl-9 text-xs"
            />
          </div>
        }
      />

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={search ? 'No matching archive records' : 'No saved outputs yet'}
          description={
            search
              ? 'Try clearing your search filter to inspect all saved location outputs.'
              : 'Generate your first location briefing or presentation pack and click Save to build your archive.'
          }
          action={
            !search && (
              <Button size="sm" onClick={() => navigate('/generate')}>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate Location Content</span>
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {filteredItems.map((item) => (
            <SurfaceCard
              key={item.id}
              hover
              className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">{item.output_format}</Badge>
                  {item.verification_status && (
                    <Badge variant="success">{item.verification_status}</Badge>
                  )}
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(item.created_at).toLocaleDateString()}{' '}
                    {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                    <MapPin className="w-3.5 h-3.5 text-cyan-500" />
                    {item.location}
                  </span>
                  <span>·</span>
                  <span>Audience: {item.audience}</span>
                  <span>·</span>
                  <span>Language: {item.language}</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <Button variant="secondary" size="sm" onClick={() => handleView(item)}>
                  <Eye className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Inspect</span>
                </Button>

                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Delete ${item.title}`}
                  title="Delete Record"
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </SurfaceCard>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Saved Output?"
        description={`This will permanently remove "${deleteTarget?.title || ''}" from your session history.`}
        confirmLabel="Delete Output"
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
