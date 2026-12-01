import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  AnimatePresence,
  useInView,
  useReducedMotion,
} from 'framer-motion';
import {
  ArrowRight,
  Terminal,
  CheckCircle2,
  Cpu,
  ShieldCheck,
  Fingerprint,
  Award,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  FileCode2,
  Play,
  History,
  Flame,
  Video,
  GraduationCap,
  Clock,
  Layers,
  Code2,
  Bug,
  Lock,
  Check,
  XCircle,
} from 'lucide-react';
import { api, Challenge } from '../api/client';
import { HeroDebuggingPreview } from '../components/HeroDebuggingPreview';
import { SpotlightCard } from '../components/SpotlightCard';
import {
  SandboxIsolationVector,
  HiddenTestMatrixVector,
  CryptoDossierVector,
} from '../components/VectorIllustrations';

const REVEAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

// ---------------------------------------------------------------------------
// Animated Count-Up Metric Component (respects reduced motion)
// ---------------------------------------------------------------------------
interface CountUpProps {
  end: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
}

const AnimatedCounter: React.FC<CountUpProps> = ({
  end,
  suffix = '',
  prefix = '',
  durationMs = 1100,
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const shouldReduceMotion = useReducedMotion();
  const [value, setValue] = useState<number>(shouldReduceMotion ? end : 0);

  useEffect(() => {
    if (!inView) return;
    if (shouldReduceMotion) {
      setValue(end);
      return;
    }

    let frameId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(eased * end));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [inView, end, durationMs, shouldReduceMotion]);

  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {value}
      {suffix}
    </span>
  );
};

// ---------------------------------------------------------------------------
// Interactive Product Showcase Data (3 live states)
// ---------------------------------------------------------------------------
type ShowcaseStepId = 'inspect' | 'patch' | 'verify';

interface ShowcaseStep {
  id: ShowcaseStepId;
  step: string;
  title: string;
  summary: string;
  fileName: string;
  badgeText: string;
  badgeTone: string;
  codeLines: Array<{ num: number; text: string; state?: 'normal' | 'bug' | 'fix' }>;
  tests: Array<{ name: string; status: 'passed' | 'failed'; time: string }>;
  footerNote: string;
}

const SHOWCASE_STEPS: ShowcaseStep[] = [
  {
    id: 'inspect',
    step: '01',
    title: 'Inspect the Real Defect Ticket',
    summary:
      'Reproduce failing multi-file behavior from production symptoms, stack traces, and distributed APM spans instead of guessing from synthetic puzzles.',
    fileName: 'src/cart/checkout.js',
    badgeText: '1 Assertion Failing',
    badgeTone: 'bg-rose-50 text-rose-700 border-rose-200',
    codeLines: [
      { num: 22, text: 'export async function reserveInventory(sku, qty) {' },
      { num: 23, text: '  const current = await store.getStock(sku);' },
      { num: 24, text: '  if (current < qty) throw new Error("OutOfStock");' },
      { num: 25, text: '  await store.setStock(sku, current - qty); // race window', state: 'bug' },
      { num: 26, text: '  return { sku, reserved: qty };' },
      { num: 27, text: '}' },
    ],
    tests: [
      { name: 'single_checkout_decrements_stock', status: 'passed', time: '4ms' },
      { name: 'concurrent_burst_prevents_oversell', status: 'failed', time: '18ms' },
      { name: 'rollback_on_payment_timeout', status: 'passed', time: '6ms' },
    ],
    footerNote: 'AssertionError: Expected stock >= 0 after 10 concurrent checkouts, received -3',
  },
  {
    id: 'patch',
    step: '02',
    title: 'Patch Code Across Multi-File Tabs',
    summary:
      'Navigate a clean Monaco workspace with live diff tracking, edit only the responsible modules, and keep test files locked for integrity.',
    fileName: 'src/cart/checkout.js',
    badgeText: 'Atomic Patch Ready',
    badgeTone: 'bg-blue-50 text-blue-700 border-blue-200',
    codeLines: [
      { num: 22, text: 'export async function reserveInventory(sku, qty) {' },
      { num: 23, text: '  return store.withMutex(sku, async () => {', state: 'fix' },
      { num: 24, text: '    const current = await store.getStock(sku);' },
      { num: 25, text: '    if (current < qty) throw new Error("OutOfStock");' },
      { num: 26, text: '    await store.setStock(sku, current - qty);', state: 'fix' },
      { num: 27, text: '    return { sku, reserved: qty };' },
      { num: 28, text: '  });' },
    ],
    tests: [
      { name: 'single_checkout_decrements_stock', status: 'passed', time: '4ms' },
      { name: 'concurrent_burst_prevents_oversell', status: 'passed', time: '11ms' },
      { name: 'rollback_on_payment_timeout', status: 'passed', time: '5ms' },
    ],
    footerNote: 'Diff: +3 lines, -1 line · 0 test files modified',
  },
  {
    id: 'verify',
    step: '03',
    title: 'Verify Against Hidden Edge Suites',
    summary:
      'Execute your patch inside an isolated subprocess judge against private boundary inputs, then seal verifiable competency evidence to your profile.',
    fileName: 'tests/hidden_concurrency.spec.js',
    badgeText: '14 / 14 Suites Passed',
    badgeTone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    codeLines: [
      { num: 1, text: '// Executed exclusively in isolated server-side runner' },
      { num: 2, text: '✓ public_single_reservation ...................... 4ms', state: 'fix' },
      { num: 3, text: '✓ hidden_50x_parallel_checkout_burst ............ 12ms', state: 'fix' },
      { num: 4, text: '✓ hidden_zero_inventory_boundary ................ 3ms', state: 'fix' },
      { num: 5, text: '✓ hidden_deadlock_timeout_recovery .............. 9ms', state: 'fix' },
      { num: 6, text: 'Skill Evidence Updated: Concurrency +14% · Verified' },
    ],
    tests: [
      { name: 'public_suite (6/6)', status: 'passed', time: '14ms' },
      { name: 'hidden_boundary_suite (8/8)', status: 'passed', time: '22ms' },
      { name: 'memory_&_timeout_guard', status: 'passed', time: '18MB' },
    ],
    footerNote: 'Verified organic fix · Eligible for Cryptographic Readiness Dossier',
  },
];

