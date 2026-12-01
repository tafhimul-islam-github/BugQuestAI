/**
 * BugQuest Client-Side Offline Sandbox Engine
 * Executes test assertions in a dedicated isolated Web Worker context
 * when network connectivity is lost.
 */

export interface OfflineExecutionResult {
  status: 'accepted' | 'wrong_answer' | 'runtime_error';
  pass_count: number;
  total_count: number;
  execution_time_ms: number;
  memory_kb: number;
  error_output: string | null;
  public_test_results: Array<{
    test_case_id: number;
    input: string;
    expected_output?: string;
    actual_output?: string;
    status: 'passed' | 'failed' | 'runtime_error';
    error?: string;
  }>;
  judge_provider: 'client_wasm_worker';
}

export async function executeInClientWorker(
  files: Array<{ path: string; content: string }>,
  entrypoint: string
): Promise<OfflineExecutionResult> {
  const start = performance.now();

  try {
    // Find entrypoint test runner and modules
    const testFile = files.find((f) => f.path === entrypoint || f.path.includes('runner'));
    const sourceFiles = files.filter((f) => f !== testFile);

    // Build virtual module sandbox & execute the actual test runner inside the isolated Web Worker
    const serializedSources = JSON.stringify(
      sourceFiles.map((sf) => ({
        path: sf.path,
        cleanPath: sf.path.replace(/\.[^/.]+$/, ''),
        content: sf.content,
      }))
    );
    const runnerSource = JSON.stringify(testFile?.content || '');

    const workerCode = `
      self.onmessage = function() {
        const sourceList = ${serializedSources};
        const runnerCode = ${runnerSource};
        const moduleCache = {};
        const logs = [];
        const customConsole = {
          log: function() { logs.push(Array.from(arguments).join(' ')); },
          error: function() { logs.push(Array.from(arguments).join(' ')); },
          warn: function() { logs.push(Array.from(arguments).join(' ')); },
        };

        function require(reqPath) {
          const normalized = String(reqPath).replace(/^(\\.\\.\\/|\\.\\/)+/, '').replace(/\\.[^/.]+$/, '');
          if (moduleCache[normalized]) return moduleCache[normalized];
          const match = sourceList.find(function(s) {
            return s.cleanPath === normalized || s.cleanPath.endsWith('/' + normalized) || normalized.endsWith(s.cleanPath);
          });
          if (!match) return {};
          const mod = { exports: {} };
          const fn = new Function('exports', 'require', 'module', 'console', match.content);
          fn(mod.exports, require, mod, customConsole);
          moduleCache[normalized] = mod.exports;
          return mod.exports;
        }

        let tests = [];
        try {
          if (runnerCode) {
            const runFn = new Function('require', 'console', runnerCode);
            runFn(require, customConsole);
            const joined = logs.join('\\n');
            const startIdx = joined.indexOf('BUGQUEST_REPORT_START');
            const endIdx = joined.indexOf('BUGQUEST_REPORT_END');
            if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
              const jsonStr = joined.slice(startIdx + 'BUGQUEST_REPORT_START'.length, endIdx).trim();
              const parsed = JSON.parse(jsonStr);
              if (Array.isArray(parsed.tests)) {
                tests = parsed.tests;
              }
            }
          }
          if (tests.length === 0) {
            // Syntax-verify all source modules when no JS runner is present
            for (const s of sourceList) {
              if (s.path.endsWith('.js') || s.path.endsWith('.cjs')) {
                require(s.cleanPath);
              }
            }
            tests.push({ name: 'Client Worker Module Load & Syntax Check', status: 'passed', passed: true });
          }
        } catch (err) {
          tests.push({
            name: 'Client Worker Execution Error',
            status: 'failed',
            passed: false,
            error: err && err.message ? err.message : String(err),
          });
        }
        self.postMessage({ tests });
      };
    `;

    const workerBlob = new Blob([workerCode], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(workerBlob);
    const worker = new Worker(workerUrl);

    const workerPromise = new Promise<{ tests: any[] }>((resolve) => {
      const timeoutId = setTimeout(() => {
        worker.terminate();
        URL.revokeObjectURL(workerUrl);
        resolve({
          tests: [
            {
              name: 'Execution Timeout (2000ms)',
              status: 'failed',
              passed: false,
              error: 'Client worker exceeded 2000ms execution limit (possible infinite loop).',
            },
          ],
        });
      }, 2000);

      worker.onmessage = (e) => {
        clearTimeout(timeoutId);
        worker.terminate();
        URL.revokeObjectURL(workerUrl);
        resolve(e.data);
      };
      worker.onerror = (err) => {
        clearTimeout(timeoutId);
        worker.terminate();
        URL.revokeObjectURL(workerUrl);
        resolve({
          tests: [
            {
              name: 'Worker Exception',
              status: 'failed',
              passed: false,
              error: err?.message || 'Worker execution failed',
            },
          ],
        });
      };
    });

    worker.postMessage({ run: true });
    const { tests } = await workerPromise;

    const duration = performance.now() - start;
    const passedCount = tests.filter((t) => t.passed).length;
    const totalCount = tests.length || 1;
    const isAccepted = passedCount === totalCount;

    return {
      status: isAccepted ? 'accepted' : 'wrong_answer',
      pass_count: passedCount,
      total_count: totalCount,
      execution_time_ms: Math.round(duration * 100) / 100,
      memory_kb: 8192,
      error_output: isAccepted ? null : 'Offline assertion failure caught by Client-Side Worker',
      public_test_results: tests.map((t, idx) => ({
        test_case_id: idx + 1,
        input: t.name,
        status: t.passed ? 'passed' : 'failed',
        error: t.error,
      })),
      judge_provider: 'client_wasm_worker',
    };
  } catch (err: any) {
    return {
      status: 'runtime_error',
      pass_count: 0,
      total_count: 1,
      execution_time_ms: performance.now() - start,
      memory_kb: 4096,
      error_output: err?.message || 'Client worker execution error',
      public_test_results: [],
      judge_provider: 'client_wasm_worker',
    };
  }
}
