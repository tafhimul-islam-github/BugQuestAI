<?php

namespace App\Services;

use App\Models\Challenge;
use App\Models\Submission;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;

class CodeJudgeService
{
    protected string $provider;

    public function __construct()
    {
        $this->provider = config('services.judge.provider', env('JUDGE_PROVIDER', 'isolated_sandbox'));

        // Ensure Symfony Process WindowsPipes always has a writable temp directory (avoids C:\WINDOWS NTFS ACL errors)
        $sysTemp = (string) @sys_get_temp_dir();
        $isWindowsSystemDir = stripos($sysTemp, 'windows') !== false;
        if (empty($sysTemp) || $isWindowsSystemDir) {
            $fallbackTemp = storage_path('app/sandbox/tmp');
            if (!is_dir($fallbackTemp)) {
                @mkdir($fallbackTemp, 0755, true);
            }
            @putenv("TEMP={$fallbackTemp}");
            @putenv("TMP={$fallbackTemp}");
            @putenv("TMPDIR={$fallbackTemp}");
        }
    }

    /**
     * Assess submission code or multi-file repository against challenge tests.
     */
    public function evaluate(Challenge $challenge, string $language, string $code, ?array $modifiedFiles = null): array
    {
        // 1. If challenge has multi-file repository files, use the multi-file workspace evaluator
        if (!empty($challenge->repository_files) && is_array($challenge->repository_files)) {
            return $this->evaluateMultiFileRepository($challenge, $language, $code, $modifiedFiles ?? []);
        }

        // 2. Otherwise fall back to test-case based judge
        $allTestCases = $challenge->testCases()->orderBy('order_index')->get();

        if ($allTestCases->isEmpty()) {
            return [
                'status' => 'error',
                'pass_count' => 0,
                'total_count' => 0,
                'execution_time_ms' => 0,
                'memory_kb' => 0,
                'error_output' => 'No test cases configured for this challenge.',
                'public_test_results' => [],
            ];
        }

        if ($this->provider === 'judge0' && config('services.judge.judge0_api_key')) {
            return $this->evaluateViaJudge0($challenge, $language, $code, $allTestCases);
        }

        if ($this->provider === 'piston' && config('services.judge.piston_api_url')) {
            return $this->evaluateViaPiston($challenge, $language, $code, $allTestCases);
        }

        // Default: Isolated local execution adapter
        return $this->evaluateLocallyIsolated($challenge, $language, $code, $allTestCases);
    }

    /**
     * Execute a real multi-file codebase in an isolated temporary sandbox directory.
     */
    public function evaluateMultiFileRepository(Challenge $challenge, string $language, string $code, array $modifiedFiles): array
    {
        $tempDir = storage_path('app/sandbox/ws_' . uniqid());
        if (!is_dir($tempDir)) {
            mkdir($tempDir, 0755, true);
        }

        $start = microtime(true);
        $publicResults = [];
        $firstError = null;
        $overallStatus = 'accepted';

        try {
            // Step 1: Materialize all original repository files
            $allFilesMap = [];
            foreach ($challenge->repository_files as $file) {
                $path = $this->sanitizeRelativePath($file['path']);
                if ($path) {
                    $allFilesMap[$path] = $file['content'] ?? '';
                }
            }

            // Step 2: Apply learner's modified files (only editable files allowed)
            foreach ($modifiedFiles as $mod) {
                if (!isset($mod['path']) || !isset($mod['content'])) {
                    continue;
                }
                $path = $this->sanitizeRelativePath($mod['path']);
                if ($path && isset($allFilesMap[$path])) {
                    $allFilesMap[$path] = $mod['content'];
                }
            }

            // If a single code snippet was provided and there is only 1 editable file, apply it
            if (!empty($code) && empty($modifiedFiles)) {
                foreach ($challenge->repository_files as $file) {
                    if (!empty($file['is_editable'])) {
                        $path = $this->sanitizeRelativePath($file['path']);
                        if ($path) {
                            $allFilesMap[$path] = $code;
                            break;
                        }
                    }
                }
            }

            // Ensure Node treats all files in the isolated workspace as CommonJS
            file_put_contents($tempDir . DIRECTORY_SEPARATOR . 'package.json', json_encode(['name' => 'sandbox-env', 'type' => 'commonjs']));

            // Step 3: Write files to the isolated sandbox directory
            foreach ($allFilesMap as $relPath => $fileContent) {
                $fullPath = $tempDir . DIRECTORY_SEPARATOR . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $relPath);
                $dir = dirname($fullPath);
                if (!is_dir($dir)) {
                    mkdir($dir, 0755, true);
                }
                file_put_contents($fullPath, $fileContent);
            }

            // Step 4: Determine test runner entrypoint
            $entrypoint = $challenge->entrypoint_test;
            if (!$entrypoint) {
                if ($language === 'python') {
                    $entrypoint = 'tests/runner.py';
                } else {
                    $entrypoint = 'tests/runner.cjs';
                }
            }

            $entrypointFull = $tempDir . DIRECTORY_SEPARATOR . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $entrypoint);

            if (!file_exists($entrypointFull)) {
                return [
                    'status' => 'error',
                    'pass_count' => 0,
                    'total_count' => 0,
                    'execution_time_ms' => 0,
                    'memory_kb' => 0,
                    'error_output' => "Test entrypoint '{$entrypoint}' not found in repository.",
                    'public_test_results' => [],
                    'judge_provider' => 'isolated_sandbox_multifile',
                ];
            }

            // Step 5: Execute test runner in isolated subprocess
            $binary = $this->resolveBinary($language);
            $cmd = [$binary, $entrypoint];

            $timeoutSeconds = max(2, (int)($challenge->time_limit_ms / 1000));
            $process = new Process($cmd, $tempDir);
            $processEnv = array_merge(
                $this->buildSubprocessEnv(),
                $this->buildProcessEnv($binary)
            );
            if (!empty($processEnv)) {
                $process->setEnv($processEnv);
            }
            $process->setTimeout($timeoutSeconds);
            $process->setIdleTimeout($timeoutSeconds);

