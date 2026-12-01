import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  Wrench,
  Sparkles,
  Award,
  Users,
  GraduationCap,
  ShieldCheck,
  Search,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  CheckCircle2,
  ArrowRight,
  HelpCircle,
  X,
} from 'lucide-react';

type GuideSectionId =
  | 'getting-started'
  | 'solving-challenges'
  | 'ai-coach'
  | 'skills-and-reports'
  | 'live-interviews'
  | 'for-educators'
  | 'privacy-and-faq';

interface GuideSectionMeta {
  id: GuideSectionId;
  title: string;
  shortDesc: string;
  icon: React.ElementType;
  keywords: string[];
}

const GUIDE_SECTIONS: GuideSectionMeta[] = [
  {
    id: 'getting-started',
    title: 'Getting started',
    shortDesc: 'What BugQuest AI is and how to take your first steps.',
    icon: Compass,
    keywords: ['start', 'overview', 'welcome', 'beginner', 'how it works', 'account', 'dashboard'],
  },
  {
    id: 'solving-challenges',
    title: 'Solving debugging challenges',
    shortDesc: 'How to inspect real bugs, edit code, and run safe tests.',
    icon: Wrench,
    keywords: ['challenge', 'bug', 'editor', 'test', 'sandbox', 'submit', 'fix', 'practice'],
  },
  {
    id: 'ai-coach',
    title: 'Using the AI coach',
    shortDesc: 'Get step-by-step guidance without spoiling the answer.',
    icon: Sparkles,
    keywords: ['ai', 'coach', 'hint', 'nudge', 'help', 'stuck', 'learn', 'voice'],
  },
  {
    id: 'skills-and-reports',
    title: 'Skills & readiness reports',
    shortDesc: 'Track verified progress and share reports on your own terms.',
    icon: Award,
    keywords: ['skill', 'profile', 'report', 'dossier', 'share', 'employer', 'resume', 'certificate', 'revoke'],
  },
  {
    id: 'live-interviews',
    title: 'Live pair interviews',
    shortDesc: 'How guided technical interviews work for hosts and candidates.',
    icon: Users,
    keywords: ['interview', 'pair', 'candidate', 'reviewer', 'copy', 'paste', 'tab', 'link', 'live'],
  },
  {
    id: 'for-educators',
    title: 'For educators & admins',
    shortDesc: 'Manage classrooms, publish exercises, and review feedback.',
    icon: GraduationCap,
    keywords: ['educator', 'teacher', 'admin', 'classroom', 'assign', 'create', 'review', 'publish'],
  },
  {
    id: 'privacy-and-faq',
    title: 'Privacy, safety & FAQ',
    shortDesc: 'How your work stays safe, private, and fairly evaluated.',
    icon: ShieldCheck,
    keywords: ['privacy', 'security', 'safe', 'hidden', 'data', 'faq', 'question', 'help'],
  },
];

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Will the AI coach just write the full solution for me?',
    answer:
      'No. The coach is designed to help you become a stronger problem solver. It starts with a gentle nudge so you can spot the bug yourself, and only gives more detailed guidance if you ask for additional help.',
  },
  {
    question: 'Does asking for a hint hurt my ability to complete a challenge?',
    answer:
      'Not at all. Your completion status and skill scores are based strictly on whether your final fix passes the automated tests. Hints are simply there to support your learning.',
  },
  {
    question: 'Can anyone see my code or progress report without my permission?',
    answer:
      'Never. Your practice history, notes, and reports stay completely private by default. Someone can only view a readiness report if you explicitly create a share link, and you can turn that link off at any time with one click.',
  },
  {
    question: 'Who can start a live pair interview room?',
    answer:
      'Only educators and administrators can open a new interview room. Once opened, they receive a dedicated candidate link that can be shared with anyone being interviewed.',
  },
  {
    question: 'Why are copy, paste, and tab switching restricted during a live interview?',
    answer:
      'Live interviews are meant to reflect a candidate’s genuine debugging approach in real time. Restricting clipboard actions and monitoring window focus helps keep every interview fair and consistent.',
  },
];

