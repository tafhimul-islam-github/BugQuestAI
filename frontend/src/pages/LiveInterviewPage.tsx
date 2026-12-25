import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import {
  Copy,
  Check,
  Terminal,
  Award,
  Clock,
  ArrowLeft,
  FileCode,
  Sliders,
  CheckCircle2,
  Play,
  AlertCircle,
  XCircle,
  ShieldAlert,
  Bug,
  Radio,
} from 'lucide-react';
import { api, Challenge } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { executeInClientWorker } from '../services/wasmEngine';
import { copyTextToClipboard } from '../services/clipboard';
import { stripBugComments } from '../utils/codeSanitizer';

interface SandboxRunOutput {
  status: string;
  pass_count: number;
  total_count: number;
  execution_time_ms: number;
  error_output: string | null;
  public_test_results: Array<{
    test_case_id: number;
    input?: string;
    status: string;
    error?: string;
  }>;
}

interface ProctoringEvent {
  id: string;
  type:
    | 'TAB_SWITCH'
    | 'TAB_RETURNED'
    | 'CLIPBOARD_BLOCKED'
    | 'CONTEXT_MENU_BLOCKED'
    | 'DEVTOOLS_BLOCKED'
    | 'CODE_UPDATED'
    | 'FILE_SWITCHED'
    | 'SANDBOX_EXECUTED'
    | 'CANDIDATE_JOINED';
  message: string;
  detail?: string;
  file?: string;
  timestamp: string;
}

