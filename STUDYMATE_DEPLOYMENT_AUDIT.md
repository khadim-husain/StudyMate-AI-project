# StudyMate AI — Comprehensive Production Deployment Audit

**Auditor:** Senior Full-Stack Developer, DevOps Engineer & Security Auditor  
**Audit Type:** Read-Only Static Architecture, Security & Cloud-Readiness Inspection  
**Audit Target:** StudyMate AI Full-Stack Repository  
**GitHub Repository:** `https://github.com/khadim-husain/StudyMate-AI`  
**Execution Date:** November 6, 2026  
**Final Objective:** Standalone Android APK operation without Expo Go, without a local development laptop, and with persistent 24/7 cloud infrastructure.

---

## Executive Summary & Status Dashboard

| Category | Component / Area | Status | Critical Finding Summary |
| :--- | :--- | :---: | :--- |
| **GitHub Safety** | Mobile Source Tree | **BLOCKER** | `mobile` is committed as an empty submodule gitlink (mode 160000). All mobile source files are missing on GitHub. |
| **GitHub Safety** | Root `uploads/` Folder | **SECURITY RISK** | 3 confidential test PDFs and 3 avatar PNGs were committed to git in commit `e3c148f`. |
| **GitHub Safety** | `cloudflared.exe` Binary | **NEEDS CONFIGURATION** | 55.4 MB Windows binary executable committed to repository root, bloating clone times. |
| **GitHub Safety** | Secrets & `.env` Files | **READY** | Neither `backend/.env` nor `mobile/.env` was committed. `.gitignore` rules active. |
| **GitHub Safety** | Database Backups | **READY** | Binary `.dump` and `.sql` backups in `backend/backups/` were not committed. |
| **Mobile Client** | Hardcoded Backend URL | **BLOCKER** | `eas.json` hardcodes private LAN IP `http://10.10.5.167:8000/api/v1`. APK will fail outside laptop Wi-Fi. |
| **Mobile Client** | EAS Project Ownership | **NEEDS CONFIGURATION** | `app.json` contains pre-existing `projectId`. Needs verification with user's Expo account. |
| **Mobile Client** | Google Sign-In on APK | **NEEDS CONFIGURATION** | Standalone APK requires Google Cloud Android OAuth Client ID + EAS keystore SHA-1 fingerprint. |
| **Mobile Client** | Multipart File Uploads | **READY** | Custom `XMLHttpRequest` serializer implementation bypasses React Native / Expo fetch FormData bugs. |
| **Mobile Client** | Deep Linking & UI Fallbacks | **READY** | `studymate://` intent filters declared; `AppErrorBoundary` active. |
| **Cloud Backend** | Render Deployment | **READY** | `render.yaml`, `Dockerfile`, and `Procfile` configured with dynamic `$PORT` and `/health` probe. |
| **Cloud Database**| Neon PostgreSQL | **READY** | Fully compatible. Native `ARRAY(Float)` used for embeddings; `migrate_to_cloud_db.py` tested. |
| **Object Storage**| Cloudflare R2 / S3 | **NEEDS CONFIGURATION** | Ephemeral Render disks will lose uploads unless R2/S3 environment variables are configured. |
| **Email Service** | SMTP Password Reset | **NEEDS CONFIGURATION** | Code in `email_service.py` is ready; without SMTP credentials, reset emails are logged, not sent. |
| **AI Integration** | Google Gemini & Embeddings | **NEEDS CONFIGURATION** | Requires live `GEMINI_API_KEY` on Render; fallback projection prevents server crash if quota runs out. |

---

## Section A: Project Structure & Architectural Audit

