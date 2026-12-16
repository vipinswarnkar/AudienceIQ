"""Check that the configured LLM models respond.

Usage (from backend/):  python check_llm_connection.py
"""
import json

from app.services.llm_service import check_llm_connection

print(json.dumps(check_llm_connection(), indent=2))