export const DocsPage: React.FC = () => {
  const [activeSection, setActiveSection] = useState<GuideSectionId>('getting-started');
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return GUIDE_SECTIONS;
    return GUIDE_SECTIONS.filter(
      (section) =>
        section.title.toLowerCase().includes(q) ||
        section.shortDesc.toLowerCase().includes(q) ||
        section.keywords.some((kw) => kw.includes(q))
    );
  }, [searchQuery]);

  const activeIndex = GUIDE_SECTIONS.findIndex((s) => s.id === activeSection);
  const prevSection = activeIndex > 0 ? GUIDE_SECTIONS[activeIndex - 1] : null;
  const nextSection = activeIndex < GUIDE_SECTIONS.length - 1 ? GUIDE_SECTIONS[activeIndex + 1] : null;

  const handleSelectSection = (id: GuideSectionId) => {
    setActiveSection(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#f6f8fc] text-slate-900 pb-20">
      {/* Calm Editorial Header */}
      <header className="bg-white border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200/80 px-3 py-1 rounded-full">
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>User guide &amp; help center</span>
            </div>

            <h1
              className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight leading-tight"
              style={{ textWrap: 'balance' }}
            >
              How BugQuest AI works
            </h1>

            <p className="text-base text-slate-600 leading-relaxed">
              A clear, plain-language guide to practicing real-world debugging, learning with the AI coach,
              sharing verified progress reports, and hosting live technical interviews.
            </p>

            {/* Quick Topic Search */}
            <div className="pt-2 max-w-md">
              <label htmlFor="guide-search" className="sr-only">
                Search guide topics
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="guide-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setSearchQuery(nextVal);
                    const q = nextVal.trim().toLowerCase();
                    if (q) {
                      const firstMatch = GUIDE_SECTIONS.find(
                        (s) =>
                          s.title.toLowerCase().includes(q) ||
                          s.shortDesc.toLowerCase().includes(q) ||
                          s.keywords.some((kw) => kw.includes(q))
                      );
                      if (firstMatch) {
                        setActiveSection(firstMatch.id);
                      }
                    }
                  }}
                  placeholder="Search a topic (e.g. hints, reports, interviews)..."
                  className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Two-Column Reading Layout */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
        {/* Mobile Chapter Picker */}
        <div className="lg:hidden mb-6">
          <label htmlFor="mobile-chapter-select" className="block text-xs font-semibold text-slate-600 mb-1.5">
            Jump to section
          </label>
          <select
            id="mobile-chapter-select"
            value={activeSection}
            onChange={(e) => handleSelectSection(e.target.value as GuideSectionId)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-900 shadow-subtle focus:border-blue-500 focus:outline-none"
          >
            {GUIDE_SECTIONS.map((section) => (
              <option key={section.id} value={section.id}>
                {section.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Sticky Left Navigation */}
          <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 sticky top-24">
            <nav aria-label="User guide chapters" className="bg-white rounded-2xl border border-slate-200/90 p-3 shadow-subtle">
              <p className="px-3 pt-1.5 pb-2 text-xs font-semibold text-slate-500">
                Guide contents
              </p>
              {filteredSections.length === 0 ? (
                <p className="px-3 py-4 text-sm text-slate-500">
                  No chapters match "{searchQuery}". Try another word like "coach", "report", or "privacy".
                </p>
              ) : (
                <ul className="space-y-1">
                  {filteredSections.map((section) => {
                    const Icon = section.icon;
                    const isActive = activeSection === section.id;
                    return (
                      <li key={section.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectSection(section.id)}
                          aria-current={isActive ? 'page' : undefined}
                          className={`w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-blue-50 text-blue-800 font-semibold border border-blue-200/80'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isActive ? 'text-blue-600' : 'text-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-sm leading-snug">{section.title}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="mt-4 pt-3 border-t border-slate-100 px-3 pb-1">
                <Link
                  to="/challenges"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors"
                >
                  <span>Go to practice challenges</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </nav>
          </aside>

          {/* Main Reading Article */}
          <article className="lg:col-span-8 xl:col-span-9 bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-10 shadow-subtle">
            <div className="max-w-prose space-y-8 text-base text-slate-700 leading-relaxed">
              {/* CHAPTER 1: GETTING STARTED */}
              {activeSection === 'getting-started' && (
                <>
                  <header className="space-y-3 border-b border-slate-100 pb-6">
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                      Getting started with BugQuest AI
                    </h2>
                    <p className="text-slate-600 text-base leading-relaxed">
                      BugQuest AI is a hands-on learning workspace where you build real software troubleshooting
                      skills by fixing realistic bugs instead of only watching videos or memorizing answers.
                    </p>
                  </header>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      What makes BugQuest AI different
                    </h3>
                    <p>
                      Many coding tools either leave you completely stuck or hand you the entire finished answer
                      immediately. BugQuest AI separates <strong>testing your work</strong> from{' '}
                      <strong>coaching your thinking</strong>:
                    </p>
                    <ul className="space-y-3 pt-1">
                      <li className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-slate-900">Honest verification:</strong> Every solution is checked
                          by automated tests in a safe, isolated runner so you always know whether your fix truly
                          works.
                        </span>
                      </li>
                      <li className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-slate-900">Supportive AI coaching:</strong> When you get stuck,
                          the built-in coach gives gentle, step-by-step hints rather than spoiling the solution.
                        </span>
                      </li>
                      <li className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-slate-900">Proof you can share:</strong> Passing real challenges
                          builds an evidence-backed readiness report that you can share with teachers or hiring teams.
                        </span>
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-4">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Your first four steps
                    </h3>
                    <ol className="space-y-4">
                      {[
                        {
                          step: '1',
                          title: 'Create an account or sign in',
                          body: 'Sign up as a learner to track your progress, or sign in as an educator to manage classrooms and live interviews.',
                        },
                        {
                          step: '2',
                          title: 'Pick a debugging challenge',
                          body: 'Browse the Challenge Library by difficulty level or topic. Beginners can start with introductory exercises and work upward.',
                        },
                        {
                          step: '3',
                          title: 'Investigate, edit, and test your fix',
                          body: 'Read the issue report, explore the project workspace, make your changes, and run the automated checks to see immediate feedback.',
                        },
                        {
                          step: '4',
                          title: 'Review your growing skill profile',
                          body: 'Each solved bug updates your dashboard, suggests your next best topic to practice, and prepares your shareable readiness report.',
                        },
                      ].map((item) => (
                        <li key={item.step} className="flex items-start gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                          <span className="w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {item.step}
                          </span>
                          <div className="space-y-1">
                            <h4 className="font-semibold text-slate-900 text-sm">{item.title}</h4>
                            <p className="text-sm text-slate-600 leading-relaxed">{item.body}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>

                  <div className="p-5 rounded-xl bg-blue-50/70 border border-blue-200/80 space-y-1.5">
                    <h4 className="text-sm font-bold text-blue-950">Helpful tip</h4>
                    <p className="text-sm text-blue-900/90 leading-relaxed">
                      You can browse the public challenge list at any time before signing up. Creating a free
                      account unlocks saving your submissions, personal recommendations, and readiness reports.
                    </p>
                  </div>
                </>
              )}

              {/* CHAPTER 2: SOLVING CHALLENGES */}
              {activeSection === 'solving-challenges' && (
                <>
                  <header className="space-y-3 border-b border-slate-100 pb-6">
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                      Solving debugging challenges
                    </h2>
                    <p className="text-slate-600 text-base leading-relaxed">
                      Instead of writing throwaway puzzles from scratch, BugQuest AI lets you step into realistic
                      software issues, understand what went wrong, and verify a clean fix.
                    </p>
                  </header>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Inside the workspace
                    </h3>
                    <p>
                      When you open any challenge, everything you need is organized into three clear areas:
                    </p>
                    <div className="space-y-3 pt-1">
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
                        <h4 className="font-semibold text-slate-900 text-sm">The bug report</h4>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          Explains what users or tests are observing, what the program should do instead, and which
                          parts of the project you are expected to fix.
                        </p>
                      </div>
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
                        <h4 className="font-semibold text-slate-900 text-sm">The interactive code editor</h4>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          Lets you browse project tabs, compare your edits against the original starter version, switch
                          between light and dark themes, or reset back to the starting point whenever you want a fresh try.
                        </p>
                      </div>
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
                        <h4 className="font-semibold text-slate-900 text-sm">The test results console</h4>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          Shows which sample checks passed and which failed, along with clear error details and how
                          fast your fix ran.
                        </p>
                      </div>
                    </div>
                  </section>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Understanding sample checks and hidden checks
                    </h3>
                    <p>
                      When you submit a fix, BugQuest AI checks your work against visible example cases as well as
                      additional hidden edge cases. Hidden checks make sure your solution genuinely fixes the
                      underlying issue rather than only working for one example.
                    </p>
                    <p>
                      If a challenge includes a short root-cause reflection after you solve it, writing a brief note
                      explaining why the bug happened helps reinforce what you learned.
                    </p>
                  </section>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Reporting a problem with a challenge
                    </h3>
                    <p>
                      If an exercise feels unclear or seems to have an unexpected issue, click{' '}
                      <strong className="text-slate-900">Report issue</strong> right inside the workspace toolbar.
                      Your report goes directly to the educators and administrators who maintain the challenge.
                    </p>
                  </section>
                </>
              )}

              {/* CHAPTER 3: USING THE AI COACH */}
              {activeSection === 'ai-coach' && (
                <>
                  <header className="space-y-3 border-b border-slate-100 pb-6">
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                      Using the AI coach
                    </h2>
                    <p className="text-slate-600 text-base leading-relaxed">
                      Getting stuck is a normal part of learning to debug. The BugQuest AI coach acts like a patient
                      mentor sitting beside you—helping you ask the right questions without taking away the thrill
                      of solving the bug yourself.
                    </p>
                  </header>

                  <section className="space-y-4">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Four levels of progressive guidance
                    </h3>
                    <p>
                      Instead of revealing the full answer right away, the coach adapts to how much help you need:
                    </p>
                    <ol className="space-y-3">
                      {[
                        {
                          tier: 'Level 1 — Gentle nudge',
                          desc: 'Points you toward the concept or behavior worth double-checking, leaving the investigation completely in your hands.',
                        },
                        {
                          tier: 'Level 2 — Clear direction',
                          desc: 'Helps narrow down which part of your logic or which edge case is likely causing the mismatch.',
                        },
                        {
                          tier: 'Level 3 — Debugging guidance',
                          desc: 'Walks through concrete steps you can test or inspect to confirm the root cause.',
                        },
                        {
                          tier: 'Level 4 — Detailed explanation',
                          desc: 'Breaks down why the bug happens in depth and explains the design principle behind a reliable fix.',
                        },
                      ].map((item, idx) => (
                        <li key={item.tier} className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                          <span className="w-6 h-6 rounded-lg bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <div className="space-y-1">
                            <h4 className="font-semibold text-slate-900 text-sm">{item.tier}</h4>
                            <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      How the coach stays accurate and fair
                    </h3>
                    <p>
                      Before offering advice, the coach reviews the current state of your work, your recent test
                      output, and curated debugging knowledge related to the topic. It never sees hidden test
                      answers, so it cannot accidentally leak them, and it checks every hint to make sure early
                      levels do not spoil the final solution.
                    </p>
                  </section>

                  <div className="p-5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1.5">
                    <h4 className="text-sm font-bold text-emerald-950">Best way to use hints</h4>
                    <p className="text-sm text-emerald-900/90 leading-relaxed">
                      Run your tests at least once before clicking <strong>AI Coach</strong>. That way the coach can
                      see the exact failure message you ran into and tailor its hint directly to your attempt.
                    </p>
                  </div>
                </>
              )}

              {/* CHAPTER 4: SKILLS & REPORTS */}
              {activeSection === 'skills-and-reports' && (
                <>
                  <header className="space-y-3 border-b border-slate-100 pb-6">
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                      Skills &amp; workforce readiness reports
                    </h2>
                    <p className="text-slate-600 text-base leading-relaxed">
                      Every challenge you solve builds a trustworthy record of what you can actually do—backed by
                      real passing tests rather than self-reported checklists.
                    </p>
                  </header>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Your skill profile and learning path
                    </h3>
                    <p>
                      Your <strong className="text-slate-900">Skills &amp; Evidence</strong> page tracks your mastery
                      across practical debugging topics such as logic and state, edge-case boundaries, data handling,
                      concurrency, and security. As your strengths grow, your{' '}
                      <strong className="text-slate-900">Learning Path</strong> automatically recommends the next
                      challenge that will help close any gaps.
                    </p>
                  </section>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Sharing your readiness dossier on your terms
                    </h3>
                    <p>
                      When you are ready to show your progress to an employer, mentor, or instructor, visit{' '}
                      <strong className="text-slate-900">Readiness Dossier</strong> and generate a snapshot of your
                      verified skills.
                    </p>
                    <ul className="space-y-2.5 pt-1">
                      <li className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-slate-900">You choose what is visible:</strong> Decide whether to
                          include diagnostic summaries or code samples before creating a link.
                        </span>
                      </li>
                      <li className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-slate-900">Private, unguessable links:</strong> Shared links cannot
                          be guessed or indexed by search engines, and they can be set to expire automatically.
                        </span>
                      </li>
                      <li className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-slate-900">Instant revocation:</strong> Turn off any shared link
                          with a single click whenever you no longer want it accessible.
                        </span>
                      </li>
                    </ul>
                  </section>
                </>
              )}

              {/* CHAPTER 5: LIVE PAIR INTERVIEWS */}
              {activeSection === 'live-interviews' && (
                <>
                  <header className="space-y-3 border-b border-slate-100 pb-6">
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                      Live pair debugging interviews
                    </h2>
                    <p className="text-slate-600 text-base leading-relaxed">
                      BugQuest AI includes dedicated live interview rooms so educators and technical reviewers can
                      evaluate real-time problem solving without distractions.
                    </p>
                  </header>

                  <section className="space-y-4">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      How an interview session works
                    </h3>
                    <ol className="space-y-3">
                      {[
                        {
                          title: 'Host opens a room',
                          body: 'An educator or administrator starts a Pair Interview directly from their portal or from a challenge workspace.',
                        },
                        {
                          title: 'Share the candidate link',
                          body: 'The host copies the dedicated candidate link and sends it to the person taking the interview.',
                        },
                        {
                          title: 'Focused candidate experience',
                          body: 'The candidate sees a brief upfront notice about interview rules, then works inside a clean view containing only the bug brief, editor, and test runner—no extra clutter or private scoring panels.',
                        },
                        {
                          title: 'Live observation & scoring for the reviewer',
                          body: 'The host watches code updates, test runs, and activity logs appear live in their reviewer panel, takes private notes, and seals the evaluation when finished.',
                        },
                      ].map((item, idx) => (
                        <li key={item.title} className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 border border-slate-200/70">
                          <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <div className="space-y-1">
                            <h4 className="font-semibold text-slate-900 text-sm">{item.title}</h4>
                            <p className="text-sm text-slate-600 leading-relaxed">{item.body}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Built-in fairness safeguards
                    </h3>
                    <p>
                      While an interview room is open for a candidate, copying, cutting, pasting, and dragging text
                      from outside sources are disabled. If the candidate switches browser tabs or leaves the
                      interview window, the event is recorded quietly for the reviewer so the candidate stays
                      focused and the evaluation remains fair.
                    </p>
                  </section>
                </>
              )}

              {/* CHAPTER 6: FOR EDUCATORS & ADMINS */}
              {activeSection === 'for-educators' && (
                <>
                  <header className="space-y-3 border-b border-slate-100 pb-6">
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                      For educators &amp; administrators
                    </h2>
                    <p className="text-slate-600 text-base leading-relaxed">
                      Dedicated portals make it simple to author debugging exercises, organize cohorts, and keep the
                      learning library accurate and up to date.
                    </p>
                  </header>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Educator portal
                    </h3>
                    <ul className="space-y-2.5">
                      <li className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-slate-900">Challenge studio:</strong> Write custom debugging
                          exercises, define public and hidden test checks, validate them before publishing, and submit
                          them for review.
                        </span>
                      </li>
                      <li className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-slate-900">Classrooms &amp; assignments:</strong> Group learners
                          into classes, assign targeted challenges with due dates, and monitor class-wide completion.
                        </span>
                      </li>
                      <li className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong className="text-slate-900">Learner feedback inbox:</strong> Review bug reports or
                          clarification requests sent by students and update exercises smoothly.
                        </span>
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Admin console
                    </h3>
                    <p>
                      Administrators oversee platform quality and governance: approving and publishing new
                      challenges, managing user roles and account status, toggling platform features, and viewing
                      platform-wide analytics and audit history.
                    </p>
                  </section>
                </>
              )}

              {/* CHAPTER 7: PRIVACY, SAFETY & FAQ */}
              {activeSection === 'privacy-and-faq' && (
                <>
                  <header className="space-y-3 border-b border-slate-100 pb-6">
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                      Privacy, safety &amp; common questions
                    </h2>
                    <p className="text-slate-600 text-base leading-relaxed">
                      We built BugQuest AI so learners, educators, and reviewers can trust both the safety of the
                      practice environment and the privacy of personal records.
                    </p>
                  </header>

                  <section className="space-y-3">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Our three core commitments
                    </h3>
                    <div className="space-y-3">
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
                        <h4 className="font-semibold text-slate-900 text-sm">Safe, isolated testing</h4>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          Submitted code always runs inside a tightly restricted sandbox with strict memory and time
                          limits so experiments never affect other users or the platform itself.
                        </p>
                      </div>
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
                        <h4 className="font-semibold text-slate-900 text-sm">Privacy by default</h4>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          Your personal details, practice code, and coaching conversations are private to your account.
                          Readiness reports are only shared when you choose to create a link.
                        </p>
                      </div>
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
                        <h4 className="font-semibold text-slate-900 text-sm">Protected assessments</h4>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          Hidden evaluation checks and private reviewer notes are strictly separated from learner and
                          candidate views to keep every score meaningful.
                        </p>
                      </div>
                    </div>
                  </section>

                  <section className="space-y-3 pt-2">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="w-5 h-5 text-blue-600" aria-hidden="true" />
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        Frequently asked questions
                      </h3>
                    </div>

                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                      {FAQ_ITEMS.map((item, idx) => {
                        const isOpen = openFaqIndex === idx;
                        return (
                          <div key={item.question} className="bg-white">
                            <button
                              type="button"
                              onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                              aria-expanded={isOpen}
                              className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                              <span className="text-sm font-semibold text-slate-900">{item.question}</span>
                              <ChevronDown
                                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                                  isOpen ? 'rotate-180 text-blue-600' : ''
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                            {isOpen && (
                              <div className="px-4 pb-4 text-sm text-slate-600 leading-relaxed">
                                {item.answer}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}

              {/* Chapter Previous / Next Footer */}
              <div className="pt-8 mt-8 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {prevSection ? (
                  <button
                    type="button"
                    onClick={() => handleSelectSection(prevSection.id)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 text-left transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    <div>
                      <span className="block text-[11px] text-slate-500">Previous chapter</span>
                      <span className="text-sm font-semibold text-slate-900">{prevSection.title}</span>
                    </div>
                  </button>
                ) : (
                  <div />
                )}

                {nextSection && (
                  <button
                    type="button"
                    onClick={() => handleSelectSection(nextSection.id)}
                    className="flex items-center justify-end gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 text-right transition-colors cursor-pointer"
                  >
                    <div>
                      <span className="block text-[11px] text-slate-500">Next chapter</span>
                      <span className="text-sm font-semibold text-slate-900">{nextSection.title}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </article>
        </div>

        {/* Clean Bottom Action Strip */}
        <section className="mt-10 bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8 shadow-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1 max-w-xl">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Ready to try a debugging challenge?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Open the challenge library to practice fixing real bugs with instant test feedback and progressive AI coaching.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/challenges"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-blue-sm transition-colors"
            >
              <span>Browse challenges</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to="/reports"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors"
            >
              <span>View readiness reports</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
};
