import React from 'react';
import { FileText, AlertTriangle } from 'lucide-react';
import { SectionHeader, SurfaceCard } from '../components/ui/Primitives';

export default function Terms() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <SectionHeader
        eyebrow="Legal & Platform Usage"
        title="Terms of Service"
        icon={FileText}
        description="Effective December 22, 2026 · Responsible use guidelines for TerraCiviq."
      />

      <SurfaceCard className="p-6 sm:p-8 space-y-6 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <section className="space-y-2">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
            1. Informational &amp; Analytical Use
          </h2>
          <p>
            TerraCiviq AI aggregates publicly available records from Wikipedia, Wikidata, OpenStreetMap, Open-Meteo, and public news feeds. Data availability varies by locality. Always review cited source links and publication dates before making formal planning or legal decisions.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            2. Independent Civic Platform Disclaimer
          </h2>
          <p>
            TerraCiviq AI is <strong>not</strong> an official government agency and does not guarantee direct integration with emergency dispatch or government ticketing systems. For immediate emergencies, dial official helplines: <strong>Police 112</strong>, <strong>Fire 101</strong>, or <strong>Ambulance 108</strong>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
            3. Acceptable Use &amp; Accounts
          </h2>
          <p>
            Users agree not to submit false civic incident reports, attempt unauthorized access to restricted endpoints or developer portals, or circumvent API rate limits. Accounts violating these terms may be suspended.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
            4. AI-Generated Outputs
          </h2>
          <p>
            Content created via Terra AI, the Geo AI Research Assistant, Report Generator, or Presentation Studio should be verified against the attached citations before external publication.
          </p>
        </section>
      </SurfaceCard>
    </div>
  );
}