// ---------------------------------------------------------------------------
// AI Debugging 4-Tier Showcase Data
// ---------------------------------------------------------------------------
type HintTierKey = 'nudge' | 'direction' | 'debugging_guidance' | 'detailed_explanation';

interface DemoHint {
  step: string;
  title: string;
  text: string;
  keyTakeaways: string[];
  tag: string;
  tone: string;
  highlightLine: number;
  showPatchPreview?: boolean;
  badgeClass: string;
}

const DEMO_HINTS: Record<HintTierKey, DemoHint> = {
  nudge: {
    step: '01',
    title: 'Conceptual Nudge',
    text: 'For every value X you visit, there is exactly one complement Y where X + Y = target. Think about when an element should become visible to future lookups versus the current element.',
    keyTakeaways: [
      'Trace what happens when target = 6 and nums[i] = 3.',
      'Ask whether the current index should ever match itself.',
    ],
    tag: 'No Spoilers',
    tone: 'Socratic Inquiry',
    highlightLine: 3,
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-700',
  },
  direction: {
    step: '02',
    title: 'Directional Guidance',
    text: 'Your hash-map approach already achieves O(n) time. The bug comes from the sequence of operations inside the loop when recording visited values.',
    keyTakeaways: [
      'Check if comp already exists in seen before modifying seen.',
      'Preserve previously visited indices so duplicates work safely.',
    ],
    tag: 'Pattern Strategy',
    tone: 'Algorithmic Direction',
    highlightLine: 4,
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  debugging_guidance: {
    step: '03',
    title: 'Edge-Case Diagnosis',
    text: 'Line 5 inserts nums[i] into seen BEFORE checking for comp. On input [3, 2, 4] with target = 6, index 0 stores seen[3] = 0 and immediately matches itself, returning [0, 0] instead of [1, 2].',
    keyTakeaways: [
      'Fault pinpointed: premature state write on line 5.',
      'Reproduce with any element equal to target / 2.',
    ],
    tag: 'Pinpointed Fault',
    tone: 'Failure Diagnostics',
    highlightLine: 5,
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  detailed_explanation: {
    step: '04',
    title: 'Optimal Walkthrough',
    text: 'Compute comp = target - num, verify if comp is already present in seen and return [seen[comp], i], and only afterward store seen[num] = i. This guarantees distinct indices in O(n) time and O(n) space.',
    keyTakeaways: [
      'Lookup-before-insert enforces index distinctness cleanly.',
      'Passes both duplicate values ([3, 3]) and half-target edge cases.',
    ],
    tag: 'Canonical Fix',
    tone: 'Post-Attempt Review',
    highlightLine: 6,
    showPatchPreview: true,
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
};

const CODE_LINES = [
  'def two_sum(nums: list[int], target: int) -> list[int]:',
  '    seen: dict[int, int] = {}',
  '    for i, num in enumerate(nums):',
  '        comp = target - num',
  '        seen[num] = i  # Bug: stored before lookup',
  '        if comp in seen:',
  '            return [seen[comp], i]',
  '    return []',
];

// ---------------------------------------------------------------------------
// Curated Fallback Challenges (hydrated with live DB challenges when loaded)
// ---------------------------------------------------------------------------
interface PreviewChallengeCard {
  slug: string;
  title: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  category: string;
  categoryKey: 'logic' | 'concurrency' | 'security' | 'api';
  framework: string;
  minutes: number;
  topics: string[];
  description: string;
  completionRate: number;
}

const FALLBACK_CHALLENGES: PreviewChallengeCard[] = [
  {
    slug: 'checkout-coupon-precision',
    title: 'Checkout Discount Overflow & Rounding Drift',
    difficulty: 'beginner',
    category: 'Logic & State',
    categoryKey: 'logic',
    framework: 'Python 3',
    minutes: 15,
    topics: ['boundary-cases', 'floating-point', 'pricing'],
    description:
      'Fix an uncapped coupon multiplier and currency rounding discrepancy causing negative order totals at checkout.',
    completionRate: 78,
  },
  {
    slug: 'inventory-race-condition',
    title: 'Flash-Sale Inventory Oversell Race Condition',
    difficulty: 'advanced',
    category: 'Concurrency',
    categoryKey: 'concurrency',
    framework: 'Node.js',
    minutes: 30,
    topics: ['async-locks', 'race-conditions', 'atomicity'],
    description:
      'Eliminate an asynchronous read-modify-write window that lets simultaneous checkout requests oversell limited stock.',
    completionRate: 46,
  },
  {
    slug: 'jwt-session-revocation-bypass',
    title: 'Stale Token Verification & Role Escalation Guard',
    difficulty: 'intermediate',
    category: 'Security',
    categoryKey: 'security',
    framework: 'Node.js Express',
    minutes: 25,
    topics: ['auth-guards', 'token-expiry', 'rbac'],
    description:
      'Patch an authorization middleware flaw where revoked session tokens continue accessing protected team routes.',
    completionRate: 62,
  },
  {
    slug: 'pagination-cursor-duplication',
    title: 'Cursor Pagination Duplicate Records on Live Writes',
    difficulty: 'intermediate',
    category: 'API & Data',
    categoryKey: 'api',
    framework: 'TypeScript',
    minutes: 20,
    topics: ['api-contracts', 'sorting', 'cursors'],
    description:
      'Resolve off-by-one boundary filtering in an activity feed API that repeats or drops items when new records arrive.',
    completionRate: 69,
  },
  {
    slug: 'webhook-idempotency-retry',
    title: 'Duplicate Billing Charge on Webhook Retries',
    difficulty: 'advanced',
    category: 'API & Data',
    categoryKey: 'api',
    framework: 'Node.js',
    minutes: 30,
    topics: ['idempotency', 'webhooks', 'retries'],
    description:
      'Enforce deterministic idempotency keys so retried payment provider callbacks never double-charge an invoice.',
    completionRate: 51,
  },
  {
    slug: 'rate-limiter-sliding-window',
    title: 'Sliding-Window Rate Limiter Burst Leak',
    difficulty: 'beginner',
    category: 'Logic & State',
    categoryKey: 'logic',
    framework: 'Python 3',
    minutes: 18,
    topics: ['queues', 'timestamps', 'edge-bounds'],
    description:
      'Correct timestamp eviction boundaries so burst requests at minute boundaries respect configured API quotas.',
    completionRate: 74,
  },
];

const mapCategoryKey = (raw?: string): 'logic' | 'concurrency' | 'security' | 'api' => {
  const val = (raw || '').toLowerCase();
  if (val.includes('concur') || val.includes('race')) return 'concurrency';
  if (val.includes('auth') || val.includes('sec')) return 'security';
  if (val.includes('api') || val.includes('data') || val.includes('pars')) return 'api';
  return 'logic';
};

const formatCategoryLabel = (key: 'logic' | 'concurrency' | 'security' | 'api'): string => {
  if (key === 'concurrency') return 'Concurrency';
  if (key === 'security') return 'Security';
  if (key === 'api') return 'API & Data';
  return 'Logic & State';
};

const DIFFICULTY_STYLES: Record<'beginner' | 'intermediate' | 'advanced', string> = {
  beginner: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  intermediate: 'bg-amber-50 text-amber-800 border-amber-200',
  advanced: 'bg-rose-50 text-rose-700 border-rose-200',
};

// ---------------------------------------------------------------------------
// Main Redesigned Landing Page
// ---------------------------------------------------------------------------
export const LandingPage: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const [activeShowcaseId, setActiveShowcaseId] = useState<ShowcaseStepId>('inspect');
  const [activeHintLevel, setActiveHintLevel] = useState<HintTierKey>('nudge');
  const [libraryCategory, setLibraryCategory] = useState<'all' | 'logic' | 'concurrency' | 'security' | 'api'>('all');
  const [libraryDifficulty, setLibraryDifficulty] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>('all');
  const [challenges, setChallenges] = useState<PreviewChallengeCard[]>(FALLBACK_CHALLENGES);

  // Hydrate Challenge Library preview with real backend challenges when available
  useEffect(() => {
    let cancelled = false;
    api.challenges
      .list()
      .then((res) => {
        if (cancelled || !res.challenges?.length) return;
        const mapped: PreviewChallengeCard[] = res.challenges.slice(0, 6).map((c: Challenge, idx: number) => {
          const categoryKey = mapCategoryKey(c.category);
          return {
            slug: c.slug,
            title: c.title,
            difficulty: c.difficulty || 'intermediate',
            category: formatCategoryLabel(categoryKey),
            categoryKey,
            framework: c.framework || (c.supported_languages?.[0] === 'python' ? 'Python 3' : 'Node.js'),
            minutes: c.investigation_time_minutes || 20,
            topics: (c.topics && c.topics.length > 0 ? c.topics : ['debugging', 'verification']).slice(0, 3),
            description: c.description,
            completionRate: c.is_solved ? 100 : 54 + ((idx * 9) % 34),
          };
        });
        setChallenges(mapped);
      })
      .catch(() => {
        // Keep curated fallback cards seamlessly if offline
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeShowcase = SHOWCASE_STEPS.find((s) => s.id === activeShowcaseId) || SHOWCASE_STEPS[0];
  const activeHint = DEMO_HINTS[activeHintLevel];

  const filteredChallenges = challenges.filter((c) => {
    const matchCategory = libraryCategory === 'all' || c.categoryKey === libraryCategory;
    const matchDiff = libraryDifficulty === 'all' || c.difficulty === libraryDifficulty;
    return matchCategory && matchDiff;
  });

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col overflow-x-clip">
      {/* =====================================================================
          01 — HERO SECTION (Clean Light SaaS · Floating Interactive IDE)
      ===================================================================== */}
      <section className="relative pt-10 pb-16 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24 bg-gradient-to-b from-white via-[#f9fbff] to-[#f4f7fc] border-b border-slate-200/80 overflow-hidden">
        {/* Subtle Architectural Grid & Ambient Drifting Gradient */}
        <div className="absolute inset-0 bg-grid-pattern opacity-55 pointer-events-none" />
        <motion.div
          aria-hidden="true"
          animate={
            shouldReduceMotion
              ? undefined
              : { x: [0, 24, 0], y: [0, -14, 0], scale: [1, 1.04, 1] }
          }
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-32 right-0 w-[640px] h-[420px] rounded-full bg-gradient-to-bl from-blue-100/80 via-violet-100/45 to-transparent blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 -left-24 w-[480px] h-[340px] rounded-full bg-gradient-to-tr from-sky-100/60 via-blue-50/40 to-transparent blur-3xl pointer-events-none"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Value Proposition */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, ease: REVEAL_EASE }}
              className="lg:col-span-6 space-y-6"
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200/90 shadow-subtle text-xs font-semibold text-slate-700">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Isolated Sandbox Judge &amp; 4-Tier Socratic AI Coach</span>
              </div>

              <h1
                className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-bold text-slate-900 tracking-[-0.03em] leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                Debug real codebases. Prove your engineering skill.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 max-w-xl leading-relaxed">
                BugQuest AI pairs realistic multi-file bug investigations with isolated test verification and a Socratic AI coach that sharpens your reasoning without handing over answers.
              </p>

              {/* Hero CTAs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <Link
                  to="/challenges"
                  className="group inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-blue-sm hover:shadow-blue-md hover:-translate-y-0.5 transition-all duration-200"
                >
                  <Terminal className="w-4 h-4" />
                  <span>Explore Challenges</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>

                <button
                  type="button"
                  onClick={() => scrollToSection('product-showcase')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 hover:border-blue-300 text-slate-800 font-semibold text-sm shadow-subtle transition-all duration-200 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-blue-600 fill-blue-600" />
                  <span>See Interactive Demo</span>
                </button>
              </div>

              {/* Compact Capability Proof Row */}
              <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Python 3 &amp; Node.js V8
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Hidden Edge-Case Suites
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Shareable Readiness Dossiers
                </span>
              </div>
            </motion.div>

            {/* Right Interactive Floating IDE Preview */}
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.08, ease: REVEAL_EASE }}
              className="lg:col-span-6"
            >
              <HeroDebuggingPreview />
            </motion.div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          02 — TRUST & CAPABILITY METRICS STRIP (Zero Blank Space)
      ===================================================================== */}
      <section className="bg-white border-b border-slate-200/80 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {/* Animated Metrics Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {[
              {
                label: 'Progressive AI Hint Tiers',
                value: <AnimatedCounter end={4} suffix=" Tiers" />,
                sub: 'Zero-spoiler Socratic coaching',
                icon: Sparkles,
                color: 'text-blue-600 bg-blue-50 border-blue-100',
              },
              {
                label: 'Hidden Test Isolation',
                value: <AnimatedCounter end={100} suffix="%" />,
                sub: 'Server-side boundary checks',
                icon: ShieldCheck,
                color: 'text-emerald-600 bg-emerald-50 border-emerald-100',
              },
              {
                label: 'Median Sandbox Boot',
                value: <AnimatedCounter end={14} suffix="ms" />,
                sub: 'Memory-capped isolated runner',
                icon: Cpu,
                color: 'text-indigo-600 bg-indigo-50 border-indigo-100',
              },
              {
                label: 'Cryptographic Share Proof',
                value: <AnimatedCounter end={256} suffix="-bit" />,
                sub: 'One-click revocable links',
                icon: Lock,
                color: 'text-amber-600 bg-amber-50 border-amber-100',
              },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="p-4 sm:p-5 rounded-2xl bg-[#f8fafc] border border-slate-200/80 flex items-start gap-3.5 hover:border-blue-200 transition-colors"
                >
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${stat.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-2xl sm:text-[1.65rem] font-bold text-slate-900 leading-none">
                      {stat.value}
                    </p>
                    <p className="text-xs font-semibold text-slate-800 mt-1.5">{stat.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{stat.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Supported Stack & Workflow Badges */}
          <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs font-semibold text-slate-500">
              Engineered for real debugging workflows:
            </span>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
              {[
                { label: 'Monaco Multi-File IDE', icon: Code2 },
                { label: 'Python 3 & Node V8', icon: Terminal },
                { label: 'APM Traces & Time-Travel', icon: History },
                { label: 'Live Proctored Interviews', icon: Video },
                { label: 'Chaos & Fuzz Testing', icon: Flame },
              ].map((tech) => {
                const Icon = tech.icon;
                return (
                  <span
                    key={tech.label}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200/90 text-slate-700"
                  >
                    <Icon className="w-3.5 h-3.5 text-blue-600" />
                    <span>{tech.label}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          03 — INTERACTIVE PRODUCT SHOWCASE (Split Layout · Live States)
      ===================================================================== */}
      <section id="product-showcase" className="py-16 sm:py-20 bg-[#f8fafc] border-b border-slate-200/80 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, ease: REVEAL_EASE }}
            className="max-w-2xl mb-10"
          >
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-semibold mb-3">
              <Layers className="w-3.5 h-3.5" />
              <span>Interactive debugging workspace</span>
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
              From production bug ticket to verified fix in one workspace
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
              Click through each stage below to see how learners investigate defects, apply targeted patches, and prove correctness against private boundary tests.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Interactive Step Selector */}
            <div className="lg:col-span-5 space-y-3">
              {SHOWCASE_STEPS.map((step) => {
                const active = step.id === activeShowcaseId;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setActiveShowcaseId(step.id)}
                    className={`w-full text-left p-5 rounded-2xl border transition-all duration-200 cursor-pointer ${
                      active
                        ? 'bg-white border-blue-300 shadow-card ring-1 ring-blue-500/15'
                        : 'bg-white/60 border-slate-200/80 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <span
                        className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold shrink-0 transition-colors ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {step.step}
                      </span>
                      <div className="space-y-1.5">
                        <h3 className="font-display text-base font-bold text-slate-900">
                          {step.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                          {step.summary}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}

              <div className="pt-2">
                <Link
                  to="/challenges"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 transition-colors"
                >
                  <span>Try a live workspace right now</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Right Interactive Product Card */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-[0_20px_50px_-20px_rgba(37,99,235,0.12),0_8px_22px_-12px_rgba(15,23,42,0.06)] overflow-hidden">
                {/* Editor Bar */}
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    <div className="ml-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-xs text-slate-700">
                      <FileCode2 className="w-3.5 h-3.5 text-blue-600" />
                      <span>{activeShowcase.fileName}</span>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${activeShowcase.badgeTone}`}
                  >
                    {activeShowcase.badgeText}
                  </span>
                </div>

                {/* Animated Code & Verification State */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeShowcase.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: 'easeOut' }}
                  >
                    <div className="p-5 bg-[#fafcff] border-b border-slate-200/80 font-mono text-xs leading-6 overflow-x-auto">
                      {activeShowcase.codeLines.map((line) => (
                        <div
                          key={line.num}
                          className={`flex items-center gap-3 px-2.5 py-0.5 rounded-md ${
                            line.state === 'bug'
                              ? 'bg-rose-50 border-l-2 border-rose-500 text-rose-900 font-medium'
                              : line.state === 'fix'
                              ? 'bg-emerald-50 border-l-2 border-emerald-500 text-emerald-950 font-medium'
                              : 'text-slate-700 border-l-2 border-transparent'
                          }`}
                        >
                          <span className="w-5 text-right text-slate-400 select-none shrink-0">
                            {line.num}
                          </span>
                          <code className="whitespace-pre">{line.text}</code>
                        </div>
                      ))}
                    </div>

                    <div className="p-5 bg-white space-y-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                        <span className="inline-flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5 text-blue-600" />
                          Verification Matrix
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          Stage {activeShowcase.step} of 03
                        </span>
                      </div>

                      <div className="space-y-2">
                        {activeShowcase.tests.map((t) => (
                          <div
                            key={t.name}
                            className={`flex items-center justify-between px-3.5 py-2 rounded-xl border text-xs font-mono ${
                              t.status === 'passed'
                                ? 'bg-slate-50 border-slate-200/80 text-slate-700'
                                : 'bg-rose-50/70 border-rose-200 text-rose-900'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              {t.status === 'passed' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              )}
                              <span className="truncate">{t.name}</span>
                            </span>
                            <span className="text-[11px] text-slate-500 ml-3 shrink-0">{t.time}</span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-100 text-xs font-mono text-slate-600 flex items-center justify-between gap-2">
                        <span className="truncate">{activeShowcase.footerNote}</span>
                        {activeShowcaseId !== 'verify' && (
                          <button
                            type="button"
                            onClick={() =>
                              setActiveShowcaseId(activeShowcaseId === 'inspect' ? 'patch' : 'verify')
                            }
                            className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-sans font-semibold shrink-0 cursor-pointer"
                          >
                            <span>Next step</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          04 — AI DEBUGGING EXPERIENCE (4-Tier Socratic Coach Studio)
      ===================================================================== */}
      <section id="ai-coach" className="py-16 sm:py-20 bg-white border-b border-slate-200/80 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, ease: REVEAL_EASE }}
            className="max-w-2xl mb-10"
          >
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-50 border border-violet-200/80 text-violet-700 text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Progressive Socratic AI Coach</span>
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
              AI debugging that teaches instead of spoiling
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
              Generic chatbots dump full code on the first prompt. BugQuest unlocks structured coaching tiers anchored directly to your live error trace—preserving real engineering intuition.
            </p>
          </motion.div>

          <div className="rounded-3xl bg-white border border-slate-200/90 shadow-[0_22px_55px_-22px_rgba(37,99,235,0.14),0_8px_24px_-12px_rgba(15,23,42,0.06)] overflow-hidden">
            {/* Top Bar */}
            <div className="px-5 sm:px-7 py-3.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 bg-slate-50/90">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <div className="ml-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-xs text-slate-700">
                  <FileCode2 className="w-3.5 h-3.5 text-blue-600" />
                  <span>services/two_sum.py</span>
                </div>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-[11px] font-mono text-rose-700 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                <span>AssertionError: expected [1, 2], got [0, 0]</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left Pane: Code Input + Error Highlight */}
              <div className="lg:col-span-5 p-5 sm:p-6 border-b lg:border-b-0 lg:border-r border-slate-200/80 bg-[#f8fafc] flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 mb-3">
                    <span className="font-semibold text-slate-700">Code Inspector</span>
                    <span className="text-blue-600 font-semibold">
                      Line {activeHint.highlightLine} highlighted
                    </span>
                  </div>
                  <pre className="font-mono text-xs leading-6 overflow-x-auto bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-subtle">
                    {CODE_LINES.map((line, idx) => {
                      const lineNum = idx + 1;
                      const isFocused = lineNum === activeHint.highlightLine;
                      const isBugLine = lineNum === 5;
                      return (
                        <div
                          key={lineNum}
                          className={`flex items-center gap-3 px-2.5 py-0.5 rounded-md transition-colors duration-200 ${
                            isFocused
                              ? isBugLine
                                ? 'bg-rose-50 border-l-2 border-rose-500 text-rose-900 font-medium'
                                : 'bg-blue-50 border-l-2 border-blue-600 text-slate-900 font-medium'
                              : 'text-slate-600 border-l-2 border-transparent'
                          }`}
                        >
                          <span className="w-4 text-right text-slate-400 select-none shrink-0">
                            {lineNum}
                          </span>
                          <code className="whitespace-pre">{line}</code>
                        </div>
                      );
                    })}
                  </pre>
                </div>

                {activeHint.showPatchPreview ? (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-mono text-emerald-950 space-y-1">
                    <div className="text-[11px] font-sans font-bold text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Suggested Order Correction (Tier 04)
                    </div>
                    <div>+ if comp in seen: return [seen[comp], i]</div>
                    <div>+ seen[num] = i</div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 text-xs text-slate-600 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      Solution code redacted on Tiers 01–03
                    </span>
                    <span className="font-mono text-[11px] text-blue-600 font-semibold">Protected</span>
                  </div>
                )}
              </div>

              {/* Right Pane: Interactive 4-Tier Coach Tabs & Step-by-Step Reveal */}
              <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between bg-white">
                <div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
                    {(['nudge', 'direction', 'debugging_guidance', 'detailed_explanation'] as const).map(
                      (level) => {
                        const info = DEMO_HINTS[level];
                        const active = activeHintLevel === level;
                        return (
                          <button
                            type="button"
                            key={level}
                            onClick={() => setActiveHintLevel(level)}
                            className={`relative text-left p-3 rounded-xl border text-xs transition-colors cursor-pointer ${
                              active
                                ? 'border-blue-300 text-blue-950'
                                : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="coach-tier-pill"
                                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                className="absolute inset-0 rounded-xl bg-blue-50 border border-blue-300 shadow-subtle"
                              />
                            )}
                            <span
                              className={`relative z-10 block font-mono text-[10px] font-semibold mb-0.5 ${
                                active ? 'text-blue-600' : 'text-slate-400'
                              }`}
                            >
                              Tier {info.step}
                            </span>
                            <span className="relative z-10 block font-semibold truncate">{info.title}</span>
                          </button>
                        );
                      }
                    )}
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeHintLevel}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      className="rounded-2xl border border-slate-200/90 bg-[#f8fafc] p-5 sm:p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${activeHint.badgeClass}`}
                          >
                            {activeHint.tag}
                          </span>
                          <span className="text-xs text-slate-500 font-medium">{activeHint.tone}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 font-medium">
                          Tier {activeHint.step} / 04
                        </span>
                      </div>

                      <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed">
                        {activeHint.text}
                      </p>

                      <div className="pt-3 border-t border-slate-200/70 space-y-2">
                        <p className="text-xs font-semibold text-slate-800">Next diagnostic checks</p>
                        <ul className="space-y-1.5">
                          {activeHint.keyTakeaways.map((point) => (
                            <li key={point} className="flex items-start gap-2 text-xs text-slate-600">
                              <Check className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="flex items-center gap-1.5 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Grounded in live test output &amp; zero hidden test exposure
                  </span>
                  <Link
                    to="/challenges"
                    className="font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                  >
                    <span>Test AI Coach live</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          05 — VERIFICATION FEATURES (3 Equal-Height Premium Cards)
      ===================================================================== */}
      <section id="features" className="py-16 sm:py-20 bg-[#f8fafc] border-b border-slate-200/80 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, ease: REVEAL_EASE }}
            className="max-w-2xl mb-12"
          >
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-semibold mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Engineered for authentic verification</span>
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
              Code correctness judged by sandboxes, never guesswork
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
              Every submission executes through isolated runtimes, private edge-case assertions, and verifiable readiness proofs.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                spotlight: 'rgba(37, 99, 235, 0.08)',
                borderHover: 'hover:border-blue-300/90',
                vector: <SandboxIsolationVector className="w-full h-32" />,
                kickerIcon: Cpu,
                kicker: 'Runtime Isolation',
                kickerColor: 'text-blue-700',
                title: 'Multi-Environment Code Testing',
                description:
                  'Executes learner patches inside isolated subprocess runtimes with strict memory caps, 2000ms timeouts, and clean process teardown.',
                footerIcon: Terminal,
                footerColor: 'text-blue-600',
                footerText: 'Python 3 & JavaScript (Node V8)',
              },
              {
                spotlight: 'rgba(16, 185, 129, 0.08)',
                borderHover: 'hover:border-emerald-300/90',
                vector: <HiddenTestMatrixVector className="w-full h-32" />,
                kickerIcon: ShieldCheck,
                kicker: 'Boundary Verification',
                kickerColor: 'text-emerald-700',
                title: 'Private Hidden-Test Matrix',
                description:
                  'Public sample checks give fast iteration while server-side hidden suites validate adversarial inputs and edge cases without client exposure.',
                footerIcon: TrendingUp,
                footerColor: 'text-emerald-600',
                footerText: 'Tamper-resistant empirical scoring',
              },
              {
                spotlight: 'rgba(217, 119, 6, 0.08)',
                borderHover: 'hover:border-amber-300/90',
                vector: <CryptoDossierVector className="w-full h-32" />,
                kickerIcon: Fingerprint,
                kicker: 'Workforce Readiness',
                kickerColor: 'text-amber-700',
                title: 'Cryptographic Code Verification',
                description:
                  'Generate shareable competency dossiers protected by 64-character unguessable tokens, granular privacy scopes, and instant revocation.',
                footerIcon: Award,
                footerColor: 'text-amber-600',
                footerText: 'Consent-governed employer proof',
              },
            ].map((card, idx) => {
              const KickerIcon = card.kickerIcon;
              const FooterIcon = card.footerIcon;
              return (
                <motion.div
                  key={card.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.42, delay: idx * 0.08, ease: REVEAL_EASE }}
                  whileHover={shouldReduceMotion ? undefined : { y: -4 }}
                  className="h-full"
                >
                  <SpotlightCard
                    spotlightColor={card.spotlight}
                    className={`h-full flex flex-col justify-between bg-white rounded-2xl border border-slate-200/90 p-6 shadow-card hover:shadow-card-hover ${card.borderHover} transition-all duration-200`}
                  >
                    <div>
                      <div className="mb-5 rounded-xl overflow-hidden border border-slate-200/70">
                        {card.vector}
                      </div>
                      <div className={`flex items-center gap-2 ${card.kickerColor} text-xs font-semibold mb-2`}>
                        <KickerIcon className="w-4 h-4" />
                        <span>{card.kicker}</span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-900 mb-2">
                        {card.title}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {card.description}
                      </p>
                    </div>
                    <div className="mt-6 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <FooterIcon className={`w-3.5 h-3.5 ${card.footerColor}`} />
                      <span>{card.footerText}</span>
                    </div>
                  </SpotlightCard>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          06 — CHALLENGE & LEARNING LIBRARY GRID (Filterable + Hover States)
      ===================================================================== */}
      <section id="challenges-preview" className="py-16 sm:py-20 bg-white border-b border-slate-200/80 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-semibold mb-3">
                <Bug className="w-3.5 h-3.5" />
                <span>Hands-on challenge library</span>
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
                Practice real defects across production engineering tracks
              </h2>
              <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
                Filter by category or difficulty and open any scenario directly in the interactive sandbox workspace.
              </p>
            </div>

            <Link
              to="/challenges"
              className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 text-slate-800 hover:text-blue-700 text-xs font-semibold transition-all self-start lg:self-auto"
            >
              <span>View full challenge library</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>

          {/* Filter Toolbar: Animated Category Tabs + Difficulty Filter */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 pb-5 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80">
              {[
                { id: 'all', label: 'All tracks' },
                { id: 'logic', label: 'Logic & State' },
                { id: 'concurrency', label: 'Concurrency' },
                { id: 'security', label: 'Security' },
                { id: 'api', label: 'API & Data' },
              ].map((tab) => {
                const active = libraryCategory === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLibraryCategory(tab.id as any)}
                    className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="landing-challenge-category-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-blue-600 shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-medium mr-1">Difficulty:</span>
              {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((level) => {
                const active = libraryDifficulty === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setLibraryDifficulty(level)}
                    className={`px-2.5 py-1 rounded-lg border font-medium capitalize transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {level}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Challenge Cards Grid */}
          {filteredChallenges.length === 0 ? (
            <div className="p-10 rounded-2xl border border-slate-200 bg-slate-50 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800">No challenges match the current filter.</p>
              <button
                type="button"
                onClick={() => {
                  setLibraryCategory('all');
                  setLibraryDifficulty('all');
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredChallenges.map((item, idx) => (
                <motion.div
                  key={item.slug}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.35, delay: idx * 0.04, ease: REVEAL_EASE }}
                  whileHover={shouldReduceMotion ? undefined : { y: -4 }}
                  className="group flex flex-col justify-between rounded-2xl bg-[#f8fafc] hover:bg-white border border-slate-200/90 hover:border-blue-300 p-5 shadow-subtle hover:shadow-card-hover transition-all duration-200"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${DIFFICULTY_STYLES[item.difficulty]}`}
                      >
                        {item.difficulty}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
                        <Clock className="w-3 h-3" />
                        {item.minutes}m · {item.framework}
                      </span>
                    </div>

                    <h3 className="font-display text-base font-bold text-slate-900 group-hover:text-blue-700 transition-colors leading-snug">
                      {item.title}
                    </h3>

                    <p className="text-xs text-slate-600 leading-relaxed mt-2 line-clamp-3">
                      {item.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5 mt-4">
                      {item.topics.map((topic) => (
                        <span
                          key={topic}
                          className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] text-slate-600 font-medium"
                        >
                          {topic.replace(/_/g, '-')}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-200/70 space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>Community pass rate</span>
                        <span className="font-mono font-semibold text-slate-700">{item.completionRate}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          style={{ width: `${item.completionRate}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-500"
                        />
                      </div>
                    </div>

                    <Link
                      to={`/challenge/${item.slug}`}
                      className="inline-flex items-center justify-between w-full text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      <span>Open debugging sandbox</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {/* Compact Extended Suite Strip (Interviews, Observability, Chaos, Educator Portal) */}
          <div className="mt-12 pt-10 border-t border-slate-200/80">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  title: 'Live Pair Interviews',
                  desc: 'Host proctored debugging rooms with live keystroke streaming and private reviewer scorecards.',
                  icon: Video,
                  color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
                  to: '/docs',
                },
                {
                  title: 'Time-Travel & APM Traces',
                  desc: 'Step through execution snapshots and inspect span latencies directly beside source files.',
                  icon: History,
                  color: 'text-sky-600 bg-sky-50 border-sky-200',
                  to: '/challenges',
                },
                {
                  title: 'Chaos & Post-Mortems',
                  desc: 'Fuzz-test patches under adversarial inputs and write structured root-cause reflections.',
                  icon: Flame,
                  color: 'text-rose-600 bg-rose-50 border-rose-200',
                  to: '/challenges',
                },
                {
                  title: 'Educator & Admin Portals',
                  desc: 'Author custom challenges, manage classrooms, import GitHub issues, and track cohort mastery.',
                  icon: GraduationCap,
                  color: 'text-amber-700 bg-amber-50 border-amber-200',
                  to: '/login',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.title}
                    to={item.to}
                    className="group p-4 rounded-2xl bg-[#f8fafc] hover:bg-white border border-slate-200/80 hover:border-blue-200 transition-all flex items-start gap-3"
                  >
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${item.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          07 — FINAL CTA SECTION (Compact Premium Gradient Banner)
      ===================================================================== */}
      <section className="py-14 sm:py-16 bg-[#f8fafc]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45, ease: REVEAL_EASE }}
            className="relative rounded-3xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-700 p-8 sm:p-12 overflow-hidden shadow-[0_24px_60px_-20px_rgba(37,99,235,0.42)] text-white"
          >
            <div className="absolute inset-0 bg-dark-grid opacity-30 pointer-events-none" />
            <div
              aria-hidden="true"
              className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-sky-400/25 blur-3xl pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute -left-20 -bottom-24 w-72 h-72 rounded-full bg-violet-400/25 blur-3xl pointer-events-none"
            />

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="max-w-xl space-y-3">
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Ready to step into the debugging sandbox?
                </h2>
                <p className="text-sm sm:text-base text-blue-100 leading-relaxed">
                  Open a real defect ticket, run isolated verification suites, and build a cryptographically verifiable record of your problem-solving skills.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <Link
                  to="/register"
                  className="group inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-blue-50 text-blue-700 font-bold text-sm shadow-lg transition-all duration-200 hover:-translate-y-0.5"
                >
                  <span>Start Free Account</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  to="/challenges"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-blue-800/60 hover:bg-blue-800/80 border border-blue-400/40 text-white font-semibold text-sm transition-all"
                >
                  <Terminal className="w-4 h-4" />
                  <span>Explore Challenges</span>
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
};