export const LiveInterviewPage: React.FC = () => {
  const { sessionCode } = useParams<{ sessionCode: string }>();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const [session, setSession] = useState<any>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [serverIsInterviewer, setServerIsInterviewer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  // Timer
  const [secondsElapsed, setSecondsElapsed] = useState(0);

  // Editor (multi-file state preserved across tab switches & synced live)
  const [activeFile, setActiveFile] = useState<string>('src/cart.js');
  const [filesMap, setFilesMap] = useState<Record<string, string>>({});
  const [runningTests, setRunningTests] = useState(false);
  const [runResult, setRunResult] = useState<SandboxRunOutput | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  // Rubric state (Interviewer only)
  const [problemSolving, setProblemSolving] = useState(85);
  const [codeQuality, setCodeQuality] = useState(80);
  const [communication, setCommunication] = useState(90);
  const [verdict, setVerdict] = useState('HIRE_RECOMMENDED');
  const [notes, setNotes] = useState('');
  const [savingRubric, setSavingRubric] = useState(false);
  const [sealed, setSealed] = useState(false);

  // Proctoring & Activity Telemetry State (Enforced silently on Candidates, Streamed Live to Interviewer)
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [clipboardAttemptCount, setClipboardAttemptCount] = useState(0);
  const [codeEditCount, setCodeEditCount] = useState(0);
  const [testRunCount, setTestRunCount] = useState(0);
  const [candidateFocusState, setCandidateFocusState] = useState<'focused' | 'tab_hidden' | 'window_blurred'>('focused');
  const [latestCodePreview, setLatestCodePreview] = useState<string>('');
  const [proctoringEvents, setProctoringEvents] = useState<ProctoringEvent[]>([]);
  const [proctoringBanner, setProctoringBanner] = useState<{
    message: string;
    variant: 'success' | 'info' | 'danger';
  } | null>(null);
  const [logFilter, setLogFilter] = useState<'all' | 'violations' | 'activity'>('all');
  const [candidateRulesAccepted, setCandidateRulesAccepted] = useState(false);

  const bannerTimeoutRef = useRef<number | null>(null);
  const lastBlurTimestampRef = useRef<number>(0);
  const tabSwitchCountRef = useRef<number>(0);
  const clipboardAttemptCountRef = useRef<number>(0);
  const codeEditCountRef = useRef<number>(0);
  const testRunCountRef = useRef<number>(0);
  const activeFileRef = useRef<string>('src/cart.js');
  const filesMapRef = useRef<Record<string, string>>({});
  const syncTimeoutRef = useRef<number | null>(null);
  const codeLogTimeoutRef = useRef<number | null>(null);
  const lastAppliedSeqRef = useRef<number>(-1);
  const lastAppliedSyncRef = useRef<string | null>(null);
  const lastSeenEventIdRef = useRef<string | null>(null);
  const joinedLoggedRef = useRef<boolean>(false);

  // If the shared link includes ?mode=candidate, force Candidate View even if opened in another tab of the interviewer's browser
  const forcedCandidateMode = searchParams.get('mode') === 'candidate';

  const isInterviewer =
    !forcedCandidateMode &&
    (serverIsInterviewer ||
      user?.role === 'admin' ||
      user?.role === 'educator' ||
      Boolean(user && session && user.id === session.interviewer_id));

  useEffect(() => {
    activeFileRef.current = activeFile;
  }, [activeFile]);

  useEffect(() => {
    filesMapRef.current = filesMap;
  }, [filesMap]);

  useEffect(() => {
    const timer = setInterval(() => setSecondsElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const loadSession = async () => {
      try {
        setLoading(true);
        if (sessionCode) {
          const res = await api.interviews.get(sessionCode);
          setSession(res.session);
          setServerIsInterviewer(Boolean(res.is_interviewer));
          setChallenge(res.session.challenge);
          setSealed(res.session.status === 'completed');

          if (res.is_interviewer && !forcedCandidateMode) {
            setNotes(res.session.interviewer_notes || '');
            if (res.session.evaluation_rubric) {
              setProblemSolving(res.session.evaluation_rubric.problem_solving_score ?? 85);
              setCodeQuality(res.session.evaluation_rubric.code_quality_score ?? 80);
              setCommunication(res.session.evaluation_rubric.communication_score ?? 90);
              setVerdict(res.session.evaluation_rubric.overall_verdict ?? 'HIRE_RECOMMENDED');
            }
          }

          let initialMap: Record<string, string> = {};
          let defaultFile = 'solution.js';

          if (res.session.challenge?.repository_files?.length > 0) {
            for (const f of res.session.challenge.repository_files) {
              initialMap[f.path] = stripBugComments(f.content || '');
            }
            const firstEditable =
              res.session.challenge.repository_files.find((f: any) => f.is_editable !== false) ||
              res.session.challenge.repository_files[0];
            defaultFile = firstEditable.path;
          } else if (res.session.challenge?.starter_code) {
            const jsStarter = res.session.challenge.starter_code.javascript;
            const pyStarter = res.session.challenge.starter_code.python;
            if (jsStarter) {
              initialMap = { 'solution.js': stripBugComments(jsStarter) };
              defaultFile = 'solution.js';
            } else {
              initialMap = { 'solution.py': stripBugComments(pyStarter || '') };
              defaultFile = 'solution.py';
            }
          }

          // Hydrate from live_sync if candidate has already started writing or triggered events
          if (res.live_sync) {
            if (res.live_sync.files_map && Object.keys(res.live_sync.files_map).length > 0) {
              initialMap = { ...initialMap, ...res.live_sync.files_map };
            }
            if (res.live_sync.active_file) {
              defaultFile = res.live_sync.active_file;
            }
            if (res.live_sync.last_run_result) {
              setRunResult(res.live_sync.last_run_result);
            }
            const initTabCount = res.live_sync.tab_switch_count ?? 0;
            const initClipCount = res.live_sync.clipboard_attempt_count ?? 0;
            const initEditCount = res.live_sync.code_edit_count ?? 0;
            const initRunCount = res.live_sync.test_run_count ?? 0;
            setTabSwitchCount(initTabCount);
            setClipboardAttemptCount(initClipCount);
            setCodeEditCount(initEditCount);
            setTestRunCount(initRunCount);
            tabSwitchCountRef.current = initTabCount;
            clipboardAttemptCountRef.current = initClipCount;
            codeEditCountRef.current = initEditCount;
            testRunCountRef.current = initRunCount;

            if (res.live_sync.candidate_focus_state) {
              setCandidateFocusState(res.live_sync.candidate_focus_state);
            }
            if (res.live_sync.latest_code_preview) {
              setLatestCodePreview(res.live_sync.latest_code_preview);
            } else if (initialMap[defaultFile]) {
              setLatestCodePreview(initialMap[defaultFile]);
            }

            if (Array.isArray(res.live_sync.proctoring_events)) {
              setProctoringEvents(res.live_sync.proctoring_events as ProctoringEvent[]);
              if (res.live_sync.proctoring_events[0]?.id) {
                lastSeenEventIdRef.current = res.live_sync.proctoring_events[0].id;
              }
            }
            if (typeof res.live_sync.sync_seq === 'number') {
              lastAppliedSeqRef.current = res.live_sync.sync_seq;
            }
            if (res.live_sync.updated_at) {
              lastAppliedSyncRef.current = res.live_sync.updated_at;
              setLastSyncAt(res.live_sync.updated_at);
            }
          } else if (initialMap[defaultFile]) {
            setLatestCodePreview(initialMap[defaultFile]);
          }

          setFilesMap(initialMap);
          filesMapRef.current = initialMap;
          setActiveFile(defaultFile);
          activeFileRef.current = defaultFile;
        }
      } catch (err) {
        console.error('Failed to load interview session', err);
      } finally {
        setLoading(false);
      }
    };
    loadSession();
  }, [sessionCode, forcedCandidateMode]);

  // Helper to push candidate state (code edits, active file, test output, or proctoring events) to backend
  const pushLiveSync = async (payload: {
    active_file?: string;
    files_map?: Record<string, string>;
    latest_code_preview?: string;
    code_edit_count?: number;
    test_run_count?: number;
    candidate_focus_state?: 'focused' | 'tab_hidden' | 'window_blurred';
    last_run_result?: any;
    tab_switch_count?: number;
    clipboard_attempt_count?: number;
    proctoring_event?: ProctoringEvent;
  }) => {
    if (!sessionCode) return;
    try {
      const res = await api.interviews.sync(sessionCode, payload);
      if (res.live_sync?.updated_at) {
        setLastSyncAt(res.live_sync.updated_at);
      }
    } catch {
      // Ignore transient network errors during background sync
    }
  };

  // Log candidate room entry once when candidate opens the interview link
  useEffect(() => {
    if (loading || isInterviewer || !sessionCode || joinedLoggedRef.current) return;
    joinedLoggedRef.current = true;
    const joinEvent: ProctoringEvent = {
      id: `join-${Date.now()}`,
      type: 'CANDIDATE_JOINED',
      message: 'Candidate opened the live interview workspace.',
      detail: `Active file: ${activeFileRef.current}`,
      file: activeFileRef.current,
      timestamp: new Date().toLocaleTimeString(),
    };
    pushLiveSync({
      active_file: activeFileRef.current,
      files_map: filesMapRef.current,
      latest_code_preview: filesMapRef.current[activeFileRef.current] || '',
      candidate_focus_state: 'focused',
      proctoring_event: joinEvent,
    });
  }, [loading, isInterviewer, sessionCode]);

  // Candidate: fast sync (250ms) whenever code changes + detailed code-update log entry
  const scheduleCodeSync = (nextFile: string, nextMap: Record<string, string>) => {
    if (isInterviewer || !sessionCode) return;
    const currentText = nextMap[nextFile] ?? '';
    const nextEditCount = codeEditCountRef.current + 1;
    codeEditCountRef.current = nextEditCount;
    setCodeEditCount(nextEditCount);
    setLatestCodePreview(currentText);

    if (syncTimeoutRef.current) {
      window.clearTimeout(syncTimeoutRef.current);
    }
    syncTimeoutRef.current = window.setTimeout(() => {
      pushLiveSync({
        active_file: nextFile,
        files_map: nextMap,
        latest_code_preview: currentText,
        code_edit_count: codeEditCountRef.current,
        tab_switch_count: tabSwitchCountRef.current,
        clipboard_attempt_count: clipboardAttemptCountRef.current,
      });
    }, 250);

    // Also append a grouped CODE_UPDATED log entry with the updated text snippet after 1.1s pause in typing
    if (codeLogTimeoutRef.current) {
      window.clearTimeout(codeLogTimeoutRef.current);
    }
    codeLogTimeoutRef.current = window.setTimeout(() => {
      const lineCount = currentText.split('\n').length;
      const charCount = currentText.length;
      const codeEvent: ProctoringEvent = {
        id: `edit-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        type: 'CODE_UPDATED',
        message: `Candidate updated code in ${nextFile} (${lineCount} lines, ${charCount} chars)`,
        detail: currentText.slice(0, 1200),
        file: nextFile,
        timestamp: new Date().toLocaleTimeString(),
      };
      pushLiveSync({
        active_file: nextFile,
        files_map: nextMap,
        latest_code_preview: currentText,
        code_edit_count: codeEditCountRef.current,
        proctoring_event: codeEvent,
      });
    }, 1100);
  };

  // Interviewer: poll live candidate code writing, active file, sandbox output & proctoring logs every 1.0s
  useEffect(() => {
    if (loading || !isInterviewer || !sessionCode) return;

    const pollInterval = window.setInterval(async () => {
      try {
        const res = await api.interviews.get(sessionCode);
        if (res.session?.status === 'completed') {
          setSealed(true);
        }
        const sync = res.live_sync;
        if (!sync) return;

        setTabSwitchCount(sync.tab_switch_count ?? 0);
        setClipboardAttemptCount(sync.clipboard_attempt_count ?? 0);
        setCodeEditCount(sync.code_edit_count ?? 0);
        setTestRunCount(sync.test_run_count ?? 0);
        if (sync.candidate_focus_state) {
          setCandidateFocusState(sync.candidate_focus_state);
        }

        if (Array.isArray(sync.proctoring_events)) {
          setProctoringEvents(sync.proctoring_events as ProctoringEvent[]);
          const newest = sync.proctoring_events[0];
          if (newest && newest.id !== lastSeenEventIdRef.current) {
            lastSeenEventIdRef.current = newest.id;
            const isAcceptedRun =
              newest.type === 'SANDBOX_EXECUTED' &&
              (newest.message?.includes('[ACCEPTED]') ||
                sync.last_run_result?.status === 'accepted');
            const isViolationEvent =
              newest.type === 'TAB_SWITCH' ||
              newest.type === 'CLIPBOARD_BLOCKED' ||
              newest.type === 'CONTEXT_MENU_BLOCKED' ||
              newest.type === 'DEVTOOLS_BLOCKED' ||
              (newest.type === 'SANDBOX_EXECUTED' && !isAcceptedRun);

            setProctoringBanner({
              message: `[${newest.timestamp}] ${newest.type.replace(/_/g, ' ')}: ${newest.message}`,
              variant: isAcceptedRun ? 'success' : isViolationEvent ? 'danger' : 'info',
            });
            if (bannerTimeoutRef.current) {
              window.clearTimeout(bannerTimeoutRef.current);
            }
            bannerTimeoutRef.current = window.setTimeout(() => {
              setProctoringBanner(null);
            }, 6000);
          }
        }

        const incomingSeq = typeof sync.sync_seq === 'number' ? sync.sync_seq : 0;
        const hasNewSync =
          incomingSeq > lastAppliedSeqRef.current ||
          (sync.updated_at && sync.updated_at !== lastAppliedSyncRef.current);

        if (hasNewSync) {
          lastAppliedSeqRef.current = incomingSeq;
          lastAppliedSyncRef.current = sync.updated_at;
          if (sync.updated_at) {
            setLastSyncAt(sync.updated_at);
          }

          if (sync.files_map && Object.keys(sync.files_map).length > 0) {
            setFilesMap((prev) => ({ ...prev, ...sync.files_map }));
            const targetFile = sync.active_file || activeFileRef.current;
            if (targetFile && sync.files_map[targetFile] !== undefined) {
              setLatestCodePreview(sync.files_map[targetFile]);
            }
          }
          if (sync.latest_code_preview) {
            setLatestCodePreview(sync.latest_code_preview);
          }
          if (sync.active_file) {
            setActiveFile(sync.active_file);
          }
          if (sync.last_run_result) {
            setRunResult(sync.last_run_result);
          }
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 1000);

    return () => window.clearInterval(pollInterval);
  }, [loading, isInterviewer, sessionCode]);

  const recordProctoringEvent = (
    type: ProctoringEvent['type'],
    message: string,
    options?: {
      nextTabCount?: number;
      nextClipCount?: number;
      detail?: string;
      file?: string;
      focusState?: 'focused' | 'tab_hidden' | 'window_blurred';
    }
  ) => {
    const timestamp = new Date().toLocaleTimeString();
    const currentFile = options?.file || activeFileRef.current;
    const newEvent: ProctoringEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      message,
      detail: options?.detail,
      file: currentFile,
      timestamp,
    };
    setProctoringEvents((prev) => [newEvent, ...prev.slice(0, 99)]);

    // Stream event & current code snapshot immediately to backend for Reviewer/Interviewer panel
    pushLiveSync({
      active_file: currentFile,
      files_map: filesMapRef.current,
      latest_code_preview: filesMapRef.current[currentFile] || '',
      code_edit_count: codeEditCountRef.current,
      test_run_count: testRunCountRef.current,
      candidate_focus_state: options?.focusState,
      tab_switch_count: options?.nextTabCount ?? tabSwitchCountRef.current,
      clipboard_attempt_count: options?.nextClipCount ?? clipboardAttemptCountRef.current,
      proctoring_event: newEvent,
    });
  };

  // Anti-cheat proctoring listeners: block copy/cut/paste/drop/contextmenu & monitor tab switches / focus loss
  useEffect(() => {
    if (loading || isInterviewer) return;

    const handleClipboardBlock = (e: ClipboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const nextClip = clipboardAttemptCountRef.current + 1;
      clipboardAttemptCountRef.current = nextClip;
      setClipboardAttemptCount(nextClip);
      recordProctoringEvent(
        'CLIPBOARD_BLOCKED',
        `Blocked ${e.type.toUpperCase()} attempt in ${activeFileRef.current}`,
        {
          nextClipCount: nextClip,
          detail: `Clipboard ${e.type} action intercepted and blocked while editing ${activeFileRef.current}.`,
          file: activeFileRef.current,
        }
      );
    };

    const handleDropBlock = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const nextClip = clipboardAttemptCountRef.current + 1;
      clipboardAttemptCountRef.current = nextClip;
      setClipboardAttemptCount(nextClip);
      recordProctoringEvent(
        'CLIPBOARD_BLOCKED',
        `Blocked external drag-and-drop into ${activeFileRef.current}`,
        {
          nextClipCount: nextClip,
          detail: 'Candidate attempted to drag and drop external text/files into the interview workspace.',
          file: activeFileRef.current,
        }
      );
    };

    const handleContextMenuBlock = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      recordProctoringEvent(
        'CONTEXT_MENU_BLOCKED',
        `Blocked right-click context menu in ${activeFileRef.current}`,
        {
          detail: `Right-click at (${e.clientX}, ${e.clientY}) intercepted and prevented.`,
          file: activeFileRef.current,
        }
      );
    };

    const handleKeyDownBlock = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrCmd = e.ctrlKey || e.metaKey;

      // Block copy/cut/paste keyboard shortcuts (Ctrl+C, Ctrl+V, Ctrl+X, Shift+Insert, Ctrl+Insert)
      if (
        (ctrlOrCmd && (key === 'c' || key === 'v' || key === 'x')) ||
        (e.shiftKey && e.key === 'Insert') ||
        (ctrlOrCmd && e.key === 'Insert')
      ) {
        e.preventDefault();
        e.stopPropagation();
        const actionLabel =
          key === 'v' || (e.shiftKey && e.key === 'Insert')
            ? 'PASTE (Ctrl+V)'
            : key === 'x'
            ? 'CUT (Ctrl+X)'
            : 'COPY (Ctrl+C)';
        const nextClip = clipboardAttemptCountRef.current + 1;
        clipboardAttemptCountRef.current = nextClip;
        setClipboardAttemptCount(nextClip);
        recordProctoringEvent(
          'CLIPBOARD_BLOCKED',
          `Blocked ${actionLabel} shortcut in ${activeFileRef.current}`,
          {
            nextClipCount: nextClip,
            detail: `Keyboard shortcut ${actionLabel} intercepted while editing ${activeFileRef.current}.`,
            file: activeFileRef.current,
          }
        );
        return;
      }

      // Block DevTools / View Source / Print / Save shortcuts
      if (
        e.key === 'F12' ||
        (ctrlOrCmd && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) ||
        (ctrlOrCmd && (key === 'u' || key === 's' || key === 'p'))
      ) {
        e.preventDefault();
        e.stopPropagation();
        recordProctoringEvent(
          'DEVTOOLS_BLOCKED',
          `Blocked browser shortcut (${e.key.toUpperCase()}) in ${activeFileRef.current}`,
          {
            detail: 'Candidate pressed restricted browser inspection or source-view shortcut.',
            file: activeFileRef.current,
          }
        );
      }
    };

    const registerFocusViolation = (reason: string, focusState: 'tab_hidden' | 'window_blurred') => {
      const now = Date.now();
      // Debounce simultaneous visibilitychange + window blur within 800ms
      if (now - lastBlurTimestampRef.current < 800) return;
      lastBlurTimestampRef.current = now;

      const nextTab = tabSwitchCountRef.current + 1;
      tabSwitchCountRef.current = nextTab;
      setTabSwitchCount(nextTab);
      setCandidateFocusState(focusState);
      recordProctoringEvent('TAB_SWITCH', reason, {
        nextTabCount: nextTab,
        detail: `Candidate focus state changed to ${focusState.toUpperCase()} while on ${activeFileRef.current}.`,
        file: activeFileRef.current,
        focusState,
      });
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        registerFocusViolation(
          'Candidate switched browser tabs (interview tab hidden).',
          'tab_hidden'
        );
      } else {
        setCandidateFocusState('focused');
        recordProctoringEvent('TAB_RETURNED', 'Candidate returned to the interview browser tab.', {
          detail: `Resumed active focus on ${activeFileRef.current}.`,
          file: activeFileRef.current,
          focusState: 'focused',
        });
      }
    };

    const handleWindowBlur = () => {
      registerFocusViolation(
        'Candidate left the interview window (switched application or window lost focus).',
        'window_blurred'
      );
    };

    const handleWindowFocus = () => {
      setCandidateFocusState('focused');
    };

    // Capture phase listeners ensure interception before Monaco Editor or nested inputs
    window.addEventListener('copy', handleClipboardBlock, true);
    window.addEventListener('cut', handleClipboardBlock, true);
    window.addEventListener('paste', handleClipboardBlock, true);
    window.addEventListener('drop', handleDropBlock, true);
    window.addEventListener('contextmenu', handleContextMenuBlock, true);
    window.addEventListener('keydown', handleKeyDownBlock, true);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.removeEventListener('copy', handleClipboardBlock, true);
      window.removeEventListener('cut', handleClipboardBlock, true);
      window.removeEventListener('paste', handleClipboardBlock, true);
      window.removeEventListener('drop', handleDropBlock, true);
      window.removeEventListener('contextmenu', handleContextMenuBlock, true);
      window.removeEventListener('keydown', handleKeyDownBlock, true);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [loading, isInterviewer]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleCopyLink = async () => {
    const candidateUrl = `${window.location.origin}/interviews/${sessionCode}?mode=candidate`;
    const ok = await copyTextToClipboard(candidateUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleRunSandbox = async () => {
    if (!sessionCode || !challenge) return;
    setRunningTests(true);
    try {
      const modifiedFiles = Object.entries(filesMap).map(([path, content]) => ({ path, content }));
      const isJsFile = /\.(c?m?[jt]sx?)$/i.test(activeFile);
      const isPython =
        activeFile.endsWith('.py') ||
        (!isJsFile &&
          Boolean(challenge.framework?.toLowerCase().includes('python')) &&
          !challenge.framework?.toLowerCase().includes('node'));
      const res = await api.interviews.run(sessionCode, {
        language: isPython ? 'python' : 'javascript',
        code: filesMap[activeFile] || '',
        modified_files: challenge.repository_files?.length ? modifiedFiles : undefined,
      });
      setRunResult(res);
      pushLiveSync({
        active_file: activeFile,
        files_map: filesMap,
        last_run_result: res,
      });
    } catch {
      // Offline / network fallback to isolated client Web Worker
      const modifiedFiles = Object.entries(filesMap).map(([path, content]) => ({ path, content }));
      const offlineRes = await executeInClientWorker(
        modifiedFiles,
        challenge.entrypoint_test || 'tests/runner.cjs'
      );
      setRunResult(offlineRes);
      pushLiveSync({
        active_file: activeFile,
        files_map: filesMap,
        last_run_result: offlineRes,
      });
    } finally {
      setRunningTests(false);
    }
  };

  const handleSaveEvaluation = async () => {
    if (!sessionCode) return;
    try {
      setEvalError(null);
      setSavingRubric(true);
      await api.interviews.evaluate(sessionCode, {
        interviewer_notes: notes,
        evaluation_rubric: {
          problem_solving_score: problemSolving,
          code_quality_score: codeQuality,
          communication_score: communication,
          overall_verdict: verdict,
        },
        status: 'completed',
      });
      setSealed(true);
    } catch (err: any) {
      setEvalError(err?.message || 'Sign in as the interviewer, educator, or admin to seal this evaluation.');
    } finally {
      setSavingRubric(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white font-mono text-xs">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span>Connecting to Live Collaborative Interview Room...</span>
        </div>
      </div>
    );
  }

  const totalViolations = tabSwitchCount + clipboardAttemptCount;

  return (
    <div
      className="h-screen flex flex-col bg-slate-950 text-slate-100 font-sans overflow-hidden select-none"
      onCopy={(e) => {
        if (!isInterviewer) e.preventDefault();
      }}
      onCut={(e) => {
        if (!isInterviewer) e.preventDefault();
      }}
      onPaste={(e) => {
        if (!isInterviewer) e.preventDefault();
      }}
      onContextMenu={(e) => {
        if (!isInterviewer) e.preventDefault();
      }}
    >
      {/* Top Interview Navigation Header */}
      <header className="h-14 px-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          {isInterviewer && (
            <Link
              to={user?.role === 'admin' ? '/admin' : user?.role === 'educator' ? '/educator' : '/challenges'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Back to Portal"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
          )}

          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <h1 className="text-sm font-bold text-white flex items-center gap-2">
              <span>Pair Debugging Interview</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-indigo-950 text-indigo-300 border border-indigo-700">
                {sessionCode}
              </span>
            </h1>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-slate-400 pl-3 border-l border-slate-800">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-bold text-amber-400">{formatTimer(secondsElapsed)}</span>
          </div>
        </div>

        {/* Right Header Controls — Strictly Scoped to Reviewer/Interviewer Only */}
        <div className="flex items-center gap-3">
          {isInterviewer && (
            <>
              <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                <span>
                  {lastSyncAt
                    ? `Live Candidate Sync • ${new Date(lastSyncAt).toLocaleTimeString()}`
                    : 'Waiting for Candidate Activity...'}
                </span>
              </div>

              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-mono font-bold ${
                  totalViolations > 0
                    ? 'bg-rose-950/90 border-rose-700 text-rose-300'
                    : 'bg-emerald-950/80 border-emerald-800 text-emerald-300'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>
                  {totalViolations === 0
                    ? '0 Candidate Violations'
                    : `${totalViolations} Candidate Violation${totalViolations > 1 ? 's' : ''}`}
                </span>
              </div>

              <button
                onClick={handleCopyLink}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white border border-indigo-500 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5 text-indigo-200" />}
                <span>{copied ? 'Candidate Link Copied!' : 'Share Candidate Link'}</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Live Proctoring & Sandbox Activity Banner (Visible ONLY in Reviewer / Interviewer Panel) */}
      {proctoringBanner && isInterviewer && (
        <div
          role="alert"
          className={`px-4 py-2 border-b text-xs font-mono flex items-center justify-between shrink-0 ${
            proctoringBanner.variant === 'success'
              ? 'bg-emerald-950 border-emerald-800 text-emerald-200'
              : proctoringBanner.variant === 'info'
              ? 'bg-slate-900 border-slate-700 text-slate-200'
              : 'bg-rose-950 border-rose-800 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {proctoringBanner.variant === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : proctoringBanner.variant === 'info' ? (
              <Terminal className="w-4 h-4 text-blue-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{proctoringBanner.message}</span>
          </div>
          <span
            className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded font-bold ${
              proctoringBanner.variant === 'success'
                ? 'bg-emerald-900 text-emerald-200'
                : proctoringBanner.variant === 'info'
                ? 'bg-slate-800 text-slate-200'
                : 'bg-rose-900 text-rose-200'
            }`}
          >
            Tab Switches: {tabSwitchCount} &bull; Clipboard Blocked: {clipboardAttemptCount}
          </span>
        </div>
      )}

      {/* Main Workspace Layout */}
      <div className="flex-1 grid grid-cols-12 min-h-0 overflow-hidden">
        {/* CANDIDATE ONLY: Left Problem Brief Panel (4 cols) so candidate only sees necessary challenge info */}
        {!isInterviewer && (
          <div className="col-span-12 lg:col-span-4 bg-slate-900/95 border-r border-slate-800 p-5 flex flex-col justify-between overflow-y-auto space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Bug className="w-4 h-4 text-indigo-400" />
                  <h2 className="text-sm font-bold text-white">Interview Defect Brief</h2>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700 capitalize">
                  {challenge?.difficulty || 'intermediate'}
                </span>
              </div>

              <div>
                <h3 className="text-base font-bold text-white">{challenge?.title || 'Debugging Assessment'}</h3>
                {challenge?.framework && (
                  <p className="text-[11px] font-mono text-indigo-400 mt-0.5">{challenge.framework}</p>
                )}
                <p className="text-xs text-slate-300 leading-relaxed mt-2">
                  {challenge?.description ||
                    'Inspect the workspace files, identify the root cause of the failing assertions, and run the sandbox tests to verify your fix.'}
                </p>
              </div>

              {challenge?.bug_report && (
                <div className="space-y-3 text-xs">
                  {challenge.bug_report.symptoms && (
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                      <span className="text-[10px] uppercase font-mono font-bold text-rose-400 block">
                        Observed Symptoms
                      </span>
                      <p className="text-slate-300 leading-relaxed">{challenge.bug_report.symptoms}</p>
                    </div>
                  )}
                  {challenge.bug_report.expected_behavior && (
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                      <span className="text-[10px] uppercase font-mono font-bold text-emerald-400 block">
                        Expected Invariant
                      </span>
                      <p className="text-slate-300 leading-relaxed">{challenge.bug_report.expected_behavior}</p>
                    </div>
                  )}
                  {challenge.bug_report.scope_boundary && (
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                      <span className="text-[10px] uppercase font-mono font-bold text-amber-400 block">
                        Scope Boundary
                      </span>
                      <p className="text-slate-300 leading-relaxed">{challenge.bug_report.scope_boundary}</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {sealed && (
              <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-800 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>This interview session has been concluded by the interviewer.</span>
              </div>
            )}
          </div>
        )}

        {/* Code Editor & Sandbox Console Column (8 cols) */}
        <div className="col-span-12 lg:col-span-8 flex flex-col border-r border-slate-800 min-h-0 bg-slate-900">
          {/* File tabs + Run Sandbox CTA */}
          <div className="h-10 px-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2 text-xs font-mono">
            <div className="flex items-center gap-1 overflow-x-auto">
              {(challenge?.repository_files?.length
                ? challenge.repository_files
                : [{ path: activeFile, content: filesMap[activeFile] || '' }]
              ).map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => {
                    setActiveFile(f.path);
                    activeFileRef.current = f.path;
                    const fileContent = filesMapRef.current[f.path] ?? '';
                    setLatestCodePreview(fileContent);
                    if (!isInterviewer) {
                      recordProctoringEvent(
                        'FILE_SWITCHED',
                        `Candidate switched active editor tab to ${f.path}`,
                        {
                          detail: fileContent.slice(0, 600),
                          file: f.path,
                        }
                      );
                    }
                  }}
                  className={`px-3 py-1 rounded-t-lg transition-all flex items-center gap-1.5 shrink-0 ${
                    activeFile === f.path
                      ? 'bg-slate-900 text-white font-bold border-t-2 border-indigo-500'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5" />
                  <span>{f.path}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleRunSandbox}
              disabled={runningTests}
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-[11px] flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              <Play className="w-3 h-3" />
              <span>{runningTests ? 'Running...' : 'Run Sandbox Tests'}</span>
            </button>
          </div>

          {/* Monaco Editor */}
          <div className="flex-1 relative min-h-0">
            <Editor
              height="100%"
              theme="vs-dark"
              language={activeFile.endsWith('.py') ? 'python' : 'javascript'}
              value={filesMap[activeFile] ?? ''}
              onChange={(v) => {
                const nextVal = v ?? '';
                setFilesMap((prev) => {
                  const nextMap = {
                    ...prev,
                    [activeFile]: nextVal,
                  };
                  filesMapRef.current = nextMap;
                  scheduleCodeSync(activeFile, nextMap);
                  return nextMap;
                });
              }}
              onMount={(editor) => {
                if (!isInterviewer) {
                  // Block keyboard copy/cut/paste directly inside Monaco instance
                  editor.onKeyDown((e) => {
                    const key = e.browserEvent.key.toLowerCase();
                    const ctrlOrCmd = e.ctrlKey || e.metaKey;
                    if (
                      (ctrlOrCmd && (key === 'c' || key === 'v' || key === 'x')) ||
                      (e.shiftKey && e.browserEvent.key === 'Insert') ||
                      (ctrlOrCmd && e.browserEvent.key === 'Insert')
                    ) {
                      e.preventDefault();
                      e.stopPropagation();
                      const actionLabel =
                        key === 'v' || (e.shiftKey && e.browserEvent.key === 'Insert')
                          ? 'PASTE (Ctrl+V)'
                          : key === 'x'
                          ? 'CUT (Ctrl+X)'
                          : 'COPY (Ctrl+C)';
                      const nextClip = clipboardAttemptCountRef.current + 1;
                      clipboardAttemptCountRef.current = nextClip;
                      setClipboardAttemptCount(nextClip);
                      recordProctoringEvent(
                        'CLIPBOARD_BLOCKED',
                        `Blocked ${actionLabel} inside Monaco Editor (${activeFileRef.current})`,
                        {
                          nextClipCount: nextClip,
                          detail: `Candidate attempted ${actionLabel} inside the code editor on ${activeFileRef.current}.`,
                          file: activeFileRef.current,
                        }
                      );
                    }
                  });
                }
              }}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                lineNumbers: 'on',
                automaticLayout: true,
                contextmenu: isInterviewer,
                dropIntoEditor: { enabled: isInterviewer },
              }}
            />
          </div>

          {/* Bottom Live Execution Terminal */}
          <div className="h-36 bg-black border-t border-slate-800 p-3 font-mono text-xs overflow-y-auto text-slate-300">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 mb-2">
              <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1.5">
                <Terminal className="w-3 h-3 text-blue-400" /> Live Sandbox Execution Console
              </span>
              {runResult ? (
                <span
                  className={`text-[10px] font-bold ${
                    runResult.status === 'accepted' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {runResult.pass_count}/{runResult.total_count} Assertions Passed &bull; {runResult.execution_time_ms}ms
                </span>
              ) : (
                <span className="text-[10px] text-slate-500">Ready — click Run Sandbox Tests to verify edits</span>
              )}
            </div>

            {!runResult ? (
              <p className="text-slate-500">
                Modify the code above and run the isolated sandbox test suite to verify fixes in real time.
              </p>
            ) : (
              <div className="space-y-1">
                {runResult.public_test_results.map((t, idx) => (
                  <div
                    key={`${t.test_case_id}-${idx}`}
                    className={`flex items-start gap-2 ${
                      t.status === 'passed' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {t.status === 'passed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    )}
                    <div>
                      <span>{t.input || `Assertion #${idx + 1}`}</span>
                      {t.error && <span className="block text-[11px] text-rose-300/90">{t.error}</span>}
                    </div>
                  </div>
                ))}
                {runResult.error_output && (
                  <pre className="mt-1.5 p-2 rounded bg-rose-950/50 border border-rose-900/60 text-[11px] text-rose-300 whitespace-pre-wrap">
                    {runResult.error_output}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>

        {/* INTERVIEWER ONLY: Right Interviewer Evaluation & Rubric Column (4 cols) */}
        {isInterviewer && (
          <div className="col-span-12 lg:col-span-4 bg-slate-900/95 p-5 flex flex-col justify-between overflow-y-auto space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-indigo-400" />
                  <h3 className="text-sm font-bold text-white">Evaluator Scorecard</h3>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-950 text-indigo-300 border border-indigo-800">
                  Educator / Admin Only
                </span>
              </div>

              {/* Candidate Specs & Live Focus Status */}
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase text-slate-500 font-bold">Candidate Target</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 border ${
                      candidateFocusState === 'focused'
                        ? 'bg-emerald-950/90 text-emerald-300 border-emerald-800'
                        : 'bg-rose-950/90 text-rose-300 border-rose-700 animate-pulse'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        candidateFocusState === 'focused' ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                    />
                    {candidateFocusState === 'focused'
                      ? 'CANDIDATE FOCUSED'
                      : candidateFocusState === 'tab_hidden'
                      ? 'TAB SWITCHED (AWAY)'
                      : 'WINDOW BLURRED (AWAY)'}
                  </span>
                </div>
                <p className="font-bold text-white">{session?.candidate_name || 'Candidate'}</p>
                <p className="text-[11px] text-slate-400">{challenge?.title}</p>
              </div>

              {/* Live Updated Code Text Snapshot (Shows Candidate's Real-Time Writing Inside Reviewer Panel) */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <FileCode className="w-4 h-4 text-blue-400" />
                    <span>Live Updated Text ({activeFile})</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {(latestCodePreview || filesMap[activeFile] || '').split('\n').length} lines &bull;{' '}
                    {(latestCodePreview || filesMap[activeFile] || '').length} chars
                  </span>
                </div>
                <pre className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-emerald-300 max-h-36 overflow-y-auto whitespace-pre-wrap leading-relaxed">
                  {latestCodePreview || filesMap[activeFile] || '// Waiting for candidate code input...'}
                </pre>
              </div>

              {/* Comprehensive Live Proctoring & Activity Log Panel (All Details for Reviewer) */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <ShieldAlert className={`w-4 h-4 ${totalViolations > 0 ? 'text-rose-400' : 'text-emerald-400'}`} />
                    <span>Live Activity &amp; Proctoring Logs</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                      totalViolations > 0
                        ? 'bg-rose-950 text-rose-300 border-rose-800'
                        : 'bg-emerald-950 text-emerald-300 border-emerald-800'
                    }`}
                  >
                    {totalViolations} Violation{totalViolations === 1 ? '' : 's'} &bull; {proctoringEvents.length} Logs
                  </span>
                </div>

                {/* 4 Detailed Telemetry Metrics */}
                <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">Tab Switches</span>
                    <strong className={tabSwitchCount > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                      {tabSwitchCount}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">Copy/Paste Blocked</span>
                    <strong className={clipboardAttemptCount > 0 ? 'text-amber-400' : 'text-emerald-400'}>
                      {clipboardAttemptCount}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">Code Updates</span>
                    <strong className="text-blue-400">{codeEditCount}</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">Test Executions</span>
                    <strong className="text-indigo-400">{testRunCount}</strong>
                  </div>
                </div>

                {/* Filter Tabs */}
                <div className="flex items-center gap-1 text-[10px] font-mono">
                  {[
                    { id: 'all', label: `All Logs (${proctoringEvents.length})` },
                    { id: 'violations', label: `Violations (${totalViolations})` },
                    { id: 'activity', label: 'Code & Tests' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLogFilter(tab.id as any)}
                      className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                        logFilter === tab.id
                          ? 'bg-indigo-950 text-indigo-300 border-indigo-700 font-bold'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Detailed Chronological Log Feed */}
                <div className="max-h-56 overflow-y-auto space-y-2 pr-1 font-mono text-[11px]">
                  {proctoringEvents
                    .filter((ev) => {
                      const isViolation =
                        ev.type === 'TAB_SWITCH' ||
                        ev.type === 'CLIPBOARD_BLOCKED' ||
                        ev.type === 'CONTEXT_MENU_BLOCKED' ||
                        ev.type === 'DEVTOOLS_BLOCKED';
                      if (logFilter === 'violations') return isViolation;
                      if (logFilter === 'activity') return !isViolation;
                      return true;
                    })
                    .map((ev) => {
                      const isAcceptedSandbox =
                        ev.type === 'SANDBOX_EXECUTED' && ev.message?.includes('[ACCEPTED]');
                      const isFailedSandbox =
                        ev.type === 'SANDBOX_EXECUTED' && !isAcceptedSandbox;
                      const isViolation =
                        ev.type === 'TAB_SWITCH' ||
                        ev.type === 'CLIPBOARD_BLOCKED' ||
                        ev.type === 'CONTEXT_MENU_BLOCKED' ||
                        ev.type === 'DEVTOOLS_BLOCKED';
                      return (
                        <div
                          key={ev.id}
                          className={`p-2.5 rounded-lg border space-y-1 ${
                            isAcceptedSandbox
                              ? 'bg-emerald-950/50 border-emerald-900/70 text-emerald-200'
                              : isViolation || isFailedSandbox
                              ? 'bg-rose-950/50 border-rose-900/70 text-rose-200'
                              : 'bg-slate-900/90 border-slate-800 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded font-bold ${
                                  isViolation || isFailedSandbox
                                    ? 'bg-rose-900/80 text-rose-200'
                                    : ev.type === 'CODE_UPDATED'
                                    ? 'bg-blue-950 text-blue-300 border border-blue-800'
                                    : ev.type === 'SANDBOX_EXECUTED'
                                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                    : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {ev.type.replace(/_/g, ' ')}
                              </span>
                              {ev.file && (
                                <span className="text-slate-400 truncate max-w-[110px]">{ev.file}</span>
                              )}
                            </div>
                            <span className="text-slate-400 shrink-0">{ev.timestamp}</span>
                          </div>
                          <p className="text-[11px] font-semibold leading-snug">{ev.message}</p>
                          {ev.detail && (
                            <pre className="mt-1 p-1.5 rounded bg-black/50 border border-slate-800/80 text-[10px] text-slate-300 max-h-24 overflow-y-auto whitespace-pre-wrap">
                              {ev.detail}
                            </pre>
                          )}
                        </div>
                      );
                    })}
                  {proctoringEvents.length === 0 && (
                    <p className="text-slate-500 text-[11px] py-3 text-center">
                      Waiting for candidate activity. All code edits, file switches, test runs, tab switches, and blocked copy/paste attempts will appear here in real time.
                    </p>
                  )}
                </div>
              </div>

              {/* Rubric Sliders */}
              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between font-mono mb-1">
                    <span className="text-slate-300">Problem-Solving Velocity</span>
                    <strong className="text-indigo-400">{problemSolving}%</strong>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={problemSolving}
                    onChange={(e) => setProblemSolving(Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono mb-1">
                    <span className="text-slate-300">Code Quality &amp; Defensiveness</span>
                    <strong className="text-emerald-400">{codeQuality}%</strong>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={codeQuality}
                    onChange={(e) => setCodeQuality(Number(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono mb-1">
                    <span className="text-slate-300">System Communication</span>
                    <strong className="text-blue-400">{communication}%</strong>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={communication}
                    onChange={(e) => setCommunication(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>
              </div>

              {/* Overall Verdict */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Overall Hiring Recommendation</label>
                <select
                  value={verdict}
                  onChange={(e) => setVerdict(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="STRONG_HIRE">STRONG HIRE (Top 5% Debugging Velocity)</option>
                  <option value="HIRE_RECOMMENDED">HIRE RECOMMENDED (Passes Production Criteria)</option>
                  <option value="NEUTRAL">NEUTRAL (Needs Guidance on Concurrency)</option>
                  <option value="NO_HIRE">NO HIRE (Fails System Invariants)</option>
                </select>
              </div>

              {/* Notepad */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Private Interviewer Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Candidate immediately analyzed the concurrency lock before writing atomic mutex. Strong reasoning under pressure."
                  rows={4}
                  className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
                />
              </div>
            </div>

            {/* Action Button */}
            <div className="pt-3 border-t border-slate-800 space-y-2">
              {evalError && (
                <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-800 text-rose-300 text-[11px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{evalError}</span>
                </div>
              )}
              {sealed ? (
                <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-800 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Interview evaluation sealed and appended to candidate record.</span>
                </div>
              ) : (
                <button
                  onClick={handleSaveEvaluation}
                  disabled={savingRubric}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Award className="w-4 h-4" />
                  <span>{savingRubric ? 'Sealing Evaluation...' : 'Conclude & Seal Interview Dossier'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* One-Time Initial Notice for Candidate when Interview Opens */}
      {!isInterviewer && !candidateRulesAccepted && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-indigo-700/80 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-950 border border-indigo-700 text-indigo-400">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Live Interview Notice</h3>
                <p className="text-xs font-mono text-indigo-300">
                  Session {sessionCode}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs text-slate-300 leading-relaxed">
              <p className="font-semibold text-white">
                Please note before starting your interview:
              </p>
              <ul className="space-y-1.5 list-disc list-inside text-slate-300">
                <li>
                  <strong className="text-white">Copy, Cut, and Paste</strong> from any source are disabled.
                </li>
                <li>
                  <strong className="text-white">Tab switching</strong> or leaving this browser window is not allowed while the interview is open.
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setCandidateRulesAccepted(true)}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-colors cursor-pointer"
            >
              I Understand — Start Interview
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
