from unittest.mock import patch

def test_task_crud_lifecycle(client, auth_headers):
    """Test creating, listing, updating, and deleting study tasks."""
    # 1. Create task
    create_resp = client.post("/api/v1/tasks", headers=auth_headers, json={
        "title": "Master Backpropagation Derivation",
        "subject": "Machine Learning",
        "priority": "High"
    })
    assert create_resp.status_code == 201
    task = create_resp.json()
    task_id = task["id"]
    assert task["title"] == "Master Backpropagation Derivation"
    assert task["completed"] is False

    # 2. List tasks
    list_resp = client.get("/api/v1/tasks", headers=auth_headers)
    assert list_resp.status_code == 200
    tasks = list_resp.json()
    assert any(t["id"] == task_id for t in tasks)

    # 3. Update task (mark as completed)
    patch_resp = client.patch(f"/api/v1/tasks/{task_id}", headers=auth_headers, json={
        "completed": True
    })
    assert patch_resp.status_code == 200
    assert patch_resp.json()["completed"] is True

    # 4. Filter tasks by completed=True
    filter_resp = client.get("/api/v1/tasks?completed=true", headers=auth_headers)
    assert filter_resp.status_code == 200
    assert all(t["completed"] is True for t in filter_resp.json())

    # 5. Delete task
    del_resp = client.delete(f"/api/v1/tasks/{task_id}", headers=auth_headers)
    assert del_resp.status_code == 200

    # 6. Verify task deleted
    get_resp = client.get(f"/api/v1/tasks/{task_id}", headers=auth_headers)
    assert get_resp.status_code == 404

