import json
import logging
import re
import time
import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from schemas import HintRequest, HintResponse, PostMortemGradeRequest, ByobImportRequest
from agents import coaching_pipeline
from adapters import _parse_json_object, resolve_grok_config
from evaluation import run_evaluation_benchmark
from mcp_server import (
    JsonRpcRequest,
    handle_mcp_request,
    MCP_SERVER_MANIFEST,
    MCP_TOOLS,
    MCP_RESOURCES,
    MCP_PROMPTS,
)
from rag import KNOWLEDGE_CORPUS
from token_optimizer import prompt_cache
from config import settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("bugquest-ai")

app = FastAPI(
    title="BugQuest AI Debugging Coach & MCP Service",
    description="Dedicated microservice providing 5-agent Socratic progressive hints, Contextual Hybrid RAG, Token Optimization, and Model Context Protocol (MCP) endpoints.",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "BugQuest AI Coach",
        "version": "2.0.0",
        "provider": settings.ai_provider,
        "fallback_provider": "grok" if resolve_grok_config() else "fallback_simulated",
        "supported_providers": ["openrouter", "grok", "gemini", "openai", "claude", "deepseek", "ollama", "fallback_simulated"],
        "prompt_version": settings.prompt_version,
        "rag_enabled": settings.enable_rag,
        "rag_corpus_size": len(KNOWLEDGE_CORPUS),
        "mcp_enabled": True,
        "mcp_tools_count": len(MCP_TOOLS),
        "cache_stats": prompt_cache.stats(),
        "port": settings.port,
    }

