"""Tests for the private worker session context payload."""

from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.api.routes.worker import get_worker_session
from app.models.enums import SessionStatus


class FakeResult:
    def __init__(self, row):
        self._row = row

    def one_or_none(self):
        return self._row


class FakeDb:
    def __init__(self, row):
        self.row = row

    async def execute(self, _statement):
        return FakeResult(self.row)

    async def scalar(self, _statement):
        return 4


@pytest.mark.asyncio
async def test_worker_context_includes_matching_preparation_round() -> None:
    selected_round = SimpleNamespace(
        name="Technical Round",
        round_type="technical",
        topics=["API Design", "Databases"],
        question_count=8,
        description="Backend fundamentals.",
    )
    project = SimpleNamespace(
        id=uuid4(),
        company="Acme",
        role="Backend Engineer",
        job_description="Build APIs.",
        plan=SimpleNamespace(rounds=[selected_round]),
    )
    session = SimpleNamespace(
        id=uuid4(),
        status=SessionStatus.CONNECTING,
        round_type="technical",
        round=None,
    )

    payload = await get_worker_session(session.id, FakeDb((session, project)))

    assert payload["interview_plan"] == {
        "name": "Technical Round",
        "topics": ["API Design", "Databases"],
        "question_count": 8,
        "description": "Backend fundamentals.",
    }
    assert payload["next_sequence"] == 4


@pytest.mark.asyncio
async def test_worker_context_prefers_the_session_selected_round() -> None:
    selected_round = SimpleNamespace(
        name="Selected Round",
        round_type="behavioral",
        topics=["Ownership"],
        question_count=3,
        description=None,
    )
    fallback_round = SimpleNamespace(
        name="Technical Round",
        round_type="technical",
        topics=["Databases"],
        question_count=8,
        description=None,
    )
    project = SimpleNamespace(
        id=uuid4(),
        company="Acme",
        role="Engineer",
        job_description=None,
        plan=SimpleNamespace(rounds=[fallback_round]),
    )
    session = SimpleNamespace(
        id=uuid4(),
        status=SessionStatus.CONNECTING,
        round_type="technical",
        round=selected_round,
    )

    payload = await get_worker_session(session.id, FakeDb((session, project)))

    assert payload["interview_plan"]["name"] == "Selected Round"
    assert payload["interview_plan"]["topics"] == ["Ownership"]


@pytest.mark.asyncio
async def test_worker_context_rejects_completed_sessions() -> None:
    project = SimpleNamespace(id=uuid4(), plan=None)
    session = SimpleNamespace(
        id=uuid4(),
        status=SessionStatus.COMPLETED,
        round_type="technical",
        round=None,
    )

    with pytest.raises(HTTPException) as error:
        await get_worker_session(session.id, FakeDb((session, project)))

    assert getattr(error.value, "status_code", None) == 409
