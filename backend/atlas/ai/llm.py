"""Minimal tool-calling clients for Anthropic Messages and OpenAI Chat Completions (raw HTTP)."""
from __future__ import annotations

import json
from typing import Any, Dict, List, Optional, Tuple

import httpx

from ..config import get_settings

DEFAULT_MODELS = {"anthropic": "claude-sonnet-4-5", "openai": "gpt-4.1-mini"}


def provider() -> Optional[str]:
    s = get_settings()
    name = (s.llm_provider or "").lower()
    if name == "anthropic" and s.anthropic_api_key:
        return "anthropic"
    if name == "openai" and s.openai_api_key:
        return "openai"
    if not name:
        if s.anthropic_api_key:
            return "anthropic"
        if s.openai_api_key:
            return "openai"
    return None


def model_name() -> Optional[str]:
    p = provider()
    return (get_settings().llm_model or DEFAULT_MODELS.get(p or "", "")) if p else None


class LLMError(RuntimeError):
    pass


def anthropic_turn(system: str, messages: List[Dict[str, Any]], tools: List[Dict[str, Any]]) -> Tuple[str, List[Dict[str, Any]], Dict[str, Any]]:
    s = get_settings()
    body = {"model": model_name(), "max_tokens": 1400, "system": system, "messages": messages,
            "tools": [{"name": t["name"], "description": t["description"], "input_schema": t["parameters"]} for t in tools]}
    resp = httpx.post("https://api.anthropic.com/v1/messages", json=body, timeout=90,
                      headers={"x-api-key": s.anthropic_api_key, "anthropic-version": "2023-06-01"})
    if resp.status_code >= 400:
        raise LLMError(f"Anthropic API {resp.status_code}: {resp.text[:300]}")
    data = resp.json()
    text = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")
    calls = [{"id": b["id"], "name": b["name"], "args": b.get("input") or {}} for b in data.get("content", []) if b.get("type") == "tool_use"]
    return text, calls, {"role": "assistant", "content": data.get("content", [])}


def anthropic_tool_results(results: List[Tuple[str, Dict[str, Any]]]) -> Dict[str, Any]:
    return {"role": "user", "content": [{"type": "tool_result", "tool_use_id": cid, "content": json.dumps(res, default=str)[:12000]}
                                        for cid, res in results]}


def openai_turn(system: str, messages: List[Dict[str, Any]], tools: List[Dict[str, Any]]) -> Tuple[str, List[Dict[str, Any]], Dict[str, Any]]:
    s = get_settings()
    body = {"model": model_name(), "messages": [{"role": "system", "content": system}, *messages],
            "tools": [{"type": "function", "function": {"name": t["name"], "description": t["description"], "parameters": t["parameters"]}} for t in tools]}
    resp = httpx.post("https://api.openai.com/v1/chat/completions", json=body, timeout=90,
                      headers={"Authorization": f"Bearer {s.openai_api_key}"})
    if resp.status_code >= 400:
        raise LLMError(f"OpenAI API {resp.status_code}: {resp.text[:300]}")
    msg = resp.json()["choices"][0]["message"]
    calls = []
    for c in msg.get("tool_calls") or []:
        try:
            args = json.loads(c["function"].get("arguments") or "{}")
        except json.JSONDecodeError:
            args = {}
        calls.append({"id": c["id"], "name": c["function"]["name"], "args": args})
    return msg.get("content") or "", calls, {k: v for k, v in msg.items() if k in ("role", "content", "tool_calls")}


def openai_tool_results(results: List[Tuple[str, Dict[str, Any]]]) -> List[Dict[str, Any]]:
    return [{"role": "tool", "tool_call_id": cid, "content": json.dumps(res, default=str)[:12000]} for cid, res in results]
