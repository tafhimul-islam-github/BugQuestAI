import React from 'react';
import { Link } from 'react-router-dom';
import { Cpu, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export const Footer: React.FC = () => {
  return (
    <footer className="w-full border-t border-slate-200/90 bg-white text-slate-600 py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 mb-12">
          {/* Brand & Mission */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <BrandLogo size="sm" />
              <span className="font-display font-bold text-lg text-slate-900 tracking-tight">
                BugQuest <span className="text-blue-600">AI</span>
              </span>
            </Link>
            <p className="text-sm text-slate-600 max-w-sm leading-relaxed">
              Interactive debugging assessments powered by isolated subprocess sandboxes, progressive Socratic AI coaching, and verifiable developer readiness reports.
            </p>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>Debug Smarter. Build Skills. Prove Progress.</span>
            </div>
          </div>

          {/* Product Column */}
          <div className="lg:col-span-2">
            <h4 className="text-xs font-semibold text-slate-900 mb-4 tracking-wide">Product</h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/challenges" className="text-slate-600 hover:text-blue-600 transition-colors">
                  Challenge Library
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="text-slate-600 hover:text-blue-600 transition-colors">
                  Skill Dashboard
                </Link>
              </li>
              <li>
                <Link to="/skills" className="text-slate-600 hover:text-blue-600 transition-colors">
                  Skills &amp; Evidence
                </Link>
              </li>
              <li>
                <Link to="/recommendations" className="text-slate-600 hover:text-blue-600 transition-colors">
                  Learning Path
                </Link>
              </li>
              <li>
                <Link to="/reports" className="text-slate-600 hover:text-blue-600 transition-colors">
                  Readiness Dossier
                </Link>
              </li>
            </ul>
          </div>

          {/* Resources Column */}
          <div className="lg:col-span-2">
            <h4 className="text-xs font-semibold text-slate-900 mb-4 tracking-wide">Resources</h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/docs" className="text-slate-600 hover:text-blue-600 transition-colors">
                  User Guide &amp; Help
                </Link>
              </li>
              <li>
                <Link to="/register" className="text-slate-600 hover:text-blue-600 transition-colors">
                  Create Free Account
                </Link>
              </li>
              <li>
                <Link to="/login" className="text-slate-600 hover:text-blue-600 transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/educator" className="text-slate-600 hover:text-blue-600 transition-colors">
                  Educator Portal
                </Link>
              </li>
            </ul>
          </div>

          {/* Assessment Integrity Column */}
          <div className="sm:col-span-2 lg:col-span-4">
            <h4 className="text-xs font-semibold text-slate-900 mb-4 tracking-wide">Assessment Integrity</h4>
            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <div className="flex items-start gap-2.5">
                <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 shrink-0 mt-0.5">
                  <Cpu className="w-3.5 h-3.5" />
                </div>
                <span>Isolated sandbox execution guarantees authentic test runs with zero solution leakage.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 shrink-0 mt-0.5">
                  <Lock className="w-3.5 h-3.5" />
                </div>
                <span>Consent-controlled report sharing with unguessable tokens and instant revocation.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <div className="p-1.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 shrink-0 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
                <span>Progressive 4-tier Socratic guidance protects genuine engineering discovery.</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-slate-200/80 flex flex-col md:flex-row items-center justify-between text-xs text-slate-500 gap-4">
          <p>&copy; {new Date().getFullYear()} BugQuest AI. Built for real engineering skill progression.</p>
          <p className="text-center md:text-right max-w-xl text-slate-500">
            Assessment scores reflect observed empirical code execution on standardized debugging challenges.
          </p>
        </div>
      </div>
    </footer>
  );
};
