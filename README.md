# 📚 StudyMate AI – AI-Powered Smart Study Assistant

<p align="center">
  <strong>Learn Smarter. Study Better. Achieve More.</strong>
</p>

<p align="center">
  An intelligent, full-stack AI study assistant that transforms learning materials into interactive, personalized learning experiences using Generative AI, Retrieval-Augmented Generation (RAG), and smart learning tools.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white" />
  <img src="https://img.shields.io/badge/FastAPI-Backend-009688?logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/React_Native-Mobile-61DAFB?logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/Expo-SDK_52-000020?logo=expo&logoColor=white" />
  <img src="https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/Google_Gemini-AI-8E75B2?logo=googlegemini&logoColor=white" />
</p>

---

## 📌 Overview

**StudyMate AI** is a full-stack AI-powered learning platform designed to make studying more interactive, personalized, and efficient.

It helps students transform their study materials into meaningful learning resources using Artificial Intelligence and Natural Language Processing.

Students can upload PDF documents, ask questions about their study materials, generate intelligent summaries, practice AI-generated quizzes, create flashcards, and manage their study schedules from a single application.

Unlike traditional study applications, StudyMate AI uses Retrieval-Augmented Generation (RAG) to provide context-aware answers grounded in uploaded documents, with relevant page citations to help students verify information.

The platform combines a modern mobile application with a scalable Python backend and persistent PostgreSQL database.

### 🎯 Project Vision

To build an intelligent digital study companion that helps students understand concepts, retain knowledge, track learning progress, and prepare more effectively for examinations.

---

## ✨ Key Features

### 🤖 1. AI-Powered Study Assistant
- Interactive AI-powered study conversations.
- Context-aware question answering.
- Google Gemini integration.
- Document-based intelligent responses.
- Conversational learning assistance.

### 📄 2. Smart PDF Document Processing
- Upload and process PDF study materials.
- Extract document text and structure.
- Intelligent text chunking.
- Preserve page numbers and headings.
- Generate document-based learning resources.

### 🔍 3. Retrieval-Augmented Generation (RAG)
- Semantic document retrieval.
- Context-aware AI responses.
- Relevant document chunk retrieval.
- Exact page-level citations.
- Adaptive semantic retrieval fallbacks.
- Answers grounded in uploaded learning materials.

### 📝 4. AI-Generated Summaries
- Generate concise study summaries.
- Extract important information.
- Simplify complex learning content.
- Convert lengthy documents into revision-friendly material.

### 🧠 5. Intelligent Quiz Generation
- Generate quizzes from study materials.
- Automatically evaluate submitted answers.
- Backend-based quiz grading.
- Track quiz performance.
- Review learning progress.

### 🗂️ 6. Smart Flashcards
- Generate flashcards from learning materials.
- Practice important concepts.
- Support knowledge retention.
- Spaced repetition-based learning workflow.

### 📅 7. Interactive Study Planner
- Create and manage study tasks.
- Organize learning activities.
- Track task completion.
- Maintain structured study schedules.

### 📊 8. Learning Analytics & Progress Tracking
- Monitor study progress.
- Track quiz performance.
- Analyze learning activities.
- Calculate study statistics.
- Visualize learning progress.

### 🔐 9. Authentication & Data Security
- User registration and login.
- JWT-based authentication.
- Secure password hashing using bcrypt.
- Protected API endpoints.
- User-specific data isolation.
- Secure document upload validation.

---

## 🏗️ System Architecture

StudyMate AI follows a modular client-server architecture with an AI-powered backend.

```mermaid
flowchart TD
    A[Student] --> B[React Native Expo App]
    B --> C[FastAPI REST API]
    C --> D[JWT Authentication]
    C --> E[Document Processing]
    C --> F[Study Management]
    E --> G[PDF Extraction & Chunking]
    G --> H[Semantic Retrieval / RAG]
    H --> I[Google Gemini AI]
    I --> J[AI Responses with Page Citations]
    F --> K[Quizzes & Flashcards]
    F --> L[Study Planner & Analytics]
    C --> M[(PostgreSQL Database)]
```

### Architecture Components

