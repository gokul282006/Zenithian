import React from 'react';
import { Mail, Phone, MapPin, ShieldAlert } from 'lucide-react';
import { SectionHeader, SurfaceCard } from '../components/ui/Primitives';

export default function Contact() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <SectionHeader
        eyebrow="Support & Inquiries"
        title="Contact TerraCiviq AI"
        icon={Mail}
        description="Reach the platform maintainer for support, data corrections, or collaboration."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <SurfaceCard className="p-6 space-y-4 text-xs sm:text-sm">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
            Platform Maintainer
          </h2>
          <div className="space-y-3 text-slate-700 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-white">GokulNath A</p>
            <p className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-cyan-500 shrink-0" />
              <a href="mailto:nathgokul441@gmail.com" className="text-blue-600 dark:text-cyan-400 hover:underline break-all">
                nathgokul441@gmail.com
              </a>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-cyan-500 shrink-0" />
              <a href="tel:6380834717" className="font-mono hover:text-cyan-400 transition-colors">
                6380834717
              </a>
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-cyan-500 shrink-0" />
              <span>Tamil Nadu, India</span>
            </p>
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-6 space-y-3 text-xs sm:text-sm border-l-4 border-l-rose-500">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            Emergency Helplines (India)
          </h2>
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
            For urgent life-safety incidents, contact official emergency responders directly rather than email:
          </p>
          <ul className="space-y-1.5 font-mono text-xs text-slate-800 dark:text-slate-200">
            <li>Police / National Emergency: <strong>112 / 100</strong></li>
            <li>Fire &amp; Rescue Services: <strong>101</strong></li>
            <li>Ambulance / Medical: <strong>108</strong></li>
          </ul>
        </SurfaceCard>
      </div>
    </div>
  );
}
