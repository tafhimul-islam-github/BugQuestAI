import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CheckCircle2,
  FileCode2,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  Terminal,
  XCircle,
} from 'lucide-react';

const TYPED_FIX = 'discount = min(total, round(total * rate, 2))';

export const HeroDebuggingPreview: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const [runState, setRunState] = useState<'failing' | 'running' | 'passed'>('passed');
  const [runDuration, setRunDuration] = useState<string>('14.2ms');
  const [typedLength, setTypedLength] = useState<number>(shouldReduceMotion ? TYPED_FIX.length : 0);

  useEffect(() => {
    if (shouldReduceMotion) {
      setTypedLength(TYPED_FIX.length);
      return;
    }
    if (typedLength >= TYPED_FIX.length) return;
    const timer = window.setTimeout(() => {
      setTypedLength((prev) => prev + 1);
    }, 34);
    return () => window.clearTimeout(timer);
  }, [typedLength, shouldReduceMotion]);

  const handleRunSandbox = () => {
    if (runState === 'running') return;
    setRunState('running');
    window.setTimeout(() => {
      const ms = (11.8 + Math.random() * 3.6).toFixed(1);
      setRunDuration(`${ms}ms`);
      setRunState('passed');
    }, 520);
  };

  const handleToggleBugMode = () => {
    if (runState === 'running') return;
    if (runState === 'failing') {
      handleRunSandbox();
    } else {
      setRunState('failing');
    }
  };

  return (
    <div className="relative w-full max-w-[580px] mx-auto select-none">
      {/* Subtle ambient glow behind the IDE frame */}
      <div
        aria-hidden="true"
        className="absolute -inset-4 rounded-[2rem] bg-gradient-to-tr from-blue-200/45 via-indigo-100/40 to-violet-100/40 blur-2xl pointer-events-none"
      />

      <motion.div
        animate={shouldReduceMotion ? undefined : { y: [0, -5, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
        className="relative rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_24px_60px_-20px_rgba(37,99,235,0.16),0_10px_28px_-12px_rgba(15,23,42,0.08)] overflow-hidden"
      >
        {/* Top Window Chrome */}
        <div className="px-4 py-3 bg-slate-50/95 border-b border-slate-200/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            <div className="ml-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200/90 text-[11px] font-mono text-slate-700 truncate">
              <FileCode2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="truncate">checkout_pricing.py</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleBugMode}
              className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-600 transition-colors cursor-pointer"
            >
              {runState === 'failing' ? 'Apply Fix' : 'Simulate Bug'}
            </button>
            <button
              type="button"
              onClick={handleRunSandbox}
              disabled={runState === 'running'}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-70"
            >
              {runState === 'running' ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Running</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  <span>Run Tests</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Code Editor Body */}
        <div className="p-4 sm:p-5 bg-[#fafcff] border-b border-slate-200/80 font-mono text-xs leading-6 overflow-x-auto">
          <div className="flex items-center gap-3 px-2 py-0.5 text-slate-500">
            <span className="w-4 text-right text-slate-400 shrink-0">14</span>
            <span>
              <span className="text-violet-600 font-semibold">def</span>{' '}
              <span className="text-blue-700 font-semibold">apply_coupon</span>
              <span className="text-slate-700">(total: float, rate: float) -&gt; float:</span>
            </span>
          </div>

          <div
            className={`flex items-center gap-3 px-2 py-0.5 rounded-lg my-1 border transition-colors ${
              runState === 'failing'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-rose-50/55 border-rose-100 text-rose-800/80 line-through decoration-rose-400/70'
            }`}
          >
            <span className="w-4 text-right text-rose-400 shrink-0">15</span>
            <span className="truncate">
              <span className="text-rose-600 font-bold">-</span> discount = total * rate{' '}
              <span className="text-rose-500/90 italic"># uncapped overflow</span>
            </span>
          </div>

          {runState !== 'failing' && (
            <div className="flex items-center gap-3 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-950 my-1">
              <span className="w-4 text-right text-emerald-500 shrink-0">16</span>
              <span className="truncate">
                <span className="text-emerald-600 font-bold">+</span>{' '}
                <span>{TYPED_FIX.slice(0, typedLength)}</span>
                {!shouldReduceMotion && (
                  <span
                    aria-hidden="true"
                    className="inline-block w-1.5 h-3.5 ml-0.5 -mb-0.5 bg-blue-600 animate-pulse"
                  />
                )}
              </span>
            </div>
          )}

          <div className="flex items-center gap-3 px-2 py-0.5 text-slate-700">
            <span className="w-4 text-right text-slate-400 shrink-0">17</span>
            <span>
              <span className="text-violet-600 font-semibold">return</span> max(0.0, total - discount)
            </span>
          </div>
        </div>

        {/* Live Sandbox Verification Output */}
        <div className="p-4 sm:p-5 bg-white space-y-3">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Terminal className="w-3.5 h-3.5 text-blue-600" />
              <span>Isolated Sandbox Runner</span>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${
                runState === 'running'
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : runState === 'failing'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  runState === 'running'
                    ? 'bg-blue-500 animate-ping'
                    : runState === 'failing'
                    ? 'bg-rose-500'
                    : 'bg-emerald-500'
                }`}
              />
              {runState === 'running'
                ? 'Executing…'
                : runState === 'failing'
                ? '10 / 12 Failed'
                : `12 / 12 Passed · ${runDuration}`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="flex items-center gap-1.5 text-slate-700 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">standard_percent_off</span>
              </span>
              <span className="text-emerald-600 font-semibold ml-2">PASS</span>
            </div>
            <div
              className={`flex items-center justify-between px-3 py-2 rounded-xl border transition-colors ${
                runState === 'failing'
                  ? 'bg-rose-50/70 border-rose-200'
                  : 'bg-slate-50 border-slate-200/80'
              }`}
            >
              <span className="flex items-center gap-1.5 text-slate-700 truncate">
                {runState === 'failing' ? (
                  <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                )}
                <span className="truncate">hidden_overflow_cap</span>
              </span>
              <span
                className={`font-semibold ml-2 ${
                  runState === 'failing' ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {runState === 'failing' ? 'FAIL' : 'PASS'}
              </span>
            </div>
          </div>

          {/* Grounded Mini Telemetry Strip */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="inline-flex items-center gap-1.5 text-slate-600">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Private edge suite verified server-side</span>
            </div>
            <div className="inline-flex items-center gap-1.5 text-blue-700 font-semibold bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100">
              <Sparkles className="w-3 h-3" />
              <span>AI Coach · 0% spoiler</span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
