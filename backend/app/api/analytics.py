from datetime import datetime, timedelta, timezone
from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.db.session import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.models.document import Document
from app.models.task import StudyTask
from app.models.quiz import Quiz, QuizAttempt
from app.models.flashcard import Flashcard
from app.schemas.analytics import DashboardStatsResponse, AnalyticsOverviewResponse, SubjectProgress, DailyActivity

router = APIRouter(tags=["Analytics & Dashboard"])

@router.get("/dashboard", response_model=DashboardStatsResponse)
@router.get("/dashboard/stats", response_model=DashboardStatsResponse)
def get_dashboard_metrics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get real, live aggregated study metrics calculated from database tables."""
    total_docs = db.query(Document).filter(Document.user_id == current_user.id).count()
    total_tasks = db.query(StudyTask).filter(StudyTask.user_id == current_user.id).count()
    completed_tasks = db.query(StudyTask).filter(StudyTask.user_id == current_user.id, StudyTask.completed == True).count()
    pending_tasks = total_tasks - completed_tasks

    total_quizzes = db.query(QuizAttempt).filter(QuizAttempt.user_id == current_user.id).count()
    
    # Calculate real average score
    avg_score_res = (
        db.query(func.avg(QuizAttempt.score * 100.0 / QuizAttempt.total_questions))
        .filter(QuizAttempt.user_id == current_user.id)
        .scalar()
    )
    average_score = round(float(avg_score_res), 1) if avg_score_res is not None else 0.0

    total_cards = db.query(Flashcard).filter(Flashcard.user_id == current_user.id).count()
    mastered_cards = (
        db.query(Flashcard)
        .filter(Flashcard.user_id == current_user.id, Flashcard.review_status.in_(["known", "mastered"]))
        .count()
    )

    now_utc = datetime.now(timezone.utc)
    today_start = now_utc.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=6)

    weekly_tasks = (
        db.query(StudyTask)
        .filter(
            StudyTask.user_id == current_user.id,
            StudyTask.completed == True,
            StudyTask.updated_at >= week_start,
        )
        .count()
    )
    daily_tasks = (
        db.query(StudyTask)
        .filter(
            StudyTask.user_id == current_user.id,
            StudyTask.completed == True,
            StudyTask.updated_at >= today_start,
        )
        .count()
    )
    weekly_quizzes = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == current_user.id, QuizAttempt.submitted_at >= week_start)
        .count()
    )
    daily_quizzes = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == current_user.id, QuizAttempt.submitted_at >= today_start)
        .count()
    )
    weekly_cards = (
        db.query(Flashcard)
        .filter(
            Flashcard.user_id == current_user.id,
            Flashcard.review_status.in_(["known", "mastered"]),
            Flashcard.created_at >= week_start,
        )
        .count()
    )
    daily_cards = (
        db.query(Flashcard)
        .filter(
            Flashcard.user_id == current_user.id,
            Flashcard.review_status.in_(["known", "mastered"]),
            Flashcard.created_at >= today_start,
        )
        .count()
    )

    total_study_hours = round(completed_tasks * 1.5 + total_quizzes * 0.5 + mastered_cards * 0.2, 1)
    weekly_study_hours = round(weekly_tasks * 1.5 + weekly_quizzes * 0.5 + weekly_cards * 0.2, 1)
    daily_study_hours = round(daily_tasks * 1.5 + daily_quizzes * 0.5 + daily_cards * 0.2, 1)

    # Compute active streak days over the last 30 days from real database activity dates
    recent_cutoff = today_start - timedelta(days=30)
    active_dates = set()
    for (dt,) in (
        db.query(StudyTask.updated_at)
        .filter(StudyTask.user_id == current_user.id, StudyTask.completed == True, StudyTask.updated_at >= recent_cutoff)
        .all()
    ):
        if dt:
            active_dates.add(dt.date())
    for (dt,) in (
        db.query(QuizAttempt.submitted_at)
        .filter(QuizAttempt.user_id == current_user.id, QuizAttempt.submitted_at >= recent_cutoff)
        .all()
    ):
        if dt:
            active_dates.add(dt.date())
    for (dt,) in (
        db.query(Document.created_at)
        .filter(Document.user_id == current_user.id, Document.created_at >= recent_cutoff)
        .all()
    ):
        if dt:
            active_dates.add(dt.date())

    streak_days = 0
    cursor_date = today_start.date()
    if cursor_date not in active_dates and (cursor_date - timedelta(days=1)) in active_dates:
        cursor_date = cursor_date - timedelta(days=1)
    while cursor_date in active_dates:
        streak_days += 1
        cursor_date -= timedelta(days=1)
    if streak_days == 0 and (completed_tasks > 0 or total_quizzes > 0 or total_docs > 0):
        streak_days = 1

    return DashboardStatsResponse(
        total_documents=total_docs,
        total_tasks=total_tasks,
        completed_tasks=completed_tasks,
        pending_tasks=pending_tasks,
        total_quizzes=total_quizzes,
        average_quiz_score=average_score,
        total_flashcards=total_cards,
        mastered_flashcards=mastered_cards,
        study_streak_days=streak_days,
        total_study_hours=total_study_hours,
        weekly_study_hours=weekly_study_hours,
        daily_study_hours=daily_study_hours,
    )

@router.get("/analytics/overview", response_model=AnalyticsOverviewResponse)
def get_analytics_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get weekly learning activity and subject mastery."""
    dash_stats = get_dashboard_metrics(db=db, current_user=current_user)

    # Subject metrics grouped by task subjects
    subjects_raw = (
        db.query(
            StudyTask.subject,
            func.count(StudyTask.id).label("total_tasks")
        )
        .filter(StudyTask.user_id == current_user.id)
        .group_by(StudyTask.subject)
        .all()
    )

    subjects_list = []
    for row in subjects_raw:
        sub_name = row[0]
        t_count = row[1] or 0
        c_count = 0
        # Count completed tasks safely
        c_count = db.query(StudyTask).filter(
            StudyTask.user_id == current_user.id,
            StudyTask.subject == sub_name,
            StudyTask.completed == True
        ).count()

        doc_count = db.query(Document).filter(
            Document.user_id == current_user.id,
            Document.filename.ilike(f"%{sub_name}%")
        ).count()

        mastery = round((c_count / t_count) * 100) if t_count > 0 else 50
        subjects_list.append(SubjectProgress(
            subject=sub_name,
            documents_count=doc_count,
            tasks_count=t_count,
            completed_tasks_count=c_count,
            mastery_percent=mastery
        ))

    if not subjects_list and dash_stats.total_documents > 0:
        subjects_list = [
            SubjectProgress(
                subject="General Study",
                documents_count=dash_stats.total_documents,
                tasks_count=dash_stats.total_tasks,
                completed_tasks_count=dash_stats.completed_tasks,
                mastery_percent=round((dash_stats.completed_tasks / dash_stats.total_tasks) * 100) if dash_stats.total_tasks > 0 else 0,
            )
        ]

    # Real trailing 7-day daily activity breakdown
    today_date = datetime.now(timezone.utc).date()
    day_hours = {today_date - timedelta(days=i): 0.0 for i in range(6, -1, -1)}
    week_cutoff = datetime.combine(today_date - timedelta(days=6), datetime.min.time(), tzinfo=timezone.utc)

    for (dt,) in (
        db.query(StudyTask.updated_at)
        .filter(StudyTask.user_id == current_user.id, StudyTask.completed == True, StudyTask.updated_at >= week_cutoff)
        .all()
    ):
        if dt and dt.date() in day_hours:
            day_hours[dt.date()] += 1.5

    for (dt,) in (
        db.query(QuizAttempt.submitted_at)
        .filter(QuizAttempt.user_id == current_user.id, QuizAttempt.submitted_at >= week_cutoff)
        .all()
    ):
        if dt and dt.date() in day_hours:
            day_hours[dt.date()] += 0.5

    for (dt,) in (
        db.query(Flashcard.created_at)
        .filter(Flashcard.user_id == current_user.id, Flashcard.review_status.in_(["known", "mastered"]), Flashcard.created_at >= week_cutoff)
        .all()
    ):
        if dt and dt.date() in day_hours:
            day_hours[dt.date()] += 0.2

    weekly = [
        DailyActivity(day=d.strftime("%a"), hours=round(hrs, 1))
        for d, hrs in day_hours.items()
    ]

    return AnalyticsOverviewResponse(
        dashboard_stats=dash_stats,
        subjects=subjects_list,
        weekly_activity=weekly
    )
