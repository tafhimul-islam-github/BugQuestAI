import React from 'react';
import { Github } from 'lucide-react';

interface SocialAuthButtonsProps {
  disabled?: boolean;
}

export const SocialAuthButtons: React.FC<SocialAuthButtonsProps> = ({ disabled = false }) => (
  <div className="mb-5">
    <div className="relative mb-4">
      <div className="absolute inset-0 flex items-center" aria-hidden="true">
        <div className="w-full border-t border-slate-200" />
      </div>
      <div className="relative flex justify-center">
        <span className="bg-white px-3 text-xs text-slate-500">Or continue with</span>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-3">
      <button
        type="button"
        disabled={disabled}
        onClick={() => window.location.assign('/api/auth/google/redirect')}
        className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span aria-hidden="true" className="font-bold text-base text-blue-600">G</span>
        Google
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => window.location.assign('/api/auth/github/redirect')}
        className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Github className="h-4 w-4" aria-hidden="true" />
        GitHub
      </button>
    </div>
  </div>
);