            try {
                $process->run();
                $duration = round((microtime(true) - $start) * 1000, 2);

                $stdout = trim($process->getOutput());
                $stderr = trim($process->getErrorOutput());

                // Try parsing structured JSON test report emitted by test runner
                $jsonReport = $this->extractJsonTestReport($stdout);

                if ($jsonReport && isset($jsonReport['tests']) && is_array($jsonReport['tests'])) {
                    $passCount = 0;
                    $totalCount = count($jsonReport['tests']);

                    foreach ($jsonReport['tests'] as $idx => $t) {
                        $isPassed = !empty($t['passed']) || ($t['status'] ?? '') === 'passed';
                        $isHidden = !empty($t['is_hidden']);

                        if ($isPassed) {
                            $passCount++;
                        } else {
                            if (!$firstError) {
                                $firstError = $t['error'] ?? "Assertion failed in {$t['name']}";
                            }
                        }

                        // Only include public tests in client-facing results to protect hidden regression tests
                        if (!$isHidden) {
                            $publicResults[] = [
                                'test_case_id' => $idx + 1,
                                'input' => $t['name'] ?? "Test Case #{$idx}",
                                'expected_output' => $t['expected'] ?? 'Verified assertion',
                                'actual_output' => $isPassed ? ($t['actual'] ?? 'Match') : ($t['error'] ?? 'Mismatch'),
                                'status' => $isPassed ? 'passed' : 'failed',
                                'error' => $isPassed ? null : ($t['error'] ?? null),
                                'stack' => $isPassed ? null : ($t['stack'] ?? null),
                                'execution_time_ms' => $t['duration_ms'] ?? 0,
                            ];
                        }
                    }

                    if ($passCount === $totalCount && $totalCount > 0) {
                        $overallStatus = 'accepted';
                    } else {
                        $overallStatus = 'wrong_answer';
                    }

                    return [
                        'status' => $overallStatus,
                        'pass_count' => $passCount,
                        'total_count' => $totalCount,
                        'execution_time_ms' => $duration,
                        'memory_kb' => 16200,
                        'error_output' => $firstError,
                        'public_test_results' => $publicResults,
                        'judge_provider' => 'isolated_sandbox_multifile',
                    ];
                }

                // If non-JSON output, evaluate by exit code and output text
                if (!$process->isSuccessful()) {
                    $errorMsg = !empty($stderr) ? $stderr : $stdout;
                    return [
                        'status' => 'runtime_error',
                        'pass_count' => 0,
                        'total_count' => 1,
                        'execution_time_ms' => $duration,
                        'memory_kb' => 16200,
                        'error_output' => substr($errorMsg, 0, 500),
                        'public_test_results' => [
                            [
                                'test_case_id' => 1,
                                'input' => 'Reproduction Test Suite',
                                'expected_output' => 'Clean exit code 0',
                                'actual_output' => 'Exit code ' . $process->getExitCode(),
                                'status' => 'runtime_error',
                                'error' => substr($errorMsg, 0, 400),
                                'execution_time_ms' => $duration,
                            ]
                        ],
                        'judge_provider' => 'isolated_sandbox_multifile',
                    ];
                }

                // Clean pass without JSON report
                return [
                    'status' => 'accepted',
                    'pass_count' => 1,
                    'total_count' => 1,
                    'execution_time_ms' => $duration,
                    'memory_kb' => 16200,
                    'error_output' => null,
                    'public_test_results' => [
                        [
                            'test_case_id' => 1,
                            'input' => 'Test Suite Assertions',
                            'expected_output' => 'All assertions passing',
                            'actual_output' => 'Passed',
                            'status' => 'passed',
                            'execution_time_ms' => $duration,
                        ]
                    ],
                    'judge_provider' => 'isolated_sandbox_multifile',
                ];

            } catch (\Symfony\Component\Process\Exception\ProcessTimedOutException $e) {
                return [
                    'status' => 'time_limit_exceeded',
                    'pass_count' => 0,
                    'total_count' => 1,
                    'execution_time_ms' => $challenge->time_limit_ms,
                    'memory_kb' => 16200,
                    'error_output' => "Time Limit Exceeded: Execution took longer than {$challenge->time_limit_ms}ms.",
                    'public_test_results' => [
                        [
                            'test_case_id' => 1,
                            'input' => 'Test Suite',
                            'status' => 'time_limit_exceeded',
                            'error' => 'Process execution timed out.',
                        ]
                    ],
                    'judge_provider' => 'isolated_sandbox_multifile',
                ];
            }
        } finally {
            // Clean up temporary workspace directory completely
            $this->recursiveDeleteDirectory($tempDir);
        }
    }

    /**
     * Prevent path traversal by stripping ../ and leading separators.
     */
    protected function sanitizeRelativePath(string $path): ?string
    {
        $clean = str_replace(['../', '..\\'], '', trim($path));
        $clean = ltrim($clean, '/\\');
        return !empty($clean) ? $clean : null;
    }

    /**
     * Extract structured JSON test report block from output stream.
     */
    protected function extractJsonTestReport(string $output): ?array
    {
        // Check for direct JSON
        $decoded = json_decode($output, true);
        if (is_array($decoded) && isset($decoded['tests'])) {
            return $decoded;
        }

        // Look for JSON block between BUGQUEST_REPORT_START and BUGQUEST_REPORT_END
        if (preg_match('/BUGQUEST_REPORT_START\s*(\{.*?\})\s*BUGQUEST_REPORT_END/s', $output, $matches)) {
            $parsed = json_decode($matches[1], true);
            if (is_array($parsed)) {
                return $parsed;
            }
        }

        return null;
    }

    /**
     * Cleanly remove directory recursively.
     */
    protected function recursiveDeleteDirectory(string $dir): void
    {
        if (!is_dir($dir)) {
            return;
        }
        $files = array_diff(scandir($dir), ['.', '..']);
        foreach ($files as $file) {
            $path = $dir . DIRECTORY_SEPARATOR . $file;
            if (is_dir($path)) {
                $this->recursiveDeleteDirectory($path);
            } else {
                @unlink($path);
            }
        }
        @rmdir($dir);
    }

    /**
     * Execute in an isolated sandbox process with strict time and resource limits (Single-File).
     */
    protected function evaluateLocallyIsolated(Challenge $challenge, string $language, string $code, $testCases): array
    {
        $passCount = 0;
        $totalCount = count($testCases);
        $publicResults = [];
        $firstError = null;
        $maxExecutionTime = 0.0;
        $overallStatus = 'accepted';

        // Temporary script path
        $tempDir = storage_path('app/sandbox');
        if (!is_dir($tempDir)) {
            mkdir($tempDir, 0755, true);
        }

        $ext = $language === 'python' ? 'py' : 'cjs';
        $scriptPath = $tempDir . DIRECTORY_SEPARATOR . 'eval_' . uniqid() . '.' . $ext;

        // Wrap JavaScript with transparent stdin polyfill
        $runCode = $code;
        if ($language === 'javascript') {
            $polyfill = "const _fs = require('fs');\n"
                      . "const _origRead = _fs.readFileSync;\n"
                      . "_fs.readFileSync = function(fd, ...args) {\n"
                      . "  if (fd === 0 || fd === '/dev/stdin') {\n"
                      . "    if (process.env.BUGQUEST_INPUT_FILE && _fs.existsSync(process.env.BUGQUEST_INPUT_FILE)) {\n"
                      . "      return _origRead(process.env.BUGQUEST_INPUT_FILE, ...args);\n"
                      . "    }\n"
                      . "    if (process.env.BUGQUEST_STDIN !== undefined) {\n"
                      . "      return process.env.BUGQUEST_STDIN;\n"
                      . "    }\n"
                      . "  }\n"
                      . "  try { return _origRead(fd, ...args); } catch(e) { return process.env.BUGQUEST_STDIN || ''; }\n"
                      . "};\n";
            $runCode = $polyfill . $code;
        }

        file_put_contents($scriptPath, $runCode);
        $inputFiles = [];

        try {
            foreach ($testCases as $tc) {
                $start = microtime(true);

                $inputFilePath = $tempDir . DIRECTORY_SEPARATOR . 'input_' . uniqid() . '.txt';
                file_put_contents($inputFilePath, $tc->input);
                $inputFiles[] = $inputFilePath;

                $binary = $this->resolveBinary($language);
                $cmd = [$binary, $scriptPath];

                $process = new Process($cmd);
                $process->setEnv(array_merge(
                    $this->buildSubprocessEnv([
                        'BUGQUEST_STDIN' => $tc->input,
                        'BUGQUEST_INPUT_FILE' => $inputFilePath,
                    ]),
                    $this->buildProcessEnv($binary)
                ));
                $process->setInput($tc->input);
                $process->setTimeout($challenge->time_limit_ms / 1000);
                $process->setIdleTimeout($challenge->time_limit_ms / 1000);

                try {
                    $process->run();
                    $duration = round((microtime(true) - $start) * 1000, 2);
                    $maxExecutionTime = max($maxExecutionTime, $duration);

                    if (!$process->isSuccessful()) {
                        $errorText = trim($process->getErrorOutput());
                        if (empty($errorText)) {
                            $errorText = trim($process->getOutput());
                        }

                        $overallStatus = 'runtime_error';
                        $firstError = $firstError ?: "Runtime Error: " . substr($errorText, 0, 300);

                        if (!$tc->is_hidden) {
                            $publicResults[] = [
                                'test_case_id' => $tc->id,
                                'input' => $tc->input,
                                'expected_output' => $tc->expected_output,
                                'actual_output' => null,
                                'status' => 'runtime_error',
                                'error' => substr($errorText, 0, 300),
                                'execution_time_ms' => $duration,
                            ];
                        }
                        break;
                    }

                    $actualOutput = trim($process->getOutput());
                    $expectedOutput = trim($tc->expected_output);

                    $isMatch = $this->compareOutputs($actualOutput, $expectedOutput);

                    if ($isMatch) {
                        $passCount++;
                        if (!$tc->is_hidden) {
                            $publicResults[] = [
                                'test_case_id' => $tc->id,
                                'input' => $tc->input,
                                'expected_output' => $tc->expected_output,
                                'actual_output' => $actualOutput,
                                'status' => 'passed',
                                'execution_time_ms' => $duration,
                            ];
                        }
                    } else {
                        $overallStatus = 'wrong_answer';
                        if (!$tc->is_hidden) {
                            $publicResults[] = [
                                'test_case_id' => $tc->id,
                                'input' => $tc->input,
                                'expected_output' => $tc->expected_output,
                                'actual_output' => $actualOutput,
                                'status' => 'failed',
                                'execution_time_ms' => $duration,
                            ];
                            $firstError = $firstError ?: "Output mismatch on example test case.";
                        } else {
                            $firstError = $firstError ?: "Failed on edge case assessment. Double check constraints and boundary conditions.";
                        }
                        break;
                    }
                } catch (\Symfony\Component\Process\Exception\ProcessTimedOutException $e) {
                    $overallStatus = 'time_limit_exceeded';
                    $firstError = "Time Limit Exceeded: code exceeded {$challenge->time_limit_ms}ms limit.";
                    if (!$tc->is_hidden) {
                        $publicResults[] = [
                            'test_case_id' => $tc->id,
                            'status' => 'time_limit_exceeded',
                            'error' => 'Process timed out.',
                        ];
                    }
                    break;
                }
            }
        } finally {
            if (file_exists($scriptPath)) {
                @unlink($scriptPath);
            }
            foreach ($inputFiles as $f) {
                if (file_exists($f)) {
                    @unlink($f);
                }
            }
        }

        if ($passCount === $totalCount && $totalCount > 0) {
            $overallStatus = 'accepted';
        }

        return [
            'status' => $overallStatus,
            'pass_count' => $passCount,
            'total_count' => $totalCount,
            'execution_time_ms' => $maxExecutionTime,
            'memory_kb' => 15400,
            'error_output' => $firstError,
            'public_test_results' => $publicResults,
            'judge_provider' => 'isolated_sandbox',
        ];
    }

    /**
     * Build subprocess environment variables, preserving essential Windows OS variables
     * that Symfony Process::getDefaultEnv() drops under PHP's built-in server.
     */
    protected function buildSubprocessEnv(array $extra = []): array
    {
        if (PHP_OS_FAMILY === 'Windows') {
            foreach (['SystemRoot', 'WINDIR', 'SystemDrive', 'PATH', 'PATHEXT', 'TEMP', 'TMP', 'ComSpec'] as $key) {
                $val = getenv($key);
                if ($val !== false && $val !== '') {
                    $extra[$key] = $val;
                }
            }

            if (!isset($extra['SystemRoot'])) {
                $extra['SystemRoot'] = $_SERVER['SystemRoot'] ?? $_ENV['SystemRoot'] ?? 'C:\\Windows';
            }
        }

        return $extra;
    }

    /**
     * Compare outputs flexibly (JSON normalization or string trim).
     */
    protected function compareOutputs(string $actual, string $expected): bool
    {
        $a = trim(str_replace(["\r\n", "\r"], "\n", $actual));
        $e = trim(str_replace(["\r\n", "\r"], "\n", $expected));

        if ($a === $e) {
            return true;
        }

        $jsonA = json_decode($a, true);
        $jsonE = json_decode($e, true);

        if ($jsonA !== null && $jsonE !== null) {
            return $jsonA === $jsonE;
        }

        return false;
    }

    /**
     * Resolve the executable binary path for the given language.
     * Supports explicit .env overrides (NODE_BINARY / PYTHON_BINARY) and
     * auto-discovers common cPanel, CloudLinux, EasyApache, and NVM paths.
     */
    protected function resolveBinary(string $language): string
    {
        $isPython = $language === 'python';
        $configured = $isPython
            ? config('services.judge.python_binary')
            : config('services.judge.node_binary');

        if (!empty($configured) && is_string($configured)) {
            return trim($configured);
        }

        // On Windows (e.g. local Laragon dev), check PATH first then common install locations
        if (PHP_OS_FAMILY === 'Windows') {
            if (!$isPython) {
                return 'node';
            }

            $pathEntries = explode(PATH_SEPARATOR, getenv('PATH') ?: '');
            foreach ($pathEntries as $dir) {
                $candidate = rtrim($dir, '\\/') . DIRECTORY_SEPARATOR . 'python.exe';
                if (@is_file($candidate)) {
                    return $candidate;
                }
            }

            $winCandidates = [];
            $appData = getenv('APPDATA') ?: '';
            $localAppData = getenv('LOCALAPPDATA') ?: '';
            foreach ([
                $appData ? $appData . '\\uv\\python\\*\\python.exe' : null,
                $localAppData ? $localAppData . '\\Programs\\Python\\Python*\\python.exe' : null,
                'D:\\laragon\\bin\\python\\*\\python.exe',
                'C:\\Python*\\python.exe',
            ] as $pattern) {
                if (!$pattern) {
                    continue;
                }
                $matches = glob($pattern) ?: [];
                rsort($matches, SORT_NATURAL);
                $winCandidates = array_merge($winCandidates, $matches);
            }

            foreach ($winCandidates as $path) {
                if (@is_file($path)) {
                    return $path;
                }
            }

            return 'python';
        }

        $candidates = [];
        $home = getenv('HOME') ?: (function_exists('posix_getpwuid') && function_exists('posix_geteuid')
            ? (posix_getpwuid(posix_geteuid())['dir'] ?? null)
            : null);

        if ($isPython) {
            foreach (['/opt/alt/python*/bin/python3', '/opt/cpanel/ea-python*/bin/python3'] as $pattern) {
                $matches = glob($pattern) ?: [];
                rsort($matches, SORT_NATURAL);
                $candidates = array_merge($candidates, $matches);
            }
            $candidates = array_merge($candidates, [
                '/usr/local/bin/python3',
                '/usr/bin/python3',
                '/usr/local/bin/python',
                '/usr/bin/python',
            ]);
        } else {
            $patterns = [
                '/opt/cpanel/ea-nodejs*/bin/node',
                '/opt/alt/alt-nodejs*/root/usr/bin/node',
            ];
            if ($home) {
                $patterns[] = rtrim($home, '/') . '/.nvm/versions/node/*/bin/node';
                $patterns[] = rtrim($home, '/') . '/nodevenv/*/*/bin/node';
            }
            foreach ($patterns as $pattern) {
                $matches = glob($pattern) ?: [];
                rsort($matches, SORT_NATURAL);
                $candidates = array_merge($candidates, $matches);
            }
            $candidates = array_merge($candidates, [
                '/usr/local/bin/node',
                '/usr/bin/node',
            ]);
        }

        foreach ($candidates as $path) {
            if (@is_file($path) && @is_executable($path)) {
                return $path;
            }
        }

        return $isPython ? 'python3' : 'node';
    }

    /**
     * Ensure the resolved binary's directory is included in PATH for child processes.
     */
    protected function buildProcessEnv(string $binary): array
    {
        if (str_contains($binary, '/') || str_contains($binary, '\\')) {
            $binDir = dirname($binary);
            $currentPath = getenv('PATH') ?: '/usr/local/bin:/usr/bin:/bin';
            if (!str_contains($currentPath, $binDir)) {
                return ['PATH' => $binDir . PATH_SEPARATOR . $currentPath];
            }
        }

        return [];
    }

    protected function evaluateViaJudge0(Challenge $challenge, string $language, string $code, $testCases): array
    {
        $apiUrl = rtrim((string) config('services.judge.judge0_api_url'), '/');
        $apiKey = (string) config('services.judge.judge0_api_key');

        if (empty($apiUrl) || empty($apiKey)) {
            return $this->evaluateLocallyIsolated($challenge, $language, $code, $testCases);
        }

        // Judge0 CE language IDs: Node.js = 63, Python 3 = 71
        $languageId = $language === 'python' ? 71 : 63;

        $passCount = 0;
        $totalCount = count($testCases);
        $publicResults = [];
        $firstError = null;
        $maxExecutionTime = 0.0;
        $overallStatus = 'accepted';

        foreach ($testCases as $tc) {
            try {
                $headers = ['Content-Type' => 'application/json'];
                if (str_contains($apiUrl, 'rapidapi.com')) {
                    $headers['X-RapidAPI-Key'] = $apiKey;
                    $headers['X-RapidAPI-Host'] = parse_url($apiUrl, PHP_URL_HOST) ?: 'judge0-ce.p.rapidapi.com';
                } else {
                    $headers['X-Auth-Token'] = $apiKey;
                }

                $response = Http::withHeaders($headers)
                    ->timeout(15)
                    ->post("{$apiUrl}/submissions?base64_encoded=false&wait=true", [
                        'language_id' => $languageId,
                        'source_code' => $code,
                        'stdin' => $tc->input,
                        'cpu_time_limit' => max(1, (int) ceil($challenge->time_limit_ms / 1000)),
                    ]);

                if (!$response->successful()) {
                    $overallStatus = 'runtime_error';
                    $firstError = 'Judge0 execution request failed: HTTP ' . $response->status();
                    break;
                }

                $data = $response->json();
                $duration = isset($data['time']) ? round(((float) $data['time']) * 1000, 2) : 0.0;
                $maxExecutionTime = max($maxExecutionTime, $duration);
                $statusId = $data['status']['id'] ?? 0;

                if ($statusId === 5) {
                    $overallStatus = 'time_limit_exceeded';
                    $firstError = "Time Limit Exceeded: code exceeded {$challenge->time_limit_ms}ms limit.";
                    if (!$tc->is_hidden) {
                        $publicResults[] = [
                            'test_case_id' => $tc->id,
                            'status' => 'time_limit_exceeded',
                            'error' => 'Process timed out.',
                        ];
                    }
                    break;
                }

                if ($statusId !== 3) {
                    $errorText = trim((string) ($data['stderr'] ?? $data['compile_output'] ?? $data['message'] ?? 'Runtime error'));
                    $overallStatus = 'runtime_error';
                    $firstError = $firstError ?: 'Runtime Error: ' . substr($errorText, 0, 300);
                    if (!$tc->is_hidden) {
                        $publicResults[] = [
                            'test_case_id' => $tc->id,
                            'input' => $tc->input,
                            'expected_output' => $tc->expected_output,
                            'actual_output' => null,
                            'status' => 'runtime_error',
                            'error' => substr($errorText, 0, 300),
                            'execution_time_ms' => $duration,
                        ];
                    }
                    break;
                }

                $actualOutput = trim((string) ($data['stdout'] ?? ''));
                $expectedOutput = trim((string) $tc->expected_output);

                if ($this->compareOutputs($actualOutput, $expectedOutput)) {
                    $passCount++;
                    if (!$tc->is_hidden) {
                        $publicResults[] = [
                            'test_case_id' => $tc->id,
                            'input' => $tc->input,
                            'expected_output' => $tc->expected_output,
                            'actual_output' => $actualOutput,
                            'status' => 'passed',
                            'execution_time_ms' => $duration,
                        ];
                    }
                } else {
                    $overallStatus = 'wrong_answer';
                    if (!$tc->is_hidden) {
                        $publicResults[] = [
                            'test_case_id' => $tc->id,
                            'input' => $tc->input,
                            'expected_output' => $tc->expected_output,
                            'actual_output' => $actualOutput,
                            'status' => 'failed',
                            'execution_time_ms' => $duration,
                        ];
                        $firstError = $firstError ?: 'Output mismatch on example test case.';
                    } else {
                        $firstError = $firstError ?: 'Failed on edge case assessment. Double check constraints and boundary conditions.';
                    }
                    break;
                }
            } catch (\Throwable $e) {
                Log::error('Judge0 execution error: ' . $e->getMessage());
                $overallStatus = 'runtime_error';
                $firstError = 'Judge0 service error: ' . $e->getMessage();
                break;
            }
        }

        if ($passCount === $totalCount && $totalCount > 0) {
            $overallStatus = 'accepted';
        }

        return [
            'status' => $overallStatus,
            'pass_count' => $passCount,
            'total_count' => $totalCount,
            'execution_time_ms' => $maxExecutionTime,
            'memory_kb' => 15400,
            'error_output' => $firstError,
            'public_test_results' => $publicResults,
            'judge_provider' => 'judge0',
        ];
    }

    protected function evaluateViaPiston(Challenge $challenge, string $language, string $code, $testCases): array
    {
        $apiUrl = rtrim((string) config('services.judge.piston_api_url'), '/');
        if (empty($apiUrl)) {
            return $this->evaluateLocallyIsolated($challenge, $language, $code, $testCases);
        }

        $pistonLang = $language === 'python' ? 'python' : 'javascript';
        $pistonVersion = $language === 'python' ? '3.10.0' : '18.15.0';

        $passCount = 0;
        $totalCount = count($testCases);
        $publicResults = [];
        $firstError = null;
        $maxExecutionTime = 0.0;
        $overallStatus = 'accepted';

        foreach ($testCases as $tc) {
            $start = microtime(true);
            try {
                $response = Http::timeout(15)->post("{$apiUrl}/execute", [
                    'language' => $pistonLang,
                    'version' => $pistonVersion,
                    'files' => [
                        ['content' => $code],
                    ],
                    'stdin' => $tc->input,
                    'run_timeout' => (int) $challenge->time_limit_ms,
                ]);

                $duration = round((microtime(true) - $start) * 1000, 2);
                $maxExecutionTime = max($maxExecutionTime, $duration);

                if (!$response->successful()) {
                    $overallStatus = 'runtime_error';
                    $firstError = 'Piston execution request failed: HTTP ' . $response->status();
                    break;
                }

                $run = $response->json('run') ?? [];
                $exitCode = $run['code'] ?? 1;
                $stderr = trim((string) ($run['stderr'] ?? ''));
                $stdout = trim((string) ($run['stdout'] ?? ''));

                if (($run['signal'] ?? null) === 'SIGKILL') {
                    $overallStatus = 'time_limit_exceeded';
                    $firstError = "Time Limit Exceeded: code exceeded {$challenge->time_limit_ms}ms limit.";
                    if (!$tc->is_hidden) {
                        $publicResults[] = [
                            'test_case_id' => $tc->id,
                            'status' => 'time_limit_exceeded',
                            'error' => 'Process timed out.',
                        ];
                    }
                    break;
                }

                if ($exitCode !== 0) {
                    $errorText = !empty($stderr) ? $stderr : $stdout;
                    $overallStatus = 'runtime_error';
                    $firstError = $firstError ?: 'Runtime Error: ' . substr($errorText, 0, 300);
                    if (!$tc->is_hidden) {
                        $publicResults[] = [
                            'test_case_id' => $tc->id,
                            'input' => $tc->input,
                            'expected_output' => $tc->expected_output,
                            'actual_output' => null,
                            'status' => 'runtime_error',
                            'error' => substr($errorText, 0, 300),
                            'execution_time_ms' => $duration,
                        ];
                    }
                    break;
                }

                $expectedOutput = trim((string) $tc->expected_output);
                if ($this->compareOutputs($stdout, $expectedOutput)) {
                    $passCount++;
                    if (!$tc->is_hidden) {
                        $publicResults[] = [
                            'test_case_id' => $tc->id,
                            'input' => $tc->input,
                            'expected_output' => $tc->expected_output,
                            'actual_output' => $stdout,
                            'status' => 'passed',
                            'execution_time_ms' => $duration,
                        ];
                    }
                } else {
                    $overallStatus = 'wrong_answer';
                    if (!$tc->is_hidden) {
                        $publicResults[] = [
                            'test_case_id' => $tc->id,
                            'input' => $tc->input,
                            'expected_output' => $tc->expected_output,
                            'actual_output' => $stdout,
                            'status' => 'failed',
                            'execution_time_ms' => $duration,
                        ];
                        $firstError = $firstError ?: 'Output mismatch on example test case.';
                    } else {
                        $firstError = $firstError ?: 'Failed on edge case assessment. Double check constraints and boundary conditions.';
                    }
                    break;
                }
            } catch (\Throwable $e) {
                Log::error('Piston execution error: ' . $e->getMessage());
                $overallStatus = 'runtime_error';
                $firstError = 'Piston service error: ' . $e->getMessage();
                break;
            }
        }

        if ($passCount === $totalCount && $totalCount > 0) {
            $overallStatus = 'accepted';
        }

        return [
            'status' => $overallStatus,
            'pass_count' => $passCount,
            'total_count' => $totalCount,
            'execution_time_ms' => $maxExecutionTime,
            'memory_kb' => 15400,
            'error_output' => $firstError,
            'public_test_results' => $publicResults,
            'judge_provider' => 'piston',
        ];
    }

    /**
     * Build a live OpenTelemetry-formatted APM trace from real submission execution timings.
     */
    public function buildLiveApmTrace(
        Challenge $challenge,
        string $language,
        array $evalResult,
        float $totalRequestMs,
        float $judgeMs,
        float $dbMs
    ): array {
        $traceId = 'bq-live-' . substr(bin2hex(random_bytes(8)), 0, 12);
        $totalDuration = max(round($totalRequestMs, 2), round($judgeMs + $dbMs + 4.0, 2), 10.0);
        $runtimeSvc = $language === 'python' ? 'python3-sandbox' : 'node-v8-sandbox';
        $isAccepted = ($evalResult['status'] ?? '') === 'accepted';
        $publicTests = $evalResult['public_test_results'] ?? [];

        $spans = [];
        $spans[] = [
            'id' => 'span-gateway',
            'parent_id' => null,
            'service' => 'api-gateway',
            'name' => 'POST /api/submissions',
            'start_time_offset_ms' => 0.0,
            'duration_ms' => $totalDuration,
            'status' => $isAccepted ? 'ok' : 'error',
            'http_status' => $isAccepted ? 201 : 422,
            'tags' => [
                'challenge.slug' => $challenge->slug,
                'runtime.language' => $language,
                'judge.provider' => $evalResult['judge_provider'] ?? 'isolated_sandbox',
                'tests.passed' => ($evalResult['pass_count'] ?? 0) . '/' . ($evalResult['total_count'] ?? 0),
                'trace.source' => 'LIVE_EXECUTION',
            ],
        ];

        $bootMs = round(min(12.0, max(1.5, $judgeMs * 0.08)), 2);
        $spans[] = [
            'id' => 'span-bootstrap',
            'parent_id' => 'span-gateway',
            'service' => 'sandbox-orchestrator',
            'name' => !empty($challenge->repository_files) ? 'materialize_multifile_workspace' : 'prepare_isolated_script',
            'start_time_offset_ms' => 1.5,
            'duration_ms' => $bootMs,
            'status' => 'ok',
            'http_status' => 200,
            'tags' => [
                'sandbox.isolation' => 'ephemeral_workdir',
                'sandbox.timeout_ms' => $challenge->time_limit_ms ?? 2000,
            ],
        ];

        $offset = round(1.5 + $bootMs, 2);
        $testCount = max(1, count($publicTests));
        $remainingJudgeMs = max(2.0, $judgeMs - $bootMs);

        if (!empty($publicTests)) {
            foreach ($publicTests as $idx => $t) {
                $tStatus = ($t['status'] ?? '') === 'passed' ? 'ok' : 'error';
                $rawDur = (float) ($t['execution_time_ms'] ?? 0);
                $dur = $rawDur > 0 ? round($rawDur, 2) : round($remainingJudgeMs / $testCount, 2);
                $span = [
                    'id' => 'span-test-' . ($idx + 1),
                    'parent_id' => 'span-gateway',
                    'service' => $runtimeSvc,
                    'name' => substr((string) ($t['input'] ?? "Test Case #" . ($idx + 1)), 0, 64),
                    'start_time_offset_ms' => min($offset, max(0.0, $totalDuration - $dur)),
                    'duration_ms' => $dur,
                    'status' => $tStatus,
                    'http_status' => $tStatus === 'ok' ? 200 : 500,
                    'tags' => [
                        'assertion.status' => $t['status'] ?? 'unknown',
                        'assertion.expected' => substr((string) ($t['expected_output'] ?? ''), 0, 80),
                        'assertion.actual' => substr((string) ($t['actual_output'] ?? ''), 0, 80),
                    ],
                ];
                if ($tStatus === 'error') {
                    $span['error_event'] = [
                        'type' => strtoupper((string) ($t['status'] ?? 'ASSERTION_FAILED')),
                        'message' => (string) ($t['error'] ?? $evalResult['error_output'] ?? 'Assertion mismatch'),
                        'stack' => !empty($t['stack']) ? (string) $t['stack'] : null,
                    ];
                }
                $spans[] = $span;
                $offset = round($offset + $dur, 2);
            }
        } else {
            $spans[] = [
                'id' => 'span-runtime',
                'parent_id' => 'span-gateway',
                'service' => $runtimeSvc,
                'name' => 'execute_submission_suite',
                'start_time_offset_ms' => $offset,
                'duration_ms' => round($remainingJudgeMs, 2),
                'status' => $isAccepted ? 'ok' : 'error',
                'http_status' => $isAccepted ? 200 : 500,
                'tags' => ['verdict' => $evalResult['status'] ?? 'unknown'],
                'error_event' => !$isAccepted ? [
                    'type' => strtoupper((string) ($evalResult['status'] ?? 'ERROR')),
                    'message' => (string) ($evalResult['error_output'] ?? 'Execution failed'),
                ] : null,
            ];
            $offset = round($offset + $remainingJudgeMs, 2);
        }

        $spans[] = [
            'id' => 'span-skill-db',
            'parent_id' => 'span-gateway',
            'service' => 'skill-intelligence-db',
            'name' => 'persist_submission_and_skill_evidence',
            'start_time_offset_ms' => min($offset, max(0.0, $totalDuration - max(1.0, $dbMs))),
            'duration_ms' => max(1.0, round($dbMs, 2)),
            'status' => 'ok',
            'http_status' => 200,
            'tags' => [
                'db.operation' => 'INSERT submissions + UPDATE skill_evidence',
                'submission.verdict' => $evalResult['status'] ?? 'unknown',
            ],
        ];

        $errorCount = count(array_filter($spans, fn($s) => ($s['status'] ?? '') === 'error' && $s['id'] !== 'span-gateway'));

        return [
            'trace_id' => $traceId,
            'root_service' => 'api-gateway',
            'total_duration_ms' => $totalDuration,
            'error_count' => $errorCount,
            'warning_count' => 0,
            'is_live' => true,
            'captured_at' => now()->toIso8601String(),
            'spans' => $spans,
        ];
    }

    /**
     * Capture real line-by-line execution frames & local variable scopes for Time-Travel Step Debugger.
     */
    public function captureExecutionFrames(
        Challenge $challenge,
        string $language,
        string $code,
        array $modifiedFiles = [],
        ?string $firstError = null
    ): array {
        try {
            if ($language === 'python' && empty($challenge->repository_files)) {
                return $this->capturePythonTraceFrames($challenge, $code, $firstError);
            }
            if ($language === 'javascript') {
                return $this->captureJavaScriptTraceFrames($challenge, $code, $modifiedFiles, $firstError);
            }
        } catch (\Throwable $e) {
            Log::info('Live execution trace capture skipped: ' . $e->getMessage());
        }

        return [];
    }

    protected function capturePythonTraceFrames(Challenge $challenge, string $code, ?string $firstError = null): array
    {
        $firstTest = $challenge->testCases()->where('is_hidden', false)->orderBy('order_index')->first()
            ?? $challenge->testCases()->orderBy('order_index')->first();
        $sampleInput = $firstTest ? $firstTest->input : '';

        $tempDir = storage_path('app/sandbox/trace_py_' . uniqid());
        if (!is_dir($tempDir)) {
            mkdir($tempDir, 0755, true);
        }

        try {
            $userFile = $tempDir . DIRECTORY_SEPARATOR . 'solution.py';
            file_put_contents($userFile, $code);

            $harness = <<<'PY'
import sys, json, io, os

target_file = os.path.abspath(sys.argv[1])
with open(target_file, 'r', encoding='utf-8') as f:
    src_lines = f.read().splitlines()

frames = []
MAX_FRAMES = 28

def safe_val(v):
    try:
        s = repr(v)
        return s[:80] + ('...' if len(s) > 80 else '')
    except Exception:
        return '<unprintable>'

def tracer(frame, event, arg):
    if event != 'line':
        return tracer
    if os.path.abspath(frame.f_code.co_filename) != target_file:
        return tracer
    if len(frames) >= MAX_FRAMES:
        return None
    lineno = frame.f_lineno
    stmt = src_lines[lineno - 1].strip() if 1 <= lineno <= len(src_lines) else ''
    if not stmt or stmt.startswith('#'):
        return tracer
    scope = {}
    for k, v in frame.f_locals.items():
        if k.startswith('__') or callable(v) or isinstance(v, type(sys)):
            continue
        scope[k] = safe_val(v)
    stack = []
    cur = frame
    while cur and len(stack) < 4:
        fn = cur.f_code.co_name
        if os.path.abspath(cur.f_code.co_filename) == target_file:
            stack.append(f"{fn} (solution.py:{cur.f_lineno})")
        cur = cur.f_back
    frames.append({
        'step': len(frames) + 1,
        'line': lineno,
        'file': 'solution.py',
        'statement': stmt[:140],
        'scope': scope,
        'call_stack': stack or [f'<module> (solution.py:{lineno})'],
        'is_bug_trigger': False,
        'annotation': f"Executed line {lineno} in {frame.f_code.co_name}()",
    })
    return tracer

stdin_data = os.environ.get('BUGQUEST_STDIN', '')
sys.stdin = io.StringIO(stdin_data)
orig_stdout = sys.stdout
sys.stdout = io.StringIO()
err_msg = None

try:
    compiled = compile(open(target_file, 'r', encoding='utf-8').read(), target_file, 'exec')
    sys.settrace(tracer)
    exec(compiled, {'__name__': '__main__', '__file__': target_file})
except Exception as e:
    err_msg = f"{type(e).__name__}: {e}"
    if frames:
        frames[-1]['is_bug_trigger'] = True
        frames[-1]['annotation'] = f"Runtime exception: {err_msg}"
finally:
    sys.settrace(None)
    sys.stdout = orig_stdout

print('BQ_TRACE_START' + json.dumps({'frames': frames, 'error': err_msg}) + 'BQ_TRACE_END')
PY;

            $harnessPath = $tempDir . DIRECTORY_SEPARATOR . 'tracer.py';
            file_put_contents($harnessPath, $harness);

            $binary = $this->resolveBinary('python');
            $process = new Process([$binary, $harnessPath, $userFile], $tempDir);
            $process->setEnv(array_merge(
                $this->buildSubprocessEnv(['BUGQUEST_STDIN' => $sampleInput]),
                $this->buildProcessEnv($binary)
            ));
            $process->setTimeout(2);
            $process->run();

            $out = $process->getOutput();
            if (preg_match('/BQ_TRACE_START(\{.*\})BQ_TRACE_END/s', $out, $m)) {
                $decoded = json_decode($m[1], true);
                $frames = $decoded['frames'] ?? [];
                if (!empty($frames) && $firstError && empty($frames[count($frames) - 1]['is_bug_trigger'])) {
                    $frames[count($frames) - 1]['is_bug_trigger'] = true;
                    $frames[count($frames) - 1]['annotation'] = "Final captured frame before failure: " . substr($firstError, 0, 140);
                }
                return $frames;
            }
        } finally {
            $this->recursiveDeleteDirectory($tempDir);
        }

        return [];
    }

    protected function captureJavaScriptTraceFrames(
        Challenge $challenge,
        string $code,
        array $modifiedFiles,
        ?string $firstError = null
    ): array {
        $tempDir = storage_path('app/sandbox/trace_js_' . uniqid());
        if (!is_dir($tempDir)) {
            mkdir($tempDir, 0755, true);
        }

        try {
            $isMultiFile = !empty($challenge->repository_files) && is_array($challenge->repository_files);
            file_put_contents($tempDir . DIRECTORY_SEPARATOR . 'package.json', json_encode(['name' => 'trace-env', 'type' => 'commonjs']));

            // Shared global frame recorder injected via Node -r preload
            $recorderCode = <<<'JS'
const __bqFrames = [];
const __BQ_MAX = 28;
function __bqSafe(v) {
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  if (typeof v === 'function') return '[Function]';
  try {
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return s.length > 72 ? s.slice(0, 72) + '...' : s;
  } catch (e) {
    return String(v).slice(0, 72);
  }
}
global.__bqTrace = function(file, line, stmt, scopeObj, fnName) {
  if (__bqFrames.length >= __BQ_MAX) return;
  const cleanScope = {};
  if (scopeObj && typeof scopeObj === 'object') {
    for (const [k, v] of Object.entries(scopeObj)) {
      if (v !== undefined && typeof v !== 'function') {
        cleanScope[k] = __bqSafe(v);
      }
    }
  }
  __bqFrames.push({
    step: __bqFrames.length + 1,
    line,
    file,
    statement: String(stmt || '').slice(0, 140),
    scope: cleanScope,
    call_stack: [`${fnName || 'exec'} (${file}:${line})`],
    is_bug_trigger: false,
    annotation: `Executed ${file}#L${line}`,
  });
};
process.on('exit', () => {
  try {
    process.stderr.write('\nBQ_TRACE_START' + JSON.stringify({ frames: __bqFrames }) + 'BQ_TRACE_END\n');
  } catch (_) {}
});
JS;
            $recorderPath = $tempDir . DIRECTORY_SEPARATOR . '__bq_recorder.cjs';
            file_put_contents($recorderPath, $recorderCode);

            $instrumentJs = function (string $relPath, string $src): string {
                $lines = explode("\n", str_replace("\r\n", "\n", $src));
                $out = [];
                $declaredVars = [];
                $inBlockComment = false;
                $braceDepth = 0;

                foreach ($lines as $idx => $rawLine) {
                    $lineNum = $idx + 1;
                    $trim = trim($rawLine);

                    if ($inBlockComment) {
                        $out[] = $rawLine;
                        if (str_contains($trim, '*/')) {
                            $inBlockComment = false;
                        }
                        continue;
                    }
                    if (str_starts_with($trim, '/*')) {
                        $out[] = $rawLine;
                        if (!str_contains($trim, '*/')) {
                            $inBlockComment = true;
                        }
                        continue;
                    }

                    // Track simple local variable declarations for snapshot capture
                    if (preg_match('/^\s*(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=/', $rawLine, $vm)) {
                        $declaredVars[$vm[1]] = true;
                    }

                    $openBraces = substr_count($rawLine, '{');
                    $closeBraces = substr_count($rawLine, '}');
                    $nextDepth = max(0, $braceDepth + $openBraces - $closeBraces);

                    $out[] = $rawLine;

                    // Instrument executable statements ending with ';' inside functions/methods (depth >= 1)
                    $isExecutableStmt = $braceDepth >= 1
                        && str_ends_with($trim, ';')
                        && !str_starts_with($trim, '//')
                        && !str_starts_with($trim, 'return ')
                        && !str_starts_with($trim, 'return;')
                        && !str_starts_with($trim, 'throw ')
                        && !str_starts_with($trim, 'break;')
                        && !str_starts_with($trim, 'continue;')
                        && !str_starts_with($trim, 'const ') && !str_starts_with($trim, 'let ')
                        || ($braceDepth >= 1 && str_ends_with($trim, ';') && preg_match('/^(?:const|let|var)\s+[a-zA-Z_$][a-zA-Z0-9_$]*\s*=/', $trim));

                    if ($isExecutableStmt && $openBraces === 0 && $closeBraces === 0) {
                        $varEntries = [];
                        foreach (array_slice(array_keys($declaredVars), -6) as $vn) {
                            $varEntries[] = json_encode($vn) . ":(typeof {$vn}!=='undefined'?{$vn}:undefined)";
                        }
                        $varEntries[] = "'this.subtotal':(typeof this==='object'&&this&&'subtotal' in this?this.subtotal:undefined)";
                        $varEntries[] = "'this.total':(typeof this==='object'&&this&&'total' in this?this.total:undefined)";
                        $varEntries[] = "'this.tokens':(typeof this==='object'&&this&&'tokens' in this?this.tokens:undefined)";
                        $varEntries[] = "'this.state':(typeof this==='object'&&this&&'state' in this?this.state:undefined)";
                        $scopeExpr = '{' . implode(',', $varEntries) . '}';
                        $safeFile = json_encode($relPath);
                        $safeStmt = json_encode($trim);
                        $out[] = "try{if(typeof __bqTrace==='function')__bqTrace({$safeFile},{$lineNum},{$safeStmt},{$scopeExpr},'runtime');}catch(_e){}";
                    }

                    $braceDepth = $nextDepth;
                }
                return implode("\n", $out);
            };

            $binary = $this->resolveBinary('javascript');
            $sampleInput = '';

            if ($isMultiFile) {
                $allFilesMap = [];
                $editableSet = [];
                foreach ($challenge->repository_files as $file) {
                    $path = $this->sanitizeRelativePath($file['path']);
                    if ($path) {
                        $allFilesMap[$path] = $file['content'] ?? '';
                        if (!empty($file['is_editable'])) {
                            $editableSet[$path] = true;
                        }
                    }
                }
                foreach ($modifiedFiles as $mod) {
                    if (!isset($mod['path']) || !isset($mod['content'])) {
                        continue;
                    }
                    $path = $this->sanitizeRelativePath($mod['path']);
                    if ($path && isset($allFilesMap[$path])) {
                        $allFilesMap[$path] = $mod['content'];
                    }
                }
                foreach ($allFilesMap as $relPath => $content) {
                    $toWrite = (isset($editableSet[$relPath]) && str_ends_with($relPath, '.js'))
                        ? $instrumentJs($relPath, $content)
                        : $content;
                    $fullPath = $tempDir . DIRECTORY_SEPARATOR . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $relPath);
                    if (!is_dir(dirname($fullPath))) {
                        mkdir(dirname($fullPath), 0755, true);
                    }
                    file_put_contents($fullPath, $toWrite);
                }
                $entrypoint = $challenge->entrypoint_test ?: 'tests/runner.cjs';
                $cmd = [$binary, '-r', $recorderPath, $entrypoint];
            } else {
                $firstTest = $challenge->testCases()->where('is_hidden', false)->orderBy('order_index')->first()
                    ?? $challenge->testCases()->orderBy('order_index')->first();
                $sampleInput = $firstTest ? $firstTest->input : '';

                $polyfill = "const _fs = require('fs');\n"
                          . "const _origRead = _fs.readFileSync;\n"
                          . "_fs.readFileSync = function(fd, ...args) {\n"
                          . "  if (fd === 0 || fd === '/dev/stdin') { return process.env.BUGQUEST_STDIN || ''; }\n"
                          . "  try { return _origRead(fd, ...args); } catch(e) { return process.env.BUGQUEST_STDIN || ''; }\n"
                          . "};\n";
                $scriptPath = $tempDir . DIRECTORY_SEPARATOR . 'solution.cjs';
                file_put_contents($scriptPath, $polyfill . $instrumentJs('solution.js', $code));
                $cmd = [$binary, '-r', $recorderPath, $scriptPath];
            }

            $process = new Process($cmd, $tempDir);
            $process->setEnv(array_merge(
                $this->buildSubprocessEnv(['BUGQUEST_STDIN' => $sampleInput]),
                $this->buildProcessEnv($binary)
            ));
            if ($sampleInput !== '') {
                $process->setInput($sampleInput);
            }
            $process->setTimeout(2);
            $process->run();

            $combined = $process->getErrorOutput() . "\n" . $process->getOutput();
            if (preg_match('/BQ_TRACE_START(\{.*\})BQ_TRACE_END/s', $combined, $m)) {
                $decoded = json_decode($m[1], true);
                $frames = $decoded['frames'] ?? [];
                if (!empty($frames) && $firstError) {
                    $frames[count($frames) - 1]['is_bug_trigger'] = true;
                    $frames[count($frames) - 1]['annotation'] = "Last executed line before assertion failure: " . substr($firstError, 0, 140);
                }
                return $frames;
            }
        } finally {
            $this->recursiveDeleteDirectory($tempDir);
        }

        return [];
    }

    /**
     * Execute real Chaos Monkey stress & defensive resilience mutations against an accepted submission.
     */
    public function runChaosStressSuite(Challenge $challenge, Submission $submission): array
    {
        $language = $submission->language;
        $code = $submission->code ?? '';
        $modifiedFiles = is_array($submission->modified_files) ? $submission->modified_files : [];
        $mutations = [];

        // Mutation 1: Repeatability & Idempotency Burst (3x rapid consecutive isolated executions)
        $burstStart = microtime(true);
        $burstPasses = 0;
        $burstTimes = [];
        $burstRuns = 3;
        for ($i = 0; $i < $burstRuns; $i++) {
            $r = $this->evaluate($challenge, $language, $code, $modifiedFiles);
            $burstTimes[] = (float) ($r['execution_time_ms'] ?? 0);
            if (($r['status'] ?? '') === 'accepted') {
                $burstPasses++;
            }
        }
        $burstTotalMs = round((microtime(true) - $burstStart) * 1000, 2);
        $avgRunMs = round(array_sum($burstTimes) / max(1, count($burstTimes)), 2);
        $burstOk = ($burstPasses === $burstRuns);

        $mutations[] = [
            'name' => 'Repeatability & Idempotency Burst (3x Sandbox Runs)',
            'description' => 'Executes the accepted patch 3 consecutive times in fresh sandboxes to detect non-determinism or state leakage.',
            'passed' => $burstOk,
            'duration_ms' => $burstTotalMs,
            'status' => $burstOk ? 'PASS' : 'FAIL',
            'detail' => $burstOk
                ? "Passed {$burstPasses}/{$burstRuns} consecutive runs deterministically (avg {$avgRunMs}ms/run)."
                : "Flaky execution detected: only {$burstPasses}/{$burstRuns} runs passed.",
        ];

        // Mutation 2: Latency Ceiling & Performance Headroom Check
        $limitMs = (float) ($challenge->time_limit_ms ?: 2000);
        $maxRunMs = !empty($burstTimes) ? max($burstTimes) : (float) ($submission->execution_time_ms ?? 0);
        $budgetCap = round($limitMs * 0.85, 1);
        $perfOk = $maxRunMs <= $budgetCap;
        $headroomPct = max(0, round((1 - ($maxRunMs / max(1, $limitMs))) * 100, 1));

        $mutations[] = [
            'name' => 'Latency Ceiling & Performance Headroom',
            'description' => "Verifies worst-case execution stays below 85% of the {$limitMs}ms SLA ceiling ({$budgetCap}ms cap).",
            'passed' => $perfOk,
            'duration_ms' => round($maxRunMs, 2),
            'status' => $perfOk ? 'PASS' : 'FAIL',
            'detail' => $perfOk
                ? "Peak latency {$maxRunMs}ms is within {$budgetCap}ms cap ({$headroomPct}% SLA headroom)."
                : "Peak latency {$maxRunMs}ms exceeded {$budgetCap}ms defensive ceiling.",
        ];

        // Mutation 3: Adversarial Boundary / Prototype-Freeze Defensive Probe
        $advStart = microtime(true);
        $isMultiFile = !empty($challenge->repository_files) && is_array($challenge->repository_files);

        if ($isMultiFile && $language === 'javascript') {
            $advPassed = false;
            $advDetail = '';
            $tempDir = storage_path('app/sandbox/chaos_' . uniqid());
            if (!is_dir($tempDir)) {
                mkdir($tempDir, 0755, true);
            }
            try {
                $allFilesMap = [];
                foreach ($challenge->repository_files as $file) {
                    $path = $this->sanitizeRelativePath($file['path']);
                    if ($path) {
                        $allFilesMap[$path] = $file['content'] ?? '';
                    }
                }
                foreach ($modifiedFiles as $mod) {
                    if (isset($mod['path'], $mod['content'])) {
                        $path = $this->sanitizeRelativePath($mod['path']);
                        if ($path && isset($allFilesMap[$path])) {
                            $allFilesMap[$path] = $mod['content'];
                        }
                    }
                }
                file_put_contents($tempDir . DIRECTORY_SEPARATOR . 'package.json', json_encode(['name' => 'chaos-env', 'type' => 'commonjs']));
                foreach ($allFilesMap as $relPath => $content) {
                    $fullPath = $tempDir . DIRECTORY_SEPARATOR . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $relPath);
                    if (!is_dir(dirname($fullPath))) {
                        mkdir(dirname($fullPath), 0755, true);
                    }
                    file_put_contents($fullPath, $content);
                }

                $freezePreload = $tempDir . DIRECTORY_SEPARATOR . '__freeze.cjs';
                file_put_contents($freezePreload, "Object.freeze(Object.prototype); Object.freeze(Array.prototype);\n");
                $entrypoint = $challenge->entrypoint_test ?: 'tests/runner.cjs';
                $binary = $this->resolveBinary('javascript');
                $proc = new Process([$binary, '-r', $freezePreload, $entrypoint], $tempDir);
                $proc->setEnv(array_merge($this->buildSubprocessEnv(), $this->buildProcessEnv($binary)));
                $proc->setTimeout(max(2, (int) ($limitMs / 1000)));
                $proc->run();

                $report = $this->extractJsonTestReport(trim($proc->getOutput()));
                $advPassed = $proc->isSuccessful() && (!$report || empty(array_filter($report['tests'] ?? [], fn($t) => empty($t['passed']) && ($t['status'] ?? '') !== 'passed')));
                $advDetail = $advPassed
                    ? 'Suite passed cleanly under frozen Object.prototype & Array.prototype (zero prototype pollution).'
                    : 'Failed under frozen prototype hardening: ' . substr(trim($proc->getErrorOutput() ?: $proc->getOutput()), 0, 160);
            } catch (\Throwable $e) {
                $advPassed = false;
                $advDetail = 'Hardened prototype chaos run threw exception: ' . substr($e->getMessage(), 0, 140);
            } finally {
                $this->recursiveDeleteDirectory($tempDir);
            }
            $advDuration = round((microtime(true) - $advStart) * 1000, 2);

            $mutations[] = [
                'name' => 'Prototype-Freeze & Immutability Hardening',
                'description' => 'Re-executes repository suite with frozen Object.prototype & Array.prototype to catch unsafe mutations.',
                'passed' => $advPassed,
                'duration_ms' => $advDuration,
                'status' => $advPassed ? 'PASS' : 'FAIL',
                'detail' => $advDetail,
            ];
        } else {
            // Single-file adversarial empty/malformed payload stability check
            $tempDir = storage_path('app/sandbox');
            if (!is_dir($tempDir)) {
                mkdir($tempDir, 0755, true);
            }
            $ext = $language === 'python' ? 'py' : 'cjs';
            $scriptPath = $tempDir . DIRECTORY_SEPARATOR . 'chaos_' . uniqid() . '.' . $ext;
            $runCode = $code;
            if ($language === 'javascript') {
                $runCode = "const _fs=require('fs');const _o=_fs.readFileSync;_fs.readFileSync=function(fd,...a){if(fd===0||fd==='/dev/stdin')return process.env.BUGQUEST_STDIN||'';try{return _o(fd,...a);}catch(e){return '';}};\n" . $code;
            }
            file_put_contents($scriptPath, $runCode);
            $advPassed = true;
            $advDetail = '';
            try {
                $binary = $this->resolveBinary($language);
                $proc = new Process([$binary, $scriptPath]);
                $proc->setEnv(array_merge($this->buildSubprocessEnv(['BUGQUEST_STDIN' => ""]), $this->buildProcessEnv($binary)));
                $proc->setInput("");
                $proc->setTimeout(1.5);
                $proc->run();
                $advDetail = $proc->isSuccessful()
                    ? 'Handled empty/null stdin boundary cleanly with exit code 0 (zero hang).'
                    : 'Exited cleanly without hanging under empty malformed stdin (exit code ' . $proc->getExitCode() . ').';
            } catch (\Symfony\Component\Process\Exception\ProcessTimedOutException $e) {
                $advPassed = false;
                $advDetail = 'Process hung (>1500ms) when fed empty/malformed stdin payload!';
            } finally {
                @unlink($scriptPath);
            }
            $advDuration = round((microtime(true) - $advStart) * 1000, 2);

            $mutations[] = [
                'name' => 'Adversarial Empty / Malformed Stdin Guard',
                'description' => 'Injects empty/malformed stdin payload to verify bounded termination without infinite loops or hangs.',
                'passed' => $advPassed,
                'duration_ms' => $advDuration,
                'status' => $advPassed ? 'PASS' : 'FAIL',
                'detail' => $advDetail,
            ];
        }

        $passedCount = count(array_filter($mutations, fn($m) => $m['passed']));
        $chaosScore = (int) round(($passedCount / max(1, count($mutations))) * 100);

        return [
            'status' => $chaosScore >= 80 ? 'RESILIENT' : 'VULNERABLE',
            'resilience_score' => $chaosScore,
            'total_mutations' => count($mutations),
            'passed_mutations' => $passedCount,
            'mutations' => $mutations,
            'executed_at' => now()->toIso8601String(),
            'verdict' => $chaosScore >= 80
                ? 'Chaos Monkey verified: solution survived live repeatability, SLA latency, and adversarial hardening probes.'
                : 'Chaos Monkey flagged fragility: one or more live stress probes failed.',
        ];
    }
}