| Component | Technology | Responsibility |
|---|---|---|
| Mobile Application | React Native | User interface |
| Development Framework | Expo SDK 52 | Mobile development |
| Navigation | React Navigation 7 | Application navigation |
| Backend | FastAPI | REST API and business logic |
| Database | PostgreSQL | Persistent data storage |
| ORM | SQLAlchemy 2.0 | Database operations |
| Migrations | Alembic | Database schema management |
| Generative AI | Google Gemini | AI-powered study assistance |
| Embeddings | Google Embedding Model | Semantic document retrieval |
| RAG | Vector Retrieval | Context-aware question answering |
| PDF Processing | pypdf | Document text extraction |
| Authentication | JWT + bcrypt | Secure authentication |
| HTTP Client | Axios | Frontend/backend communication |
| Storage | AsyncStorage | Local application storage |

---

## 🛠️ Technology Stack

### Backend
- Python 3.11+
- FastAPI
- Uvicorn
- SQLAlchemy 2.0
- Pydantic v2
- Alembic
- Psycopg
- PyJWT
- bcrypt

### Artificial Intelligence & NLP
- Google Gemini Generative AI
- Gemini 2.5 Flash
- Google Text Embeddings
- Retrieval-Augmented Generation (RAG)
- Semantic Vector Retrieval
- Adaptive Retrieval Fallbacks

### Document Processing
- pypdf
- PDF Text Extraction
- Structured Text Chunking
- Page Number Retention
- Heading Preservation

### Mobile Application
- React Native
- Expo SDK 52
- React Navigation 7
- JavaScript
- Axios
- AsyncStorage
- React Native Vector Icons

### Database & Infrastructure
- PostgreSQL 14+
- PostgreSQL 18
- SQLAlchemy ORM
- Alembic Migrations
- Render Cloud Hosting

### Development & Testing
- Visual Studio Code
- Git
- GitHub
- Postman
- Pytest
- Expo CLI

---

## 📁 Project Structure

```text
StudyMate-AI/
│
├── backend/
│   │
│   ├── app/
│   │   ├── api/
│   │   ├── ai/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── utils/
│   │   └── main.py
│   │
│   ├── alembic/
│   ├── uploads/
│   ├── tests/
│   ├── requirements.txt
│   ├── alembic.ini
│   └── .env.example
│
├── mobile/
│   │
│   ├── src/
│   │   ├── components/
│   │   ├── screens/
│   │   ├── navigation/
│   │   ├── services/
│   │   ├── context/
│   │   └── utils/
│   │
│   ├── app.json
│   ├── eas.json
│   ├── package.json
│   ├── .env.example
│   └── babel.config.js
│
├── .gitignore
└── README.md
```

*Note: The structure above illustrates the main application organization. Refer to the actual source folders for the complete implementation.*

---

## ⚙️ Installation & Setup

Follow these steps to run StudyMate AI locally.

### Prerequisites

Install the following:

- Python 3.11+
- Node.js and npm
- PostgreSQL 14+
- Git
- Expo Go (for physical Android device testing)
- Google Gemini API Key

### 1. Clone the Repository

```bash
git clone https://github.com/khadim-husain/StudyMate-AI.git
cd StudyMate-AI
```

### 2. Database Setup

Ensure PostgreSQL is installed and running.

Create the database:

```powershell
psql -U postgres -h localhost -p 5432 -c "CREATE DATABASE studymate_db;"
```

Use your own PostgreSQL credentials in the backend configuration.

### 3. Backend Setup

Navigate to the backend directory:

```powershell
cd backend
```

Create a virtual environment:

```powershell
python -m venv venv
```

Activate the environment:

```powershell
.\venv\Scripts\Activate.ps1
```

Install dependencies:

```powershell
pip install -r requirements.txt
```

Create the environment file:

```powershell
copy .env.example .env
```

### 4. Backend Environment Configuration

Configure `backend/.env` with your own credentials:

```env
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/studymate_db

GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GEMINI_MODEL=gemini-2.5-flash
EMBEDDING_MODEL=text-embedding-004

JWT_SECRET_KEY=GENERATE_A_SECURE_RANDOM_SECRET
ACCESS_TOKEN_EXPIRE_MINUTES=60

UPLOAD_DIR=uploads
MAX_UPLOAD_SIZE_MB=20
```

**Important:** These are example configuration values. Never commit your actual `.env` file or API credentials to GitHub.

### 5. Run Database Migrations

```powershell
alembic upgrade head
```

This applies the database schema migrations.

### 6. Start the Backend Server

