import React from 'react';
import { ShieldCheck, Lock, Database, Globe } from 'lucide-react';
import { SectionHeader, SurfaceCard } from '../components/ui/Primitives';

export default function Privacy() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <SectionHeader
        eyebrow="Legal & Data Governance"
        title="Privacy Policy"
        icon={ShieldCheck}
        description="Effective December 22, 2026 · How TerraCiviq AI handles user data, location lookups, and civic reports."
      />

      <SurfaceCard className="p-6 sm:p-8 space-y-6 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <section className="space-y-2">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-500" />
            1. Information We Collect
          </h2>
          <p>
            When you register a public user account, TerraCiviq AI stores your name, email address, account role (<code>user</code>), and a salted <code>scrypt</code> password hash. Passwords are never stored in plain text. When you submit a civic complaint dossier, the details you voluntarily enter are stored with a tracking ID so you can check status updates and community corroborations.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-500" />
            2. Location Queries &amp; Open Data
          </h2>
          <p>
            Optional browser GPS permission is used only in your session to center the map and load local public records. Location searches query authorized open-data providers (OpenStreetMap Nominatim/Photon, Wikipedia REST API, Wikidata, Open-Meteo, and public RSS news feeds).
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-500" />
            3. Security Logs &amp; Public Tracking Protection
          </h2>
          <p>
            Basic access and security audit logs (page path, approximate region, IP address, and browser agent) are collected strictly for platform reliability, rate limiting, and abuse prevention and are accessible only inside the backend-authenticated Developer Portal. Public complaint status lookups (<code>/api/complaints/track/&#123;id&#125;</code>) never expose reporter phone numbers, emails, or IP addresses.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
            4. Contact for Privacy Requests
          </h2>
          <p>
            To request removal of your account or submitted data, contact{' '}
            <a href="mailto:nathgokul441@gmail.com" className="text-blue-600 dark:text-cyan-400 font-semibold hover:underline">
              nathgokul441@gmail.com
            </a>.
          </p>
        </section>
      </SurfaceCard>
    </div>
  );
}