### 1. Mobile Frontend (`mobile/`)
- **Framework & Runtime:** React Native 0.88.1, Expo SDK 58 (`expo` ~58.0.23), React 19.3.0.
- **Navigation:** `@react-navigation/native` v7, `@react-navigation/native-stack` v7, `@react-navigation/bottom-tabs` v7.
- **Application State:** Centralized `AppContext.js` managing JWT authentication state, active theme, user profile, and cached study materials.
- **Screen Inventory (26 Screens):**
  - *Onboarding & Authentication:* `SplashScreen`, `OnboardingScreen`, `LoginScreen`, `RegisterScreen`, `ForgotPasswordScreen`, `ResetPasswordScreen`.
  - *Dashboard & Primary Hubs:* `HomeScreen`, `MaterialsScreen`, `PlannerScreen`, `AnalyticsScreen`, `ProfileScreen`.
  - *AI Study Features:* `ChatScreen`, `ChatHistoryScreen`, `PDFUploadScreen`, `DocumentDetailsScreen`, `AISummaryScreen`, `QuizScreen`, `FlashcardsScreen`, `TasksScreen`.
  - *Settings & Support:* `EditProfileScreen`, `ChangePasswordScreen`, `NotificationsScreen`, `ThemeSettingsScreen`, `LanguageSettingsScreen`, `HelpSupportScreen`.
- **Component System (14 Reusable Modules):** `Header`, `PrimaryButton`, `SecondaryButton`, `InputField`, `DocumentCard`, `TaskCard`, `StatCard`, `ProgressCard`, `ChatBubble`, `Badge`, `EmptyState`, `LoadingIndicator`, `GoogleIcon`.

### 2. FastAPI Backend (`backend/app/`)
- **Framework:** FastAPI 0.115+ running on Uvicorn ASGI server with Python 3.11.9.
- **Application Factory:** `app/main.py` configuring CORS middleware, async lifespan hooks, static upload mounting, global exception handlers, and triple health check endpoints (`/health`, `/api/health`, `/api/v1/health`).
- **API Surface:** 39 distinct OpenAPI endpoints organized across 10 modular sub-routers in `app/api/router.py`.

### 3. Database Architecture & Migrations
- **ORM & Dialect:** SQLAlchemy 2.0 with Psycopg 3 (`postgresql+psycopg://`).
- **Migration Framework:** Alembic 1.14 with 3 migration revisions in `migrations/versions/`:
  - `354eda426508`: Initial schema (users, documents, document_chunks, conversations, chat_messages, quizzes, quiz_questions, quiz_attempts, flashcards, study_tasks).
  - `3c8dacffb05b`: Preferences & support tickets.
  - `5f7a0e44346e`: Google OAuth fields & password reset tokens.
- **Vector Storage Strategy:** Embeddings are stored as native PostgreSQL `ARRAY(Float)` in `DocumentChunk.embedding`. Vector similarity ranking is executed via cosine dot-product in `retrieval.py`. This eliminates hard dependencies on custom database extensions and guarantees 100% compatibility with standard cloud PostgreSQL instances (including Neon free tier).

### 4. Authentication & Security Layer
- **Password Security:** Multi-pass Argon2 hashing (`argon2-cffi`) with secure salt generation.
- **Token Management:** PyJWT-generated HS256 tokens:
  - Access Token: 60 minutes expiry.
  - Refresh Token: 7 days expiry.
- **Google OAuth Integration:** Dual-mode verification in `api/auth.py` verifying incoming Google ID tokens via `google-auth` against Google public certificates.

### 5. Document Ingestion & RAG Pipeline
- **PDF Extraction:** PyMuPDF (`fitz`) extracting clean text, page numbers, and structural metadata.
- **Semantic Chunking:** Windowed text chunker (`rag/chunking.py`) with configurable token limits and overlap.
- **Embedding Pipeline:** `ai/embedding_service.py` generating 768-dimensional vectors using Google Gemini `text-embedding-004` (with deterministic unit-vector mathematical projection fallback).
- **RAG Generation:** `ai/gemini_service.py` retrieving top-$k$ relevant chunks filtered strictly by `user_id` (multi-tenant boundary enforcement) and assembling prompt contexts with document source and page citations.

---

## Section B: GitHub Safety & Repository Hygiene Audit

```
Target Repository: https://github.com/khadim-husain/StudyMate-AI
Local Branch:      main (Up to date with origin/main)
Head Commit:       e3c148f "first commit" (committed Nov 6, 2026)
```