```powershell
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Backend services:

- API Documentation: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc
- Health Check: http://localhost:8000/api/v1/health

The API prefix and health route should match the backend's registered routes.

### 7. Mobile Application Setup

Open a new terminal and navigate to the mobile directory:

```powershell
cd mobile
```

Install dependencies:

```powershell
npm install
```

Configure the mobile application's environment variables according to the existing project configuration.

For a local Android device, use your computer's LAN IP address instead of `localhost` for the backend API URL.

Example:

```text
http://YOUR_LAN_IP:8000/api/v1
```

### 8. Start the Expo Development Server

```powershell
npx expo start
```

Choose your preferred platform:

| Platform | Instructions |
|---|---|
| Android Phone | Scan the Expo QR code using Expo Go |
| Android Emulator | Press `a` in the terminal |
| Web Browser | Press `w` in the terminal |

For physical Android devices, ensure your phone and computer are connected to the same Wi-Fi network when using the local backend.

---

## ☁️ Backend Deployment

The backend can be hosted using Render with a PostgreSQL database.

Deployment configuration:

- Backend Framework: FastAPI
- Hosting Platform: Render
- Database: Render PostgreSQL
- Application Server: Uvicorn
- Database Migrations: Alembic
- AI Provider: Google Gemini

### Deployment Workflow

1. Push the backend source code to GitHub.
2. Create a Web Service on Render.
3. Configure the backend root directory.
4. Install Python dependencies.
5. Add the required environment variables.
6. Connect the PostgreSQL database.
7. Apply database migrations.
8. Deploy and verify the API health endpoint.
9. Configure the mobile application to use the deployed backend URL.

Keep all database credentials, JWT secrets, and Gemini API keys inside the hosting provider's environment configuration.

---

## 🧪 Testing & Verification

StudyMate AI includes automated backend testing.

### Run Backend Tests

Navigate to the backend:

```powershell
cd backend
```

Run:

```powershell
.\venv\Scripts\python.exe -m pytest -v
```

The automated test suite contains 17 tests covering:

- User authentication.
- Multi-tenant user isolation.
- PDF extraction and document chunking.
- Vector similarity retrieval.
- RAG-based question answering.
- Backend quiz grading.
- Study task calculations.
- Learning analytics.

### Verify Backend Health

```powershell
.\venv\Scripts\python.exe -c "import requests; print(requests.get('http://localhost:8000/api/v1/health').json())"
```

### Manual API Testing

Use Swagger UI:

```text
http://localhost:8000/docs
```

Test the registered API endpoints and verify database connectivity.

---

## 🔒 Security & Data Protection

StudyMate AI implements security practices to protect user accounts and learning data.

### Authentication
- JWT-based authentication.
- Protected API endpoints.
- Secure token validation.
- Password hashing with bcrypt.

### Database Security
- User-specific data isolation.
- Persistent PostgreSQL storage.
- SQLAlchemy ORM-based database operations.
- Structured database migrations.

### Document Security
- PDF content-type validation.
- Maximum upload size restrictions.
- Sanitized file storage paths.
- User-specific document access.

### AI Security
- Server-side Gemini API integration.
- API credentials stored in environment variables.
- Document-based context retrieval.
- Backend-controlled AI requests.

**Security Recommendations:**

- Never upload `.env` files.
- Never expose API keys or database passwords.
- Generate a strong random JWT secret.
- Configure production CORS restrictions.
- Use HTTPS for deployed API communication.
- Avoid publishing demo account passwords in a public repository.

---

## 🚀 Future Enhancements

Potential improvements for StudyMate AI include:

- Advanced AI-powered learning recommendations.
- Voice-based AI study assistant.
- Real-time collaborative study sessions.
- Advanced learning analytics dashboards.
- Offline study material access.
- Multi-language learning support.
- Push notifications and study reminders.
- Enhanced adaptive learning algorithms.
- Production-ready Android application distribution.

---

## 🎯 Project Objectives

StudyMate AI aims to:

- Make learning more interactive and personalized.
- Reduce manual effort in preparing study materials.
- Improve understanding through document-based AI assistance.
- Help students prepare for examinations through quizzes.
- Improve knowledge retention through flashcards.
- Encourage consistent learning through study planning.
- Provide meaningful insights into student learning progress.

---

## 👨‍💻 Author

**Khadimhusain Nagalpara**

MCA Student | Full Stack Developer | AI & Generative AI Enthusiast

**GitHub:** [@khadim-husain](https://github.com/khadim-husain)

**Project Repository:** [StudyMate AI](https://github.com/khadim-husain/StudyMate-AI)

---

## 📄 License

This project is currently developed for educational and development purposes.

An appropriate open-source license can be added when the project is ready for public distribution.

---

<p align="center">
  <strong>StudyMate AI – Learn Smarter. Study Better. Achieve More. 🚀</strong>
</p>
