#!/usr/bin/env python3
"""
Zero-dependency Python 3 script to fetch HopBase's live public model catalog
(https://api.hop-base.com/api/v1/models/pricing) and generate UTC-timestamped
Markdown pricing tables for Video Generation Models and Frontier Coding LLMs.

No API key required. Zero external dependencies (Python 3.9+ stdlib only).

Usage:
  python3 scripts/sync_catalog_pricing.py
  python3 scripts/sync_catalog_pricing.py --mode video
  python3 scripts/sync_catalog_pricing.py --mode coding
  python3 scripts/sync_catalog_pricing.py --output catalog-snapshot.md
  python3 scripts/sync_catalog_pricing.py --update-markers docs/video-api-pricing-2026.md
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import ssl
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

DEFAULT_PRICING_URL = "https://api.hop-base.com/api/v1/models/pricing"
USER_AGENT = "llm-gateway-429-bench/0.2.0 (+https://github.com/detongz/llm-gateway-429-bench)"
SYSTEM_CA_CANDIDATES = (
    "/etc/ssl/cert.pem",
    "/etc/ssl/certs/ca-certificates.crt",
    "/etc/pki/tls/certs/ca-bundle.crt",
)


def build_ssl_context() -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    paths = ssl.get_default_verify_paths()
    if paths.cafile is None and paths.capath is None:
        for candidate in SYSTEM_CA_CANDIDATES:
            if os.path.isfile(candidate):
                return ssl.create_default_context(cafile=candidate)
    return ctx


def fetch_pricing(url: str, timeout: int = 20, retries: int = 3) -> dict[str, Any]:
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": USER_AGENT,
        },
        method="GET",
    )
    ctx = build_ssl_context()
    last_err: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
                raw = resp.read().decode("utf-8")
            payload = json.loads(raw)
            if not isinstance(payload, dict) or not isinstance(payload.get("data"), list):
                raise ValueError("Unexpected pricing API response shape: expected object with 'data' list")
            return payload
        except (urllib.error.URLError, TimeoutError, ssl.SSLError, OSError) as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(attempt)
    assert last_err is not None
    raise last_err


def fmt_usd(value: Any) -> str:
    if value is None:
        return "—"
    num = float(value)
    if num == 0:
        return "$0"
    if num >= 1:
        formatted = f"{num:.4f}".rstrip("0").rstrip(".")
        return f"${formatted}"
    formatted = f"{num:.6f}".rstrip("0").rstrip(".")
    return f"${formatted}"


def fmt_context(ctx: Any) -> str:
    if not ctx:
        return "—"
    n = int(ctx)
    if n >= 1_000_000:
        if n in (1_000_000, 1_048_576, 1_047_576, 1_050_000):
            return f"{n:,} (~1M)"
        if n == 2_000_000:
            return "2,000,000 (2M)"
        return f"{n:,}"
    if n >= 1_000:
        return f"{n // 1000:,}K"
    return str(n)


def fmt_long_context(lc: Any) -> str:
    if not isinstance(lc, dict):
        return "—"
    thr = lc.get("threshold")
    in_m = lc.get("input_multiplier")
    out_m = lc.get("output_multiplier")
    if thr is None:
        return "—"
    if in_m == 1 and out_m == 1:
        return "1x (flat)"
    thr_k = f">{int(thr) // 1000}K" if int(thr) >= 1000 else f">{thr}"
    return f"{thr_k}: in ×{in_m}, out ×{out_m}"


def fmt_list_price_note(lp: Any) -> str:
    if not isinstance(lp, dict):
        return ""
    cur = lp.get("currency")
    fx = lp.get("fx")
    if not cur or cur == "USD":
        return ""
    parts = []
    if lp.get("input") is not None:
        parts.append(f"in {lp['input']}")
    if lp.get("cached_input") is not None:
        parts.append(f"cached {lp['cached_input']}")
    if lp.get("output") is not None:
        parts.append(f"out {lp['output']}")
    rate_str = f" @ fx {fx}" if fx else ""
    return f" ({cur} {'/'.join(parts)}{rate_str})"


def flatten_models(payload: dict[str, Any]) -> tuple[list[dict[str, Any]], int, dict[str, int]]:
    """Flatten platform groups and deduplicate identical model IDs (preferring native platform)."""
    raw_count = 0
    platform_counts: dict[str, int] = {}
    by_id: dict[str, dict[str, Any]] = {}

    for group in payload.get("data", []):
        platform = str(group.get("platform") or "unknown")
        models = group.get("models") or []
        platform_counts[platform] = len(models)
        raw_count += len(models)
        for m in models:
            mid = m.get("id")
            if not mid:
                continue
            entry = dict(m)
            entry["_platform"] = platform
            # Prefer native platform entry (e.g. 'gemini' over 'openai' mirror) if duplicated
            if mid not in by_id or (by_id[mid]["_platform"] == "openai" and platform != "openai"):
                by_id[mid] = entry

    return list(by_id.values()), raw_count, platform_counts


def fmt_tier_dict(tiers: dict[str, Any], unit_suffix: str) -> str:
    if not tiers:
        return "—"
    parts = []
    for k in sorted(tiers.keys()):
        parts.append(f"`{k}`: {fmt_usd(tiers[k])}{unit_suffix}")
    return "; ".join(parts)


def render_video_section(models: list[dict[str, Any]], timestamp: str, raw_count: int, unique_count: int) -> str:
    video_models = [m for m in models if m.get("category") == "video"]

    seedance_token = sorted(
        [m for m in video_models if m["_platform"] == "seedance" and m.get("price_unit") == "token"],
        key=lambda x: x["id"],
    )
    seedance_sec = sorted(
        [m for m in video_models if m["_platform"] == "seedance" and m.get("price_unit") == "second"],
        key=lambda x: x["id"],
    )
    kling_models = sorted(
        [m for m in video_models if m["_platform"] == "kling"],
        key=lambda x: x["id"],
    )
    bailian_models = sorted(
        [m for m in video_models if m["_platform"] == "bailian"],
        key=lambda x: x["id"],
    )
    minimax_models = sorted(
        [m for m in video_models if m["_platform"] == "minimax"],
        key=lambda x: x["id"],
    )
    other_video = sorted(
        [m for m in video_models if m["_platform"] not in {"seedance", "kling", "bailian", "minimax"}],
        key=lambda x: x["id"],
    )

    lines: list[str] = [
        f"> **Live API Snapshot**: `{timestamp}` · Source: `GET {DEFAULT_PRICING_URL}` · Catalog total: **{raw_count} entries ({unique_count} unique model IDs)**, **{len(video_models)} video models**.",
        "> *Prices below are official list prices in USD as returned verbatim by the public catalog API. Actual account pricing is quoted per customer and visible in the authenticated console. Always verify your key's allowlist via `GET /v1/models`.*",
        "",
        "### 1. ByteDance Seedance 2.5 & 2.0 (Billed per 1M Video Tokens)",
        "",
        "Endpoint: `POST /v1/video/generate` → poll `GET /v1/video/tasks/{task_id}`",
        "",
        "| Model ID | Display Name | 480p (No Ref / With Ref) | 720p (No Ref / With Ref) | 1080p (No Ref / With Ref) | 4K (No Ref / With Ref) | Unit |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]

    for m in seedance_token:
        vt = m.get("video_tokens") or {}
        def pair(res: str) -> str:
            nr = vt.get(f"{res}_no_ref")
            wr = vt.get(f"{res}_with_ref")
            if nr is None and wr is None:
                return "—"
            return f"{fmt_usd(nr)} / {fmt_usd(wr)}"

        lines.append(
            f"| `{m['id']}` | {m.get('name', '')} | {pair('480p')} | {pair('720p')} | {pair('1080p')} | {pair('4k')} | USD / 1M video tokens |"
        )

    if seedance_sec:
        lines.extend([
            "",
            "#### Seedance Super-Resolution (Billed per Output Second)",
            "",
            "| Model ID | Display Name | Live Rates (USD / second) |",
            "| --- | --- | --- |",
        ])
        for m in seedance_sec:
            vt = m.get("video_tokens") or {}
            lines.append(f"| `{m['id']}` | {m.get('name', '')} | {fmt_tier_dict(vt, '/s')} |")

    lines.extend([
        "",
        "### 2. Kuaishou Kling (Video, Motion Control, Digital Human & Lip Sync — Billed per Second)",
        "",
        "Endpoint: `POST /v1/video/generate` → poll `GET /v1/video/tasks/{task_id}` (`kling-lip-sync` calls `POST /v1/kling/faces` first)",
        "",
        "| Model ID | Display Name | Series | Live Rates (USD / second) |",
        "| --- | --- | --- | --- |",
    ])
    for m in kling_models:
        vt = m.get("video_tokens") or {}
        lines.append(
            f"| `{m['id']}` | {m.get('name', '')} | `{m.get('series', '—')}` | {fmt_tier_dict(vt, '/s')} |"
        )

    lines.extend([
        "",
        "### 3. Alibaba Wan 3.0 & HappyHorse 1.1 (Billed per Second)",
        "",
        "Endpoint: `POST /api/v1/services/aigc/video-generation/video-synthesis` → poll `GET /api/v1/tasks/{task_id}`",
        "",
        "| Model ID | Display Name | 480p | 720p | 1080p | Unit |",
        "| --- | --- | --- | --- | --- | --- |",
    ])
    for m in bailian_models:
        vt = m.get("video_tokens") or {}
        lines.append(
            f"| `{m['id']}` | {m.get('name', '')} | {fmt_usd(vt.get('480p'))} | {fmt_usd(vt.get('720p'))} | {fmt_usd(vt.get('1080p'))} | USD / second |"
        )

    lines.extend([
        "",
        "### 4. MiniMax Hailuo H3 Family (Billed per Second)",
        "",
        "Endpoint: `POST /v1/video/generate` → poll `GET /v1/video/tasks/{task_id}`",
        "",
        "| Model ID | Display Name | Deployment | Live Rates (USD / second) |",
        "| --- | --- | --- | --- |",
    ])
    for m in minimax_models:
        vt = m.get("video_tokens") or {}
        dep = m.get("deployment") or "official"
        lines.append(
            f"| `{m['id']}` | {m.get('name', '')} | `{dep}` | {fmt_tier_dict(vt, '/s')} |"
        )

    if other_video:
        lines.extend([
            "",
            "### 5. Other Video Models in Live Catalog",
            "",
            "| Platform | Model ID | Display Name | Unit | Live Rates |",
            "| --- | --- | --- | --- | --- |",
        ])
        for m in other_video:
            vt = m.get("video_tokens") or {}
            unit = m.get("price_unit", "—")
            suffix = "/s" if unit == "second" else ""
            lines.append(
                f"| `{m['_platform']}` | `{m['id']}` | {m.get('name', '')} | `{unit}` | {fmt_tier_dict(vt, suffix)} |"
            )

    return "\n".join(lines)


def classify_coding_vendor(m: dict[str, Any]) -> str:
    plat = m.get("_platform", "")
    vendor = (m.get("vendor") or "").lower()
    mid = m["id"].lower()
    if mid.startswith("deepseek-") or vendor == "deepseek":
        return "DeepSeek"
    if plat == "claude" or mid.startswith("claude-"):
        return "Anthropic Claude"
    if vendor == "openai" or mid.startswith(("gpt-", "codex-")):
        return "OpenAI GPT / Codex"
    if plat == "gemini" or vendor == "google" or mid.startswith("gemini-"):
        return "Google Gemini"
    if vendor == "zhipu" or mid.startswith("glm-"):
        return "Zhipu GLM"
    if vendor == "alibaba" or mid.startswith("qwen"):
        return "Alibaba Qwen"
    if vendor == "bytedance" or mid.startswith("doubao-seed"):
        return "ByteDance Doubao Seed"
    return "Other Frontier Chat (Kimi / Grok / MiniMax / Hunyuan / Meta)"


def render_coding_section(models: list[dict[str, Any]], timestamp: str, raw_count: int, unique_count: int) -> str:
    chat_models = [
        m for m in models
        if m.get("category") == "chat" and m.get("price_unit") == "token"
    ]

    section_order = [
        "DeepSeek",
        "Anthropic Claude",
        "OpenAI GPT / Codex",
        "Google Gemini",
        "Zhipu GLM",
        "Alibaba Qwen",
        "ByteDance Doubao Seed",
        "Other Frontier Chat (Kimi / Grok / MiniMax / Hunyuan / Meta)",
    ]

    grouped: dict[str, list[dict[str, Any]]] = {k: [] for k in section_order}
    for m in chat_models:
        grouped[classify_coding_vendor(m)].append(m)

    lines: list[str] = [
        f"> **Live API Snapshot**: `{timestamp}` · Source: `GET {DEFAULT_PRICING_URL}` · Catalog total: **{raw_count} entries ({unique_count} unique model IDs)**, **{len(chat_models)} token-priced chat/coding models**.",
        "> *All rates are official list prices in **USD per 1M tokens** returned directly by the live API. DeepSeek V4.1 Flash IDs (`deepseek-v4.1-flash-1214`, `deepseek-v4.1-flash-1017-sg`, `deepseek-v4.1-flash-1017`, `deepseek-v4.1-flash`) follow DeepSeek's official peak/off-peak schedule documented in `llms.txt`: peak `09:00–12:00` and `14:00–18:00` Beijing time on weekdays, half price at all other hours including weekends (listed values are peak rates).*",
        "",
    ]

    for heading in section_order:
        items = sorted(grouped[heading], key=lambda x: x["id"])
        if not items:
            continue
        lines.extend([
            f"### {heading}",
            "",
            "| Model ID | Display Name | Context Window | Input / 1M | Cached / 1M | Output / 1M | Long-Context / Notes |",
            "| --- | --- | --- | --- | --- | --- | --- |",
        ])
        for m in items:
            lc = fmt_long_context(m.get("long_context"))
            lp = fmt_list_price_note(m.get("list_price"))
            notes = (lc if lc != "—" else "") + lp
            notes = notes.strip() or "—"
            lines.append(
                f"| `{m['id']}` | {m.get('name', '')} | {fmt_context(m.get('context_window'))} | {fmt_usd(m.get('input'))} | {fmt_usd(m.get('cached_input'))} | {fmt_usd(m.get('output'))} | {notes} |"
            )
        lines.append("")

    return "\n".join(lines).rstrip()


def update_markers(doc_path: Path, video_md: str, coding_md: str) -> bool:
    text = doc_path.read_text(encoding="utf-8")
    updated = False

    for tag, body in (("video", video_md), ("coding", coding_md)):
        pattern = re.compile(
            rf"(<!-- catalog-sync:{tag}:start -->)(.*?)(<!-- catalog-sync:{tag}:end -->)",
            flags=re.DOTALL,
        )
        if pattern.search(text):
            text = pattern.sub(rf"\1\n{body}\n\3", text)
            updated = True

    if updated:
        doc_path.write_text(text, encoding="utf-8")
    return updated


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Fetch HopBase live public pricing API and emit Markdown tables for Video & Frontier Coding models."
    )
    parser.add_argument(
        "--url",
        default=DEFAULT_PRICING_URL,
        help=f"Public pricing JSON endpoint (default: {DEFAULT_PRICING_URL})",
    )
    parser.add_argument(
        "--input-file",
        type=Path,
        help="Optional local JSON snapshot instead of fetching over HTTPS",
    )
    parser.add_argument(
        "--mode",
        choices=("all", "video", "coding"),
        default="all",
        help="Which catalog tables to emit (default: all)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        help="Write generated Markdown to this file instead of stdout",
    )
    parser.add_argument(
        "--update-markers",
        type=Path,
        action="append",
        help="Update <!-- catalog-sync:video:start/end --> or <!-- catalog-sync:coding:start/end --> in target Markdown file(s)",
    )
    args = parser.parse_args()

    try:
        if args.input_file:
            payload = json.loads(args.input_file.read_text(encoding="utf-8"))
        else:
            payload = fetch_pricing(args.url)
    except (urllib.error.URLError, TimeoutError, ValueError, OSError) as exc:
        print(f"Error fetching pricing catalog: {exc}", file=sys.stderr)
        return 1

    timestamp = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    models, raw_count, _platform_counts = flatten_models(payload)
    unique_count = len(models)

    video_md = render_video_section(models, timestamp, raw_count, unique_count)
    coding_md = render_coding_section(models, timestamp, raw_count, unique_count)

    if args.update_markers:
        for target in args.update_markers:
            changed = update_markers(target, video_md, coding_md)
            status = "updated" if changed else "no matching markers found"
            print(f"[sync_catalog_pricing] {target}: {status}", file=sys.stderr)
        return 0

    parts: list[str] = [
        f"# HopBase Live Catalog Pricing Snapshot ({timestamp})",
        "",
        f"- Source: `{args.url}`",
        f"- Total entries: `{raw_count}` (`{unique_count}` unique model IDs)",
        "",
    ]
    if args.mode in ("all", "video"):
        parts.append("## Video Generation Models")
        parts.append("")
        parts.append(video_md)
        parts.append("")
    if args.mode in ("all", "coding"):
        parts.append("## Frontier Coding & Reasoning LLM Models")
        parts.append("")
        parts.append(coding_md)
        parts.append("")

    rendered = "\n".join(parts).rstrip() + "\n"

    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(rendered, encoding="utf-8")
        print(f"[sync_catalog_pricing] Wrote {len(rendered)} bytes to {args.output}", file=sys.stderr)
    else:
        sys.stdout.write(rendered)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