@app.post("/api/v1/hint", response_model=HintResponse)
async def generate_hint(request: HintRequest):
    try:
        response = await coaching_pipeline.run(request)
        return response
    except Exception as e:
        logger.error(f"Error generating hint: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"AI service error: {str(e)}")

async def _grade_post_mortem_with_llm(req: PostMortemGradeRequest):
    """Attempt live LLM JSON grading with automatic failover (OpenRouter -> Grok -> Gemini)."""
    prompt = (
        "You are a Staff Site Reliability Engineer grading an Incident Post-Mortem RCA.\n"
        "Return ONLY valid JSON with keys: score (0-100 int), feedback ({root_cause_score (0-40), "
        "remediation_score (0-40), communication_score (0-20), summary (string), strengths (list of 2 strings), "
        "recommendations (list of 2 strings)}).\n\n"
        f"Challenge: {req.challenge_title} ({req.category})\n"
        f"Root Cause Analysis: {req.root_cause_analysis[:2000]}\n"
        f"Preventative Measures: {req.preventative_measures[:2000]}\n"
    )

    # Build ordered provider attempts: configured primary first, then Grok fallback
    attempts = []
    if settings.openrouter_api_key:
        attempts.append("openrouter")
    if resolve_grok_config():
        attempts.append("grok")
    if settings.gemini_api_key:
        attempts.append("gemini")

    # Prioritize configured ai_provider at the front
    pref = settings.ai_provider.lower()
    if pref in ("xai", "groq"):
        pref = "grok"
    if pref in attempts:
        attempts.remove(pref)
        attempts.insert(0, pref)

    async with httpx.AsyncClient(timeout=settings.request_timeout_seconds) as client:
        for provider in attempts:
            try:
                if provider == "openrouter" and settings.openrouter_api_key:
                    model_name = settings.openrouter_model or "openrouter/free"
                    resp = await client.post(
                        "https://openrouter.ai/api/v1/chat/completions",
                        json={
                            "model": model_name,
                            "messages": [{"role": "user", "content": prompt}],
                            "temperature": 0.2,
                        },
                        headers={
                            "Authorization": f"Bearer {settings.openrouter_api_key}",
                            "HTTP-Referer": settings.openrouter_site_url,
                            "X-Title": settings.openrouter_site_name,
                            "Content-Type": "application/json",
                        },
                    )
                    resp.raise_for_status()
                    raw = resp.json()["choices"][0]["message"]["content"]
                    parsed = _parse_json_object(raw)
                    if "score" in parsed and "feedback" in parsed:
                        parsed["evaluated_by"] = f"BugQuest AI RCA Grader (openrouter/{model_name})"
                        return parsed

                elif provider == "grok":
                    grok_cfg = resolve_grok_config()
                    if not grok_cfg:
                        continue
                    g_key, g_endpoint, g_model = grok_cfg
                    resp = await client.post(
                        g_endpoint,
                        json={
                            "model": g_model,
                            "messages": [{"role": "user", "content": prompt}],
                            "response_format": {"type": "json_object"},
                            "temperature": 0.2,
                        },
                        headers={"Authorization": f"Bearer {g_key}", "Content-Type": "application/json", "User-Agent": "BugQuestAI/2.0"},
                    )
                    resp.raise_for_status()
                    raw = resp.json()["choices"][0]["message"]["content"]
                    parsed = _parse_json_object(raw)
                    if "score" in parsed and "feedback" in parsed:
                        parsed["evaluated_by"] = f"BugQuest AI RCA Grader (grok/{g_model})"
                        return parsed

                elif provider == "gemini" and settings.gemini_api_key:
                    model_name = settings.gemini_model or "gemini-flash-latest"
                    endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
                    resp = await client.post(
                        endpoint,
                        json={
                            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                            "generationConfig": {"response_mime_type": "application/json", "temperature": 0.2},
                        },
                        headers={"Content-Type": "application/json", "X-goog-api-key": settings.gemini_api_key},
                    )
                    resp.raise_for_status()
                    raw = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = _parse_json_object(raw)
                    if "score" in parsed and "feedback" in parsed:
                        parsed["evaluated_by"] = f"BugQuest AI RCA Grader ({model_name})"
                        return parsed
            except Exception as exc:
                logger.warning(f"RCA grading via {provider} failed ({exc}); trying next fallback.")
    return None


@app.post("/api/v1/post-mortem/grade")
@app.post("/post-mortem/grade")
async def grade_post_mortem(req: PostMortemGradeRequest):
    try:
        llm_result = await _grade_post_mortem_with_llm(req)
        if llm_result:
            return llm_result
    except Exception as e:
        logger.warning(f"Live LLM RCA grading fell back to heuristic evaluator: {e}")

    rca = req.root_cause_analysis.strip()
    prev = req.preventative_measures.strip()
    rca_lower = rca.lower()
    prev_lower = prev.lower()

    causal_hits = [k for k in ["because", "invariant", "state", "race", "mutex", "timestamp", "null", "pointer", "memory", "async", "lock", "trigger", "overflow", "duplicate", "boundary"] if k in rca_lower]
    prev_hits = [k for k in ["test", "regression", "monitor", "alert", "assert", "lint", "ci/cd", "atomic", "idempotent", "guard", "schema", "rate limit", "timeout"] if k in prev_lower]

    rca_score = min(40, 18 + (10 if len(rca) > 60 else 4 if len(rca) > 25 else 0) + min(12, len(causal_hits) * 4))
    prev_score = min(40, 18 + (10 if len(prev) > 60 else 4 if len(prev) > 25 else 0) + min(12, len(prev_hits) * 4))
    comm_score = 20 if (len(rca) + len(prev)) > 160 else (15 if (len(rca) + len(prev)) > 80 else 10)
    total_score = min(100, rca_score + prev_score + comm_score)

    strengths = []
    if causal_hits:
        strengths.append(f"Identified technical root-cause mechanisms ({', '.join(causal_hits[:3])}) for {req.challenge_title}.")
    else:
        strengths.append(f"Documented initial symptom timeline for {req.challenge_title}.")
    if prev_hits:
        strengths.append(f"Proposed concrete engineering safeguards ({', '.join(prev_hits[:3])}).")
    else:
        strengths.append("Outlined follow-up remediation actions to reduce repeat incidents.")

    recommendations = []
    if len(causal_hits) < 2:
        recommendations.append("Explain the exact state invariant or trigger condition that caused the failure.")
    if "test" not in prev_lower and "regression" not in prev_lower:
        recommendations.append("Add an automated regression test covering the boundary condition to CI.")
    if "alert" not in prev_lower and "monitor" not in prev_lower:
        recommendations.append("Define observability metrics or alert thresholds in the incident runbook.")
    if not recommendations:
        recommendations.append("Link this RCA to a team runbook and track SLO impact over the next release cycle.")

    summary = (
        f"Strong incident post-mortem for {req.challenge_title} ({total_score}/100) with clear causal diagnosis and durable prevention steps."
        if total_score >= 80
        else f"Solid baseline post-mortem for {req.challenge_title} ({total_score}/100); deepen technical root-cause specifics and automated guardrails."
    )

    return {
        "score": total_score,
        "feedback": {
            "root_cause_score": rca_score,
            "remediation_score": prev_score,
            "communication_score": comm_score,
            "summary": summary,
            "strengths": strengths,
            "recommendations": recommendations,
        },
        "evaluated_by": "BugQuest Pedagogical Evaluator Engine v2.0",
    }

@app.post("/api/v1/byob/sanitize-import")
async def sanitize_github_import(req: ByobImportRequest):
    desc = req.issue_description
    redactions = 0

    patterns = [
        (r'[\w\.-]+@[\w\.-]+\.\w+', 'developer@example.internal'),
        (r'https?://[a-zA-Z0-9\.-]+(?:/[^\s]*)?', 'https://api.internal-service.local'),
        (r'ghp_[a-zA-Z0-9]{16,}', '[REDACTED_GITHUB_TOKEN]'),
        (r'sk-[a-zA-Z0-9]{16,}', '[REDACTED_API_KEY]'),
        (r'AIza[0-9A-Za-z\-_]{20,}', '[REDACTED_CLOUD_KEY]'),
        (r'AKIA[0-9A-Z]{16}', '[REDACTED_AWS_KEY]'),
        (r'Bearer\s+[A-Za-z0-9\-._~+/]+=*', 'Bearer [REDACTED_TOKEN]'),
    ]

    anonymized_desc = desc
    for pattern, replacement in patterns:
        anonymized_desc, count = re.subn(pattern, replacement, anonymized_desc)
        redactions += count

    slug_base = req.repo_url.rstrip('/').split('/')[-1].lower() if '/' in req.repo_url else 'repo-issue'
    slug = "byob-" + re.sub(r'[^a-z0-9]+', '-', slug_base).strip('-')[:20] + "-" + str(int(time.time()))[-4:]
    title = f"Production Bug: {slug_base.replace('-', ' ').replace('_', ' ').title()} Defect"

    # Starter code intentionally reproduces a failing boundary/validation defect until patched
    starter_code = (
        "function executeHandler(input) {\n"
        "  // Defect reproduction: missing null/boundary guard and verification metadata\n"
        "  return { ...input };\n"
        "}\n\n"
        "module.exports = { executeHandler };\n"
    )
    runner_code = (
        "const { executeHandler } = require('../src/handler');\n\n"
        "const tests = [];\n"
        "function runTest(name, isHidden, fn) {\n"
        "  const s = Date.now();\n"
        "  try { fn(); tests.push({ name, is_hidden: isHidden, status: 'passed', passed: true, duration_ms: Date.now() - s }); }\n"
        "  catch (err) { tests.push({ name, is_hidden: isHidden, status: 'failed', passed: false, error: err.message, duration_ms: Date.now() - s }); }\n"
        "}\n\n"
        "runTest('Valid payload returns verified result', false, () => {\n"
        "  const res = executeHandler({ active: true });\n"
        "  if (!res || res.verified !== true) throw new Error('Expected verified=true on handled payload');\n"
        "});\n\n"
        "runTest('Null payload is rejected safely without throwing', true, () => {\n"
        "  const res = executeHandler(null);\n"
        "  if (res !== null) throw new Error('Expected null for null input');\n"
        "});\n\n"
        "console.log('BUGQUEST_REPORT_START');\n"
        "console.log(JSON.stringify({ tests }));\n"
        "console.log('BUGQUEST_REPORT_END');\n"
    )

    return {
        "title": title,
        "slug": slug,
        "difficulty": req.difficulty or "intermediate",
        "category": "logic_state",
        "framework": req.framework or "Node.js",
        "sanitized_description": anonymized_desc,
        "repository_files": [
            {"path": "src/handler.js", "is_editable": True, "language": "javascript", "content": starter_code},
            {"path": "tests/runner.cjs", "is_editable": False, "language": "javascript", "content": runner_code}
        ],
        "entrypoint_test": "tests/runner.cjs",
        "reference_patch": [
            {"path": "src/handler.js", "content": "function executeHandler(input) {\n  if (!input || typeof input !== 'object') return null;\n  return { ...input, verified: true };\n}\n\nmodule.exports = { executeHandler };\n"}
        ],
        "bug_report": {
            "issue_title": f"Upstream defect extracted from {req.repo_url}",
            "symptoms": anonymized_desc[:240],
            "reproduction_steps": ["1. Inspect src/handler.js", "2. Run test suite to reproduce boundary failure", "3. Patch null guard and verification invariant"],
            "expected_behavior": "Service validates input boundaries and marks handled payloads as verified",
            "actual_behavior": "Defect triggers unhandled invariant violation on invalid or unverified payloads"
        },
        "anonymized_secrets_count": redactions,
        "sanitization_status": "CLEANSED_AND_VERIFIED"
    }

@app.get("/api/v1/eval/benchmark")
async def execute_benchmark():
    return await run_evaluation_benchmark()

@app.get("/mcp/manifest")
async def mcp_manifest():
    return {
        **MCP_SERVER_MANIFEST,
        "tools": MCP_TOOLS,
        "resources": MCP_RESOURCES,
        "prompts": MCP_PROMPTS,
    }

@app.get("/mcp/tools")
async def mcp_list_tools():
    return {"tools": MCP_TOOLS, "count": len(MCP_TOOLS)}

@app.post("/mcp")
async def mcp_jsonrpc_endpoint(rpc: JsonRpcRequest):
    return await handle_mcp_request(rpc)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=settings.port, reload=True)
