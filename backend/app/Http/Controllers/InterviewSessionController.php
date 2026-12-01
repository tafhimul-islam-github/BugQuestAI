<?php

namespace App\Http\Controllers;

use App\Models\Challenge;
use App\Models\InterviewSession;
use App\Services\CodeJudgeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class InterviewSessionController extends Controller
{
    public function __construct(protected CodeJudgeService $codeJudge)
    {
    }
    public function store(Request $request): JsonResponse
    {
        $user = $request->user('sanctum') ?? $request->user();

        if (!$user || !in_array($user->role, ['educator', 'admin'], true)) {
            return response()->json([
                'message' => 'Forbidden. Only educators and administrators can create or open pair interview sessions.',
            ], 403);
        }

        $validated = $request->validate([
            'challenge_id' => 'required|exists:challenges,id',
            'candidate_name' => 'nullable|string|max:100',
            'candidate_email' => 'nullable|email|max:150',
        ]);

        $sessionCode = 'BQ-INT-' . strtoupper(Str::random(6));

        $session = InterviewSession::create([
            'session_code' => $sessionCode,
            'challenge_id' => $validated['challenge_id'],
            'interviewer_id' => $user->id,
            'candidate_name' => $validated['candidate_name'] ?? 'Candidate',
            'candidate_email' => $validated['candidate_email'] ?? null,
            'status' => 'active',
            'evaluation_rubric' => [
                'problem_solving_score' => 85,
                'code_quality_score' => 80,
                'communication_score' => 90,
                'overall_verdict' => 'HIRE_RECOMMENDED',
            ],
        ]);

        return response()->json([
            'message' => 'Live collaborative interview room created',
            'session' => $session->load('challenge'),
        ], 201);
    }

    public function show(Request $request, string $sessionCode): JsonResponse
    {
        $user = $request->user('sanctum') ?? $request->user();

        $session = InterviewSession::with(['challenge', 'interviewer:id,name,role'])
            ->where('session_code', $sessionCode)
            ->firstOrFail();

        $isInterviewer = $user !== null && (
            $user->id === $session->interviewer_id ||
            in_array($user->role, ['educator', 'admin'], true)
        );

        $rubric = is_array($session->evaluation_rubric) ? $session->evaluation_rubric : [];
        $liveSync = $rubric['_live_sync'] ?? [
            'sync_seq' => 0,
            'active_file' => null,
            'files_map' => null,
            'latest_code_preview' => null,
            'code_edit_count' => 0,
            'test_run_count' => 0,
            'candidate_focus_state' => 'focused',
            'last_run_result' => null,
            'tab_switch_count' => 0,
            'clipboard_attempt_count' => 0,
            'proctoring_events' => [],
            'updated_at' => null,
        ];

        $sessionData = $session->toArray();
        if (!$isInterviewer) {
            unset($sessionData['interviewer_notes'], $sessionData['evaluation_rubric']);
        }

        return response()->json([
            'session' => $sessionData,
            'is_interviewer' => $isInterviewer,
            'live_sync' => $liveSync,
        ])->withHeaders([
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma' => 'no-cache',
        ]);
    }

    public function syncState(Request $request, string $sessionCode): JsonResponse
    {
        $session = InterviewSession::where('session_code', $sessionCode)->firstOrFail();

        $validated = $request->validate([
            'active_file' => 'nullable|string|max:255',
            'files_map' => 'nullable|array',
            'latest_code_preview' => 'nullable|string|max:65536',
            'code_edit_count' => 'nullable|integer|min:0',
            'test_run_count' => 'nullable|integer|min:0',
            'candidate_focus_state' => 'nullable|string|max:64',
            'last_run_result' => 'nullable|array',
            'tab_switch_count' => 'nullable|integer|min:0',
            'clipboard_attempt_count' => 'nullable|integer|min:0',
            'proctoring_event' => 'nullable|array',
            'proctoring_event.id' => 'required_with:proctoring_event|string|max:100',
            'proctoring_event.type' => 'required_with:proctoring_event|string|max:64',
            'proctoring_event.message' => 'required_with:proctoring_event|string|max:1000',
            'proctoring_event.detail' => 'nullable|string|max:4000',
            'proctoring_event.file' => 'nullable|string|max:255',
            'proctoring_event.timestamp' => 'required_with:proctoring_event|string|max:64',
        ]);

        $rubric = is_array($session->evaluation_rubric) ? $session->evaluation_rubric : [];
        $currentSync = $rubric['_live_sync'] ?? [
            'sync_seq' => 0,
            'active_file' => null,
            'files_map' => null,
            'latest_code_preview' => null,
            'code_edit_count' => 0,
            'test_run_count' => 0,
            'candidate_focus_state' => 'focused',
            'last_run_result' => null,
            'tab_switch_count' => 0,
            'clipboard_attempt_count' => 0,
            'proctoring_events' => [],
            'updated_at' => null,
        ];

        if (array_key_exists('active_file', $validated) && $validated['active_file'] !== null) {
            $currentSync['active_file'] = $validated['active_file'];
        }
        if (array_key_exists('files_map', $validated) && $validated['files_map'] !== null) {
            $currentSync['files_map'] = $validated['files_map'];
            $activePath = $currentSync['active_file'] ?? array_key_first($validated['files_map']);
            if ($activePath && isset($validated['files_map'][$activePath])) {
                $currentSync['latest_code_preview'] = $validated['files_map'][$activePath];
            }
        }
        if (array_key_exists('latest_code_preview', $validated) && $validated['latest_code_preview'] !== null) {
            $currentSync['latest_code_preview'] = $validated['latest_code_preview'];
        }
        if (array_key_exists('code_edit_count', $validated) && $validated['code_edit_count'] !== null) {
            $currentSync['code_edit_count'] = max((int) ($currentSync['code_edit_count'] ?? 0), (int) $validated['code_edit_count']);
        }
        if (array_key_exists('test_run_count', $validated) && $validated['test_run_count'] !== null) {
            $currentSync['test_run_count'] = max((int) ($currentSync['test_run_count'] ?? 0), (int) $validated['test_run_count']);
        }
        if (array_key_exists('candidate_focus_state', $validated) && $validated['candidate_focus_state'] !== null) {
            $currentSync['candidate_focus_state'] = $validated['candidate_focus_state'];
        }
        if (array_key_exists('last_run_result', $validated) && $validated['last_run_result'] !== null) {
            $currentSync['last_run_result'] = $validated['last_run_result'];
        }
        if (array_key_exists('tab_switch_count', $validated) && $validated['tab_switch_count'] !== null) {
            $currentSync['tab_switch_count'] = max((int) ($currentSync['tab_switch_count'] ?? 0), (int) $validated['tab_switch_count']);
        }
        if (array_key_exists('clipboard_attempt_count', $validated) && $validated['clipboard_attempt_count'] !== null) {
            $currentSync['clipboard_attempt_count'] = max((int) ($currentSync['clipboard_attempt_count'] ?? 0), (int) $validated['clipboard_attempt_count']);
        }
        if (!empty($validated['proctoring_event'])) {
            $events = is_array($currentSync['proctoring_events'] ?? null) ? $currentSync['proctoring_events'] : [];
            $eventId = $validated['proctoring_event']['id'];
            $exists = collect($events)->contains(fn ($ev) => ($ev['id'] ?? '') === $eventId);
            if (!$exists) {
                array_unshift($events, $validated['proctoring_event']);
                $currentSync['proctoring_events'] = array_slice($events, 0, 100);
            }
        }

        $currentSync['sync_seq'] = ((int) ($currentSync['sync_seq'] ?? 0)) + 1;
        $currentSync['updated_at'] = now()->format('Y-m-d\TH:i:s.uP');
        $rubric['_live_sync'] = $currentSync;

        $session->update([
            'evaluation_rubric' => $rubric,
        ]);

        return response()->json([
            'live_sync' => $currentSync,
        ])->withHeaders([
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
        ]);
    }

    public function runSandbox(Request $request, string $sessionCode): JsonResponse
    {
        $session = InterviewSession::with('challenge')
            ->where('session_code', $sessionCode)
            ->firstOrFail();

        $challenge = $session->challenge;
        if (!$challenge) {
            return response()->json(['message' => 'Challenge not found for this interview session.'], 404);
        }

        $validated = $request->validate([
            'language' => 'nullable|string|in:javascript,python',
            'code' => 'nullable|string|max:65536',
            'modified_files' => 'nullable|array',
            'modified_files.*.path' => 'required_with:modified_files|string|max:255',
            'modified_files.*.content' => 'required_with:modified_files|string|max:65536',
        ]);

        $language = $validated['language'] ?? ($challenge->supported_languages[0] ?? 'javascript');
        $result = $this->codeJudge->evaluate(
            $challenge,
            $language,
            $validated['code'] ?? '',
            $validated['modified_files'] ?? null
        );

        $runPayload = [
            'status' => $result['status'] ?? 'error',
            'pass_count' => $result['pass_count'] ?? 0,
            'total_count' => $result['total_count'] ?? 0,
            'execution_time_ms' => $result['execution_time_ms'] ?? 0,
            'memory_kb' => $result['memory_kb'] ?? 0,
            'error_output' => $result['error_output'] ?? null,
            'public_test_results' => $result['public_test_results'] ?? [],
        ];

        $rubric = is_array($session->evaluation_rubric) ? $session->evaluation_rubric : [];
        $currentSync = $rubric['_live_sync'] ?? [
            'sync_seq' => 0,
            'active_file' => null,
            'files_map' => null,
            'latest_code_preview' => null,
            'code_edit_count' => 0,
            'test_run_count' => 0,
            'candidate_focus_state' => 'focused',
            'last_run_result' => null,
            'tab_switch_count' => 0,
            'clipboard_attempt_count' => 0,
            'proctoring_events' => [],
            'updated_at' => null,
        ];
        if (!empty($validated['modified_files'])) {
            $filesMap = is_array($currentSync['files_map'] ?? null) ? $currentSync['files_map'] : [];
            foreach ($validated['modified_files'] as $mf) {
                $filesMap[$mf['path']] = $mf['content'];
            }
            $currentSync['files_map'] = $filesMap;
        }
        $currentSync['test_run_count'] = ((int) ($currentSync['test_run_count'] ?? 0)) + 1;
        $currentSync['last_run_result'] = $runPayload;
        $currentSync['sync_seq'] = ((int) ($currentSync['sync_seq'] ?? 0)) + 1;
        $currentSync['updated_at'] = now()->format('Y-m-d\TH:i:s.uP');

        $events = is_array($currentSync['proctoring_events'] ?? null) ? $currentSync['proctoring_events'] : [];
        array_unshift($events, [
            'id' => 'run-' . uniqid(),
            'type' => 'SANDBOX_EXECUTED',
            'message' => sprintf(
                'Executed sandbox test suite: %d/%d assertions passed (%dms) [%s]',
                $runPayload['pass_count'],
                $runPayload['total_count'],
                $runPayload['execution_time_ms'],
                strtoupper($runPayload['status'])
            ),
            'detail' => $runPayload['error_output'] ?: 'All public test cases executed in isolated sandbox.',
            'file' => $currentSync['active_file'] ?? null,
            'timestamp' => now()->format('h:i:s A'),
        ]);
        $currentSync['proctoring_events'] = array_slice($events, 0, 100);

        $rubric['_live_sync'] = $currentSync;
        $session->update(['evaluation_rubric' => $rubric]);

        return response()->json($runPayload);
    }

    public function evaluate(Request $request, string $sessionCode): JsonResponse
    {
        $user = $request->user();

        $session = InterviewSession::where('session_code', $sessionCode)->firstOrFail();

        if (
            !$user ||
            ($user->id !== $session->interviewer_id && !in_array($user->role, ['admin', 'educator']))
        ) {
            return response()->json([
                'message' => 'Unauthorized. Only the assigned interviewer, an educator, or an admin can seal interview evaluations.',
            ], 403);
        }

        $validated = $request->validate([
            'interviewer_notes' => 'nullable|string|max:10000',
            'evaluation_rubric' => 'required|array',
            'evaluation_rubric.problem_solving_score' => 'required|integer|min:0|max:100',
            'evaluation_rubric.code_quality_score' => 'required|integer|min:0|max:100',
            'evaluation_rubric.communication_score' => 'required|integer|min:0|max:100',
            'evaluation_rubric.overall_verdict' => 'required|string',
            'status' => 'nullable|string|in:active,completed',
        ]);

        $existingRubric = is_array($session->evaluation_rubric) ? $session->evaluation_rubric : [];
        $mergedRubric = $validated['evaluation_rubric'];
        if (isset($existingRubric['_live_sync'])) {
            $mergedRubric['_live_sync'] = $existingRubric['_live_sync'];
        }

        $session->update([
            'interviewer_notes' => $validated['interviewer_notes'] ?? $session->interviewer_notes,
            'evaluation_rubric' => $mergedRubric,
            'status' => $validated['status'] ?? 'completed',
        ]);

        return response()->json([
            'message' => 'Interview evaluation submitted and sealed',
            'session' => $session,
        ]);
    }
}