### 1. Missing Mobile Code on GitHub — `BLOCKER`
- **Audit Finding:** In commit `3cf778b` and reaffirmed in `31d27dc`, `mobile` was added as a Gitlink submodule pointer (`mode 160000 commit 4f7e051...`).
- **Technical Consequence:** There is no `.gitmodules` file in the repository root. When GitHub receives this commit, it renders `mobile` as an empty, inaccessible submodule folder. The actual mobile files (`mobile/src/`, `mobile/assets/`, `mobile/package.json`, `mobile/App.js`, `mobile/eas.json`) exist on your local disk but were **never tracked or pushed to GitHub**.
- **Impact:** Anyone cloning the GitHub repository or configuring cloud CI/CD (such as EAS Build connecting to GitHub) will receive an empty `mobile/` directory and build failures.
- **Required Remediation (Requires User Approval):**
  1. Remove the gitlink from git index: `git rm --cached mobile`
  2. Add the actual folder contents: `git add mobile/`
  3. Commit and push the mobile codebase to GitHub.

### 2. Committed User Documents in Root `uploads/` — `SECURITY RISK`
- **Audit Finding:** In commit `e3c148f`, the following files were committed to GitHub:
  - `uploads/6cb852f9-ed3f-4f95-8eb6-513b185a2d07_80b1d37b274a_confidential.pdf`
  - `uploads/7c8b3ecb-7118-4d0a-82b9-11903b74082a_154ba74b6281_confidential.pdf`
  - `uploads/cdc079d0-4fc7-45e8-8d95-f912c3113b2e_2355be44e70e_confidential.pdf`
  - `uploads/avatars/1961afd6-bc72-44c9-9301-df42f568f791_2f0035ff.png`
  - `uploads/avatars/715970d4-43e6-41d1-8e6d-6a82c36d891c_f4ca3b88.png`
  - `uploads/avatars/a3035aed-bdfd-43f0-838e-a38134f9bfc0_5e3a6b1a.png`
- **Root Cause:** The root `.gitignore` contained `backend/uploads/*` but did not include `uploads/*` for the project root. When the backend was executed from the root directory during earlier testing, files were written to `uploads/` and accidentally committed.
- **Required Remediation (Requires User Approval):**
  1. Remove root uploads from git tracking: `git rm -r --cached uploads`
  2. Update root `.gitignore` to include `uploads/*` and `!uploads/.gitkeep`.
  3. Commit and push. (Because the repo is private, rotating git history with BFG or `git-filter-repo` can be considered if the repository is ever made public).

### 3. Binary Executable Bloat in Git — `NEEDS CONFIGURATION`
- **Audit Finding:** `cloudflared.exe` (55,390,512 bytes / 55.4 MB) was committed in commit `e3c148f`.
- **Impact:** GitHub enforces a 100 MB hard file limit and a 50 MB warning threshold. Bundling Windows binaries inflates repo size for all developers and cloud CI runners (which run on Linux and cannot use `.exe` files).
- **Remediation:** Remove from git index (`git rm --cached cloudflared.exe`), add `*.exe` to root `.gitignore`, and keep the binary locally.

### 4. Credential & Secret Audit — `READY` (No `.env` or DB dumps committed)
- Git log inspection confirmed that **no `.env` files** (`backend/.env` or `mobile/.env`) have ever been committed.
- Git log inspection confirmed that **no database backups** (`studymate_db_backup.dump` or `.sql`) have ever been committed.
- `backend/uploads/` (containing student resumes and admit cards) was correctly ignored; only `backend/uploads/.gitkeep` was committed.

---

## Section C: Cloud Deployment Readiness Audit

### 1. Neon PostgreSQL Database Compatibility — `READY`
- **Connection String Normalization:** `backend/app/core/config.py` features automatic URI normalization:
  ```python
  if url.startswith("postgres://"):
      url = url.replace("postgres://", "postgresql+psycopg://", 1)
  ```
  This prevents crashes caused by cloud providers generating legacy `postgres://` prefixes.
- **SSL Enforcement:** Psycopg 3 natively supports SSL connection parameters required by Neon (`?sslmode=require`).
- **Migration & Data Import Tool:** `backend/migrate_to_cloud_db.py` is pre-written and contains built-in row verification for all 491 users and 69 documents.

