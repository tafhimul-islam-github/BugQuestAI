<?php

namespace App\Services;

use App\Models\Challenge;
use App\Models\Submission;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class AiCoachService
{
    protected string $aiServiceUrl;

    public function __construct()
    {
        $this->aiServiceUrl = env('AI_SERVICE_URL', 'http://localhost:8001');
    }

    /**
     * Request progressive debugging hint from AI Service or pedagogical fallback.
     */
    public function generateHint(
        Challenge $challenge,
        string $language,
        string $code,
        string $hintLevel,
        ?string $errorContext = null,
        ?Submission $submission = null,
        string $responseLanguage = 'en'
    ): array {
        // Enforce progressive levels
        $validLevels = ['nudge', 'direction', 'debugging_guidance', 'detailed_explanation'];
        if (!in_array($hintLevel, $validLevels)) {
            $hintLevel = 'nudge';
        }

        // Prepare payload strictly omitting hidden test cases
        $payload = [
            'challenge_title' => $challenge->title,
            'challenge_description' => $challenge->description,
            'constraints' => $challenge->constraints ?? [],
            'public_examples' => $challenge->public_examples ?? [],
            'language' => $language,
            'code' => $code,
            'hint_level' => $hintLevel,
            'error_context' => $errorContext,
            'normalized_status' => $submission?->status ?? 'attempting',
            'topics' => $challenge->topics ?? [],
            'response_language' => in_array($responseLanguage, ['en', 'bn'], true) ? $responseLanguage : 'en',
        ];

        // 1. Attempt calling the dedicated FastAPI AI Service (handles 5-stage pipeline + OpenRouter -> Grok failover)
        try {
            $response = Http::timeout(20)->post("{$this->aiServiceUrl}/api/v1/hint", $payload);

            if ($response->successful()) {
                $data = $response->json();
                if (!empty($data['summary']) && !empty($data['explanation'])) {
                    return $data;
                }
            }
        } catch (\Exception $e) {
            Log::info("FastAPI service unreachable, checking direct provider keys: " . $e->getMessage());
        }

        // 2. Direct provider failover chain (works in Laragon even without running Python FastAPI server):
        //    OpenRouter (primary) -> Grok / Groq (automatic fallback) -> Gemini
        $openRouterKey = (string) env('OPENROUTER_API_KEY', '');
        if ($openRouterKey !== '') {
            $orHint = $this->callOpenRouterDirectly($openRouterKey, $payload);
            if ($orHint !== null) {
                return $orHint;
            }
        }

        $grokHint = $this->callGrokDirectly($payload);
        if ($grokHint !== null) {
            return $grokHint;
        }

        $geminiKey = (string) env('GEMINI_API_KEY', '');
        if ($geminiKey !== '') {
            $geminiHint = $this->callGeminiDirectly($geminiKey, $payload);
            if ($geminiHint !== null) {
                return $geminiHint;
            }
        }

        // 3. Fallback to built-in pedagogical coach adapter (matching challenge curated hints or rule-based guidance)
        return $this->getPedagogicalFallback($challenge, $hintLevel, $code, $errorContext, $submission);
    }

    /**
     * Check whether an external AI provider key is configured directly in Laravel or the FastAPI service is online.
     */
    public static function isOperational(): bool
    {
        if (
            !empty(env('OPENROUTER_API_KEY'))
            || !empty(env('GROK_API_KEY'))
            || !empty(env('XAI_API_KEY'))
            || !empty(env('GROQ_API_KEY'))
            || !empty(env('GEMINI_API_KEY'))
            || !empty(env('OPENAI_API_KEY'))
        ) {
            return true;
        }

        try {
            $res = Http::timeout(2)->get(env('AI_SERVICE_URL', 'http://127.0.0.1:8001') . '/health');
            return $res->successful();
        } catch (\Throwable $e) {
            return false;
        }
    }

    /**
     * Build Socratic system & user prompts (respecting English / Bangla response_language).
     */
    protected function buildDirectPrompts(array $payload): array
    {
        $langNote = ($payload['response_language'] ?? 'en') === 'bn'
            ? " Write all JSON string values (summary, likely_issue, explanation, next_steps) in natural, clear Bangla (Bengali script), keeping code identifiers in English."
            : "";

        $systemInstruction = "You are BugQuest AI's Socratic debugging coach. Never reveal the full solution code directly on nudge or direction tiers. "
            . "Provide progressive debugging guidance for level '{$payload['hint_level']}'.{$langNote} "
            . "Respond ONLY with valid JSON containing keys: "
            . "\"summary\" (string), \"likely_issue\" (string), \"explanation\" (string), "
            . "\"next_steps\" (array of strings), \"concept_tags\" (array of strings), \"confidence\" (number 0-1).";

        $userPrompt = "Challenge: {$payload['challenge_title']}\n"
            . "Description: {$payload['challenge_description']}\n"
            . "Language: {$payload['language']}\n"
            . "Hint Level: {$payload['hint_level']}\n"
            . "Error Context: " . ($payload['error_context'] ?? 'None') . "\n"
            . "Learner Code:\n{$payload['code']}";

        return [$systemInstruction, $userPrompt];
    }

    /**
     * Parse JSON safely even if an LLM wraps it in ```json markdown fences.
     */
    protected function parseJsonResponse(?string $rawText): ?array
    {
        if (!is_string($rawText) || trim($rawText) === '') {
            return null;
        }
        $cleaned = trim($rawText);
        if (str_starts_with($cleaned, '```')) {
            $cleaned = preg_replace('/^```(?:json)?\s*/i', '', $cleaned) ?? $cleaned;
            $cleaned = preg_replace('/\s*```$/', '', $cleaned) ?? $cleaned;
        }
        $parsed = json_decode($cleaned, true);
        if (is_array($parsed)) {
            return $parsed;
        }
        if (preg_match('/\{[\s\S]*\}/', $cleaned, $m)) {
            $parsed = json_decode($m[0], true);
            return is_array($parsed) ? $parsed : null;
        }
        return null;
    }

    /**
     * Format parsed LLM response into the standard BugQuest hint structure.
     */
    protected function formatParsedHint(array $parsed, array $payload, string $modelUsed, ?int $tokensUsed = null): ?array
    {
        if (empty($parsed['summary']) || empty($parsed['explanation'])) {
            return null;
        }
        return [
            'summary' => $parsed['summary'],
            'likely_issue' => $parsed['likely_issue'] ?? ($payload['error_context'] ?: 'Logic or boundary condition discrepancy.'),
            'hint_level' => $payload['hint_level'],
            'explanation' => $parsed['explanation'],
            'next_steps' => is_array($parsed['next_steps'] ?? null) ? $parsed['next_steps'] : ['Review the failing test case input and trace variable states.'],
            'concept_tags' => is_array($parsed['concept_tags'] ?? null) ? $parsed['concept_tags'] : ($payload['topics'] ?: ['debugging']),
            'confidence' => (float) ($parsed['confidence'] ?? 0.92),
            'model_used' => $modelUsed,
            'tokens_used' => $tokensUsed,
        ];
    }

    /**
     * Call OpenRouter Chat Completions API directly (supports openrouter/free).
     */
    protected function callOpenRouterDirectly(string $apiKey, array $payload): ?array
    {
        $model = (string) env('OPENROUTER_MODEL', 'openrouter/free');
        [$systemInstruction, $userPrompt] = $this->buildDirectPrompts($payload);

        try {
            $response = Http::timeout(18)
                ->withHeaders([
                    'Authorization' => "Bearer {$apiKey}",
                    'HTTP-Referer' => (string) env('FRONTEND_URL', 'http://localhost:5173'),
                    'X-Title' => (string) env('APP_NAME', 'BugQuest AI'),
                    'Content-Type' => 'application/json',
                ])
                ->post('https://openrouter.ai/api/v1/chat/completions', [
                    'model' => $model,
                    'messages' => [
                        ['role' => 'system', 'content' => $systemInstruction],
                        ['role' => 'user', 'content' => $userPrompt],
                    ],
                    'temperature' => 0.2,
                ]);

            if ($response->successful()) {
                $data = $response->json();
                $rawText = $data['choices'][0]['message']['content'] ?? null;
                $parsed = $this->parseJsonResponse($rawText);
                if ($parsed !== null) {
                    $actualModel = $data['model'] ?? $model;
                    $tokens = isset($data['usage']['total_tokens']) ? (int) $data['usage']['total_tokens'] : null;
                    return $this->formatParsedHint($parsed, $payload, "openrouter/{$actualModel}", $tokens);
                }
            } else {
                Log::warning('OpenRouter API returned non-200 status: ' . $response->status() . ' ' . $response->body());
            }
        } catch (\Throwable $e) {
            Log::warning('OpenRouter API request failed, switching to Grok fallback: ' . $e->getMessage());
        }

        return null;
    }

    /**
     * Call xAI Grok (or Groq if gsk_ / GROQ_API_KEY) directly as automatic fallback.
     */
    protected function callGrokDirectly(array $payload): ?array
    {
        $rawGrok = trim((string) env('GROK_API_KEY', env('XAI_API_KEY', '')));
        $rawGroq = trim((string) env('GROQ_API_KEY', ''));

        if ($rawGrok !== '') {
            $isGroq = str_starts_with($rawGrok, 'gsk_');
            $apiKey = $rawGrok;
            $endpoint = (string) env('GROK_BASE_URL', $isGroq
                ? 'https://api.groq.com/openai/v1/chat/completions'
                : 'https://api.x.ai/v1/chat/completions');
            $model = $isGroq ? (string) env('GROQ_MODEL', 'openai/gpt-oss-120b') : (string) env('GROK_MODEL', 'grok-3-mini');
            $providerTag = $isGroq ? 'groq' : 'grok';
        } elseif ($rawGroq !== '') {
            $apiKey = $rawGroq;
            $endpoint = (string) env('GROK_BASE_URL', 'https://api.groq.com/openai/v1/chat/completions');
            $model = (string) env('GROQ_MODEL', 'openai/gpt-oss-120b');
            $providerTag = 'groq';
        } else {
            return null;
        }

        [$systemInstruction, $userPrompt] = $this->buildDirectPrompts($payload);

        try {
            $response = Http::timeout(15)
                ->withHeaders([
                    'Authorization' => "Bearer {$apiKey}",
                    'Content-Type' => 'application/json',
                    'User-Agent' => 'BugQuestAI/2.0',
                ])
                ->post($endpoint, [
                    'model' => $model,
                    'messages' => [
                        ['role' => 'system', 'content' => $systemInstruction],
                        ['role' => 'user', 'content' => $userPrompt],
                    ],
                    'response_format' => ['type' => 'json_object'],
                    'temperature' => 0.2,
                ]);

            if ($response->successful()) {
                $data = $response->json();
                $rawText = $data['choices'][0]['message']['content'] ?? null;
                $parsed = $this->parseJsonResponse($rawText);
                if ($parsed !== null) {
                    $tokens = isset($data['usage']['total_tokens']) ? (int) $data['usage']['total_tokens'] : null;
                    return $this->formatParsedHint($parsed, $payload, "{$providerTag}/{$model}", $tokens);
                }
            } else {
                Log::warning("{$providerTag} API returned non-200 status: " . $response->status() . ' ' . $response->body());
            }
        } catch (\Throwable $e) {
            Log::warning("{$providerTag} API fallback failed: " . $e->getMessage());
        }

        return null;
    }

    /**
     * Call Google AI Studio Gemini API directly via X-goog-api-key header.
     */
    protected function callGeminiDirectly(string $apiKey, array $payload): ?array
    {
        $model = env('GEMINI_MODEL', 'gemini-flash-latest');
        $endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent";
        [$systemInstruction, $userPrompt] = $this->buildDirectPrompts($payload);

        try {
            $response = Http::timeout(12)
                ->withHeaders([
                    'Content-Type' => 'application/json',
                    'X-goog-api-key' => $apiKey,
                ])
                ->post($endpoint, [
                    'systemInstruction' => [
                        'parts' => [
                            ['text' => $systemInstruction],
                        ],
                    ],
                    'contents' => [
                        [
                            'parts' => [
                                ['text' => $userPrompt],
                            ],
                        ],
                    ],
                    'generationConfig' => [
                        'responseMimeType' => 'application/json',
                        'temperature' => 0.2,
                    ],
                ]);

            if ($response->successful()) {
                $data = $response->json();
                $rawText = $data['candidates'][0]['content']['parts'][0]['text'] ?? null;
                if (is_string($rawText)) {
                    $parsed = json_decode($rawText, true);
                    if (is_array($parsed) && !empty($parsed['summary']) && !empty($parsed['explanation'])) {
                        return [
                            'summary' => $parsed['summary'],
                            'likely_issue' => $parsed['likely_issue'] ?? ($payload['error_context'] ?: 'Logic or boundary condition discrepancy.'),
                            'hint_level' => $payload['hint_level'],
                            'explanation' => $parsed['explanation'],
                            'next_steps' => is_array($parsed['next_steps'] ?? null) ? $parsed['next_steps'] : ['Review the failing test case input and trace variable states.'],
                            'concept_tags' => is_array($parsed['concept_tags'] ?? null) ? $parsed['concept_tags'] : ($payload['topics'] ?: ['debugging']),
                            'confidence' => (float) ($parsed['confidence'] ?? 0.92),
                            'model_used' => $model,
                        ];
                    }
                }
            } else {
                Log::warning('Gemini API returned non-200 status: ' . $response->status() . ' ' . $response->body());
            }
        } catch (\Throwable $e) {
            Log::warning('Direct Gemini API request failed, using pedagogical fallback: ' . $e->getMessage());
        }

        return null;
    }

    /**
     * Deterministic educational fallback ensuring learner is never blocked.
     */
    protected function getPedagogicalFallback(
        Challenge $challenge,
        string $hintLevel,
        string $code,
        ?string $errorContext,
        ?Submission $submission
    ): array {
        // Check if pre-configured progressive hints exist in challenge seed data
        $curatedHints = collect($challenge->hints ?? [])->keyBy('level');

        if ($curatedHints->has($hintLevel)) {
            $curated = $curatedHints->get($hintLevel);
            return [
                'summary' => $curated['title'] ?? ucfirst(str_replace('_', ' ', $hintLevel)),
                'likely_issue' => $errorContext ? "Observed: {$errorContext}" : "Algorithmic edge case or complexity mismatch.",
                'hint_level' => $hintLevel,
                'explanation' => $curated['content'],
                'next_steps' => [
                    "Inspect line-by-line input processing.",
                    "Verify constraint boundary values (e.g., negative numbers, empty arrays).",
                    "Add intermediate print/console statements on standard error."
                ],
                'concept_tags' => $challenge->topics ?? ['algorithms'],
                'confidence' => 0.95,
                'model_used' => 'bugquest-pedagogical-engine-v1',
            ];
        }

        // Dynamic rule-based feedback
        $levels = [
            'nudge' => [
                'summary' => 'Examine input and boundary assumptions',
                'explanation' => 'Consider how your solution behaves with minimum input size or unusual value ranges. Does it handle empty collections or single items?',
                'next_steps' => ['Write a quick test with the smallest possible input.'],
            ],
            'direction' => [
                'summary' => 'Focus on data structure access and time complexity',
                'explanation' => 'Look at the data structure you are using for lookups. Can you reduce redundant loop iterations with a Map or Set?',
                'next_steps' => ['Identify any nested loops in your implementation.'],
            ],
            'debugging_guidance' => [
                'summary' => 'Trace intermediate variables',
                'explanation' => 'Check whether your loop indices accurately cover the entire input and whether variables are updated in the correct order before return.',
                'next_steps' => ['Log the loop accumulator at each step.'],
            ],
            'detailed_explanation' => [
                'summary' => 'Detailed conceptual solution walkthrough',
                'explanation' => $challenge->editorial ?? 'Review the optimal algorithmic pattern for this challenge in the Editorial tab.',
                'next_steps' => ['Compare your approach against the optimal time complexity.'],
            ]
        ];

        $selected = $levels[$hintLevel] ?? $levels['nudge'];

        return [
            'summary' => $selected['summary'],
            'likely_issue' => $errorContext ?: 'Logic or boundary condition discrepancy.',
            'hint_level' => $hintLevel,
            'explanation' => $selected['explanation'],
            'next_steps' => $selected['next_steps'],
            'concept_tags' => $challenge->topics ?? ['problem_solving'],
            'confidence' => 0.88,
            'model_used' => 'bugquest-rule-engine-v1',
        ];
    }
}