def test_dashboard_real_statistics(client, auth_headers):
    """Test dashboard stats endpoint calculates live values from database."""
    # Create 1 task
    client.post("/api/v1/tasks", headers=auth_headers, json={
        "title": "Solve 5 LeetCode problems",
        "subject": "Algorithms",
        "priority": "Medium"
    })

    resp = client.get("/api/v1/dashboard", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_tasks"] >= 1
    assert "total_documents" in data
    assert "average_quiz_score" in data
    assert "total_study_hours" in data
    assert "weekly_study_hours" in data
    assert "daily_study_hours" in data

    stats_alias = client.get("/api/v1/dashboard/stats", headers=auth_headers)
    assert stats_alias.status_code == 200
    assert stats_alias.json()["total_tasks"] == data["total_tasks"]

def test_quiz_backend_grading(client, auth_headers, test_user, db_session):
    """Test backend grading computes correct scores without trusting client inputs."""
    from app.models.quiz import Quiz, QuizQuestion

    # Seed a quiz directly in DB
    quiz = Quiz(
        user_id=test_user.id,
        title="Test Computer Science Quiz",
        difficulty="medium"
    )
    db_session.add(quiz)
    db_session.commit()

    q1 = QuizQuestion(
        quiz_id=quiz.id,
        question="What is 2 + 2?",
        options=["2", "3", "4", "5"],
        correct_answer=2, # index 2 is "4"
        explanation="2 + 2 equals 4 by basic arithmetic."
    )
    db_session.add(q1)
    db_session.commit()

    # 1. Fetch quiz questions -> verify correct_answer is hidden from client
    get_q = client.get(f"/api/v1/quizzes/{quiz.id}", headers=auth_headers)
    assert get_q.status_code == 200
    q_data = get_q.json()["questions"][0]
    assert "correct_answer" not in q_data
    assert "explanation" not in q_data

    # 2. Submit correct answer
    sub_resp = client.post(f"/api/v1/quizzes/{quiz.id}/submit", headers=auth_headers, json={
        "answers": {q1.id: 2}
    })
    assert sub_resp.status_code == 200
    attempt = sub_resp.json()
    assert attempt["score"] == 1
    assert attempt["total_questions"] == 1
    assert attempt["percentage"] == 100
    assert attempt["results"][0]["is_correct"] is True
    assert attempt["results"][0]["explanation"] == "2 + 2 equals 4 by basic arithmetic."

    # 3. Retake quiz with wrong answer -> verify history preserves both attempts
    retake_resp = client.post(f"/api/v1/quizzes/{quiz.id}/submit", headers=auth_headers, json={
        "answers": {q1.id: 0}
    })
    assert retake_resp.status_code == 200
    assert retake_resp.json()["score"] == 0
    assert retake_resp.json()["percentage"] == 0

    history_resp = client.get(f"/api/v1/quizzes/{quiz.id}/attempts", headers=auth_headers)
    assert history_resp.status_code == 200
    attempts = history_resp.json()
    assert len(attempts) == 2
    assert attempts[0]["percentage"] == 0
    assert attempts[1]["percentage"] == 100


def test_summary_caching_invalidation_and_force_refresh(client, auth_headers, test_user, db_session):
    """Test AI summary caching reuses cached results, supports force_refresh, and invalidates on hash change."""
    from app.models.document import Document
    from app.models.chunk import DocumentChunk
    from app.rag.ingestion import DocumentIngestionService

    doc = Document(
        user_id=test_user.id,
        filename="Distributed_Systems.pdf",
        storage_path="mock/ds.pdf",
        file_size=2048,
        page_count=5,
        processing_status="completed",
        content_hash=DocumentIngestionService.compute_content_hash(["Paxos and Raft consensus protocols."]),
    )
    db_session.add(doc)
    db_session.commit()

    chunk = DocumentChunk(
        document_id=doc.id,
        user_id=test_user.id,
        chunk_index=0,
        page_number=1,
        content="Paxos and Raft achieve fault-tolerant distributed consensus across replicated state machines.",
        embedding=[0.01] * 768,
    )
    db_session.add(chunk)
    db_session.commit()

    with patch("app.ai.gemini_service.gemini_service.generate_summary") as mock_gen:
        mock_gen.return_value = {
            "summary": "## Distributed Consensus\n\n- **Raft** separates leader election and log replication.",
            "key_concepts": ["Consensus", "Raft", "Paxos"],
            "revision_notes": ["Leader election prevents split votes via randomized timeouts."],
        }

        # 1. First call misses cache -> calls Gemini once
        r1 = client.post(f"/api/v1/documents/{doc.id}/summaries", headers=auth_headers, json={"summary_type": "medium"})
        assert r1.status_code == 201
        d1 = r1.json()
        assert d1["cached"] is False
        assert "Raft" in d1["content"]
        assert mock_gen.call_count == 1

        # 2. Second identical call hits DB cache -> Gemini is NOT called again
        r2 = client.post(f"/api/v1/documents/{doc.id}/summaries", headers=auth_headers, json={"summary_type": "medium"})
        assert r2.status_code == 201
        d2 = r2.json()
        assert d2["cached"] is True
        assert d2["id"] == d1["id"]
        assert mock_gen.call_count == 1

        # 3. GET /summaries returns cached summary
        list_resp = client.get(f"/api/v1/documents/{doc.id}/summaries", headers=auth_headers)
        assert list_resp.status_code == 200
        assert len(list_resp.json()) == 1

        # 4. Different summary_type misses cache -> calls Gemini once
        r_short = client.post(f"/api/v1/documents/{doc.id}/summaries", headers=auth_headers, json={"summary_type": "short"})
        assert r_short.status_code == 201
        assert r_short.json()["cached"] is False
        assert mock_gen.call_count == 2

        # 5. force_refresh=True bypasses cache -> calls Gemini
        r_refresh = client.post(
            f"/api/v1/documents/{doc.id}/summaries",
            headers=auth_headers,
            json={"summary_type": "medium", "force_refresh": True},
        )
        assert r_refresh.status_code == 201
        assert r_refresh.json()["cached"] is False
        assert mock_gen.call_count == 3

        # 6. Simulate document content change -> invalidates old hash cache
        doc.content_hash = DocumentIngestionService.compute_content_hash(["Updated Byzantine Fault Tolerance chapter."])
        db_session.commit()

        list_after_invalidation = client.get(f"/api/v1/documents/{doc.id}/summaries", headers=auth_headers)
        assert list_after_invalidation.status_code == 200
        assert list_after_invalidation.json() == []

        r_new = client.post(f"/api/v1/documents/{doc.id}/summaries", headers=auth_headers, json={"summary_type": "medium"})
        assert r_new.status_code == 201
        assert r_new.json()["cached"] is False
        assert mock_gen.call_count == 4


def test_document_chunks_and_large_sampling(client, auth_headers, test_user, db_session):
    """Verify document chunks endpoint succeeds cleanly and large PDFs sample across whole document."""
    from app.models.document import Document
    from app.models.chunk import DocumentChunk
    from app.api.summaries import _sample_chunks_within_budget

    doc = Document(
        user_id=test_user.id,
        filename="Large_Textbook.pdf",
        storage_path="mock/large.pdf",
        file_size=102400,
        page_count=40,
        processing_status="completed",
    )
    db_session.add(doc)
    db_session.commit()

    chunks = []
    for idx in range(30):
        chunks.append(
            DocumentChunk(
                document_id=doc.id,
                user_id=test_user.id,
                chunk_index=idx,
                page_number=idx + 1,
                content=f"Section {idx}: Core concepts and proofs for chapter {idx + 1}. " + ("detail " * 80),
                embedding=[0.01] * 768,
            )
        )
    db_session.add_all(chunks)
    db_session.commit()

    resp = client.get(f"/api/v1/documents/{doc.id}/chunks", headers=auth_headers)
    assert resp.status_code == 200
    rows = resp.json()
    assert len(rows) == 30
    assert rows[0]["token_count"] > 0

    sampled = _sample_chunks_within_budget([c.content for c in chunks], max_chars=5000)
    assert len(sampled) <= 5000
    assert "Section 0:" in sampled
    assert "Section 29:" in sampled