### 2. Render Cloud Backend Deployment — `READY`
- **Blueprint Manifest:** Root [`render.yaml`](file:///D:/StudyMate%20AI/render.yaml) is configured for a free/starter web service:
  - Runtime: Python 3.11.9
  - Root directory: `backend`
  - Build command: `pip install -r requirements.txt`
  - Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
  - Health probe: `/health`
- **Fallback Manifests:** [`backend/Dockerfile`](file:///D:/StudyMate%20AI/backend/Dockerfile) and [`backend/Procfile`](file:///D:/StudyMate%20AI/backend/Procfile) are present.

### 3. Cloudflare R2 / AWS S3 Object Storage — `NEEDS CONFIGURATION`
- **Code Readiness:** `backend/app/services/storage_service.py` is written to support S3-compatible cloud object storage using `boto3`.
- **Ephemeral Disk Risk:** Render web services run on ephemeral container filesystems. Any PDF uploaded to the local `uploads/` directory will be **permanently wiped on container restart or auto-deploy**.
- **Action Required:** Provision a free Cloudflare R2 bucket (10GB free/month) and set the following environment variables in Render:
  - `S3_BUCKET_NAME`
  - `S3_ENDPOINT_URL` (e.g. `https://<account-id>.r2.cloudflarestorage.com`)
  - `S3_ACCESS_KEY_ID`
  - `S3_SECRET_ACCESS_KEY`

### 4. Email / SMTP Configuration — `NEEDS CONFIGURATION`
- **Code Readiness:** `backend/app/services/email_service.py` implements a responsive HTML template with single-use token links and deep links.
- **Current Behavior Without SMTP:** If `SMTP_HOST` or `SMTP_USER` is empty, the backend logs the password reset URL to stdout and returns success. On a standalone cloud backend, students requesting password resets will never receive the email.
- **Action Required:** Supply SMTP credentials (e.g. Gmail App Password, Resend, or SendGrid) to the Render environment variables:
  - `SMTP_HOST=smtp.gmail.com`
  - `SMTP_PORT=587`
  - `SMTP_USER=your_email@gmail.com`
  - `SMTP_PASSWORD=your_16_digit_app_password`
  - `SMTP_FROM_EMAIL=your_email@gmail.com`

### 5. Gemini AI Key Configuration — `NEEDS CONFIGURATION`
- **Code Readiness:** Both `gemini_service.py` and `embedding_service.py` use the official `google-genai` SDK.
- **Action Required:** Add `GEMINI_API_KEY` to Render environment variables.

---

## Section D: Mobile Application Readiness Audit

### 1. Hardcoded Local IP in `eas.json` — `BLOCKER`
- **Audit Finding:** In [`mobile/eas.json`](file:///D:/StudyMate%20AI/mobile/eas.json), the preview and production build profiles are configured with:
  ```json
  "env": {
    "EXPO_PUBLIC_USE_RN_FETCH": "true",
    "EXPO_PUBLIC_API_URL": "http://10.10.5.167:8000/api/v1"
  }
  ```
- **Consequence:** Building an APK with EAS will bake `http://10.10.5.167:8000/api/v1` into the application binary. When the user opens the standalone APK on their mobile phone without the laptop running, all API calls will time out.
- **Remediation:** Replace this value with your live Render backend HTTPS URL (e.g. `https://studymate-ai-backend.onrender.com/api/v1`).

### 2. Standalone APK Google OAuth Setup — `NEEDS CONFIGURATION`
- **Audit Finding:** Google OAuth in Expo Go behaves differently than in a standalone Android APK.
- **Technical Requirement:** For standalone APK Google Sign-In:
  1. EAS signs your APK using a cloud keystore.
  2. You must retrieve the SHA-1 fingerprint of this keystore by running:
     ```bash
     eas credentials -p android
     ```
  3. In Google Cloud Console -> APIs & Services -> Credentials -> Create Credentials -> OAuth Client ID:
     - Application Type: **Android**
     - Package Name: `com.studymate.ai` (must match `app.json`)
     - SHA-1 Certificate Fingerprint: *(Paste the fingerprint from EAS)*
  4. Put the generated Client ID into `EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID` in `eas.json`.

### 3. File Upload Protocol on Android Standalone — `READY`
- **Audit Finding:** React Native 0.76+ and Expo SDK 52-58 have a known issue where standard `fetch()` fails on multipart/form-data with `Unsupported FormDataPart implementation`.
- **Validation:** `mobile/src/services/api.js` (lines 366-490) implements a native `XMLHttpRequest` multipart uploader that completely bypasses this engine bug. Both PDF uploads and avatar uploads will function smoothly on the standalone APK.

### 4. Deep Linking Configuration (`studymate://`) — `READY`
- **Audit Finding:** `mobile/app.json` declares `"scheme": "studymate"` and explicit Android `intentFilters` for action `VIEW` with scheme `studymate`.
- `mobile/App.js` includes the route linking mapping for `reset-password`, `forgot-password`, and `login`. When a user taps the mobile link in their password reset email, Android will launch the installed StudyMate AI APK directly into `ResetPasswordScreen`.

---

## Section E: Feature Testing & Verification Matrix

The following table lists every feature in StudyMate AI and what must be verified once deployed to the cloud:

| Feature | Backend Component | Mobile Screen | Critical Cloud Test |
| :--- | :--- | :--- | :--- |
| **User Registration** | `POST /api/v1/auth/register` | `RegisterScreen.js` | Create user; check Argon2 password hash and JWT storage in AsyncStorage. |
| **User Login** | `POST /api/v1/auth/login` | `LoginScreen.js` | Log in with credentials; verify bearer token headers on subsequent requests. |
| **Google Sign-In** | `POST /api/v1/auth/google` | `LoginScreen.js` | One-tap authentication using Google Account; verify user creation in DB. |
| **Forgot Password** | `POST /api/v1/auth/forgot-password`| `ForgotPasswordScreen.js` | Enter email; verify SMTP sends real email to inbox with 15-min token link. |
| **Reset Password** | `POST /api/v1/auth/reset-password` | `ResetPasswordScreen.js` | Click deep link in email; verify app opens and updates password in DB. |
| **Dashboard** | `GET /api/v1/dashboard` | `HomeScreen.js` | Verify summary cards, recent documents, and task statistics load from cloud DB. |
| **PDF Document Upload**| `POST /api/v1/documents/upload` | `PDFUploadScreen.js` | Upload PDF; verify PyMuPDF extracts text and creates chunks in cloud DB. |
| **Persistent Storage** | `StorageService` | `DocumentDetailsScreen.js`| Verify PDF bytes persist in Cloudflare R2 bucket across container restarts. |
| **AI Study Chat (RAG)**| `POST /api/v1/chat/.../messages` | `ChatScreen.js` | Ask question grounded in uploaded PDF; verify Gemini citation chips appear. |
| **Chat History** | `GET /api/v1/chat/conversations` | `ChatHistoryScreen.js` | Verify previous chat conversations load and can be resumed. |
| **AI Summaries** | `POST /documents/{id}/summaries`| `AISummaryScreen.js` | Generate chapter summary; verify bulleted key points and storage in DB. |
| **Interactive Quizzes**| `POST /api/v1/quizzes/generate` | `QuizScreen.js` | Generate 5-question quiz from PDF; submit answers; verify scoring and history. |
| **Study Flashcards** | `POST /api/v1/flashcards/generate` | `FlashcardsScreen.js` | Generate flashcards; test 3D flip card animation and mastery toggles. |
| **Study Planner** | `GET/POST /api/v1/tasks` | `PlannerScreen.js`, `TasksScreen.js`| Create tasks with due dates; toggle completion status. |
| **Learning Analytics** | `GET /api/v1/analytics/overview`| `AnalyticsScreen.js` | Verify study hours, subject breakdown, and quiz accuracy calculations. |
| **Profile & Avatar** | `POST /api/v1/users/avatar` | `EditProfileScreen.js` | Pick photo from gallery; upload to backend; verify avatar updates across app. |
| **Theme & Preferences**| `PUT /api/v1/users/preferences` | `ThemeSettingsScreen.js` | Toggle Dark/Light mode; verify preference persists across app relaunches. |
| **Help & Support** | `POST /api/v1/support/tickets` | `HelpSupportScreen.js` | Submit support ticket; verify record creation in `support_tickets` table. |

---

## Section F: Prioritized Step-by-Step Deployment Plan

```mermaid
flowchart TD
    Step1["Step 1: Fix GitHub Repository (Push mobile/ & sanitize uploads)"]
    Step2["Step 2: Provision Neon Cloud PostgreSQL & Run Data Migration"]
    Step3["Step 3: Deploy FastAPI Backend to Render & Configure Environment"]
    Step4["Step 4: Update Mobile eas.json with Render Production URL"]
    Step5["Step 5: Configure Google Cloud OAuth for Standalone APK"]
    Step6["Step 6: Build Standalone Android APK with EAS & Perform Testing"]

    Step1 --> Step2
    Step2 --> Step3
    Step3 --> Step4
    Step4 --> Step5
    Step5 --> Step6
```

### Phase 1: Repository Correction & Security Sanitization
1. **Remove Empty Submodule Reference & Track Mobile Code:**
   Execute `git rm --cached mobile` followed by `git add mobile/` so that all mobile source files, screens, components, and configurations are properly tracked and pushed to GitHub.
2. **Sanitize Root Uploads & Update `.gitignore`:**
   Remove accidental test files in `uploads/` from git cache (`git rm -r --cached uploads`) and update root `.gitignore` to prevent future commits of personal files.
3. **Commit & Push to GitHub:**
   Push the clean repository state to `https://github.com/khadim-husain/StudyMate-AI`.

### Phase 2: Cloud Database Setup (Neon PostgreSQL)
1. Create a free PostgreSQL database on [Neon Console](https://console.neon.tech).
2. Copy the Neon connection string (e.g. `postgresql://user:pass@ep-xyz.us-east-2.aws.neon.tech/neondb?sslmode=require`).
3. Execute `backend/run_migration_interactive.bat` (or `migrate_to_cloud_db.py`) to safely migrate all 491 users, documents, quizzes, and chat histories to the cloud database.

### Phase 3: Cloud Backend Deployment (Render)
1. Link your GitHub repository `StudyMate-AI` to [Render Dashboard](https://dashboard.render.com).
2. Create a new Web Service using the root `render.yaml` or Dockerfile.
3. Configure Environment Variables in Render:
   - `DATABASE_URL`: *(Your Neon Connection String)*
   - `GEMINI_API_KEY`: *(Your Google AI Studio Gemini Key)*
   - `JWT_SECRET_KEY`: *(Generate a secure random string)*
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`: *(Email credentials)*
   - `S3_BUCKET_NAME`, `S3_ENDPOINT_URL`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`: *(Cloudflare R2 credentials)*
4. Deploy the service and verify that `GET https://your-render-url.onrender.com/health` returns HTTP 200 with `"database": "connected"`.

### Phase 4: Configure Production URL in Mobile Client
1. Open `mobile/eas.json`.
2. Update `EXPO_PUBLIC_API_URL` under both `preview` and `production` profiles:
   ```json
   "EXPO_PUBLIC_API_URL": "https://your-render-url.onrender.com/api/v1"
   ```
3. Update `mobile/src/services/api.js` fallback list with your production Render URL.

### Phase 5: Google Cloud OAuth Configuration
1. Retrieve your EAS Android build credentials keystore fingerprint using `eas credentials -p android`.
2. In Google Cloud Console, add an Android OAuth 2.0 Client ID with package `com.studymate.ai` and your EAS SHA-1 fingerprint.
3. Add the Client ID to `EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID` in `mobile/eas.json`.

### Phase 6: Build Standalone Android APK & Test
1. Run EAS Build:
   ```bash
   cd mobile
   npx eas-cli build -p android --profile preview
   ```
2. Download the resulting `.apk` directly to your physical Android device.
3. Turn off your laptop completely.
4. Open the installed StudyMate AI app on your phone and execute the full validation checklist from Section E (Registration, Login, PDF upload, RAG chat, Quizzes, Flashcards).

---

> [!IMPORTANT]
> **Audit Conclusion:** This audit was conducted in strictly **READ-ONLY** mode. No files, git branches, or database records were modified or deleted. To proceed with any of the remediation steps in Phase 1 (such as adding the mobile files to GitHub), your explicit approval is required.

