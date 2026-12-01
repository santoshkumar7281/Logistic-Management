# LogiTrack – Intelligent Logistics & Delivery Optimization Platform

**LogiTrack** is an enterprise-grade, full-stack logistics, fleet dispatch, live GPS tracking, and AI route/ETA optimization platform featuring four integrated role workspaces (**Admin**, **Manager**, **Driver**, and **Customer**) backed by **Java Spring Boot**, **MySQL 8.0**, **Python FastAPI + Scikit-Learn**, **React + Tailwind CSS**, and **STOMP WebSockets**.

---

## 1. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 5, Tailwind CSS, React Router v6, Axios (Silent Refresh Interceptor), Recharts, Leaflet + OpenStreetMap, STOMP/SockJS + HTTP Polling Fallback, Vitest + React Testing Library |
| **Core Backend** | Java 21+, Spring Boot 3.2, Spring Security 6 (JWT Access + Rotated Refresh Tokens, BCrypt-12, RBAC, Sliding-Window Rate Limiting), Spring Data JPA / Hibernate 6, Bean Validation, WebSocket STOMP, AOP Audit Trail, Flyway, OpenAPI 3 / Swagger UI |
| **Database** | MySQL 8.0 (`logitrack_db` — 18 normalized core domain tables + 2 security/config tables, UTC timestamps, `DECIMAL(12,2)` currency, `DECIMAL(10,7)` GPS, virtual unique active-assignment lock) |
| **AI Microservice** | Python 3.12, FastAPI, Scikit-learn (`GradientBoostingRegressor`, `RandomForestRegressor`, `LinearRegression`), Pandas, NumPy, Joblib, OSRM + Precedence/Capacity Nearest-Neighbor + 2-Opt Route Solver, Pytest |
| **DevOps** | Multi-stage Dockerfiles, Nginx Reverse Proxy, Docker Compose (persistent MySQL & media volumes), GitHub Actions CI/CD |

---

## 2. Project Structure

```text
LogiTrack/
├── frontend/               # React + Tailwind + Leaflet + Recharts SPA
├── backend/                # Spring Boot REST API, Security, JPA, Flyway & WebSocket Broker
├── ai-service/             # Python FastAPI ML ETA, 2-Opt Route Optimizer, Delay & Driver Scorer
├── database/               # Standalone schema.sql, seed.sql, verify_schema.sql, er-diagram.md & Flyway SQL
├── docker/                 # Nginx reverse-proxy configuration
├── .github/workflows/      # GitHub Actions CI/CD pipeline
├── docker-compose.yml      # Full 4-container orchestration
└── .env.example            # Environment variable configuration template
```

---

## 3. Running Locally

### Prerequisites
- **Java 21+** & **Apache Maven 3.9+**
- **Node.js 20+** & **npm 10+**
- **Python 3.12+**
- **MySQL 8.0** (or use `--spring.profiles.active=h2demo` for instant zero-config local evaluation)

### Step 1: Configure Environment
Copy `.env.example` to `.env` in the project root and set `DB_PASSWORD`, `JWT_SECRET`, and `AI_INTERNAL_API_KEY` (never commit `.env`).

```powershell
Copy-Item .env.example .env
```

*(Optional Manual MySQL Workbench Setup)*: Run `database/schema.sql`, `database/seed.sql`, and `database/verify_schema.sql` in MySQL Workbench, or let Spring Boot Flyway run `V1`–`V3` automatically on startup in `dev` mode.

### Step 2: Start Python FastAPI AI Service (`:8000`)
```powershell
cd ai-service
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```
- AI Health & MAE/RMSE Metrics: `http://localhost:8000/health`
- AI OpenAPI Docs: `http://localhost:8000/docs`

### Step 3: Start Spring Boot Backend (`:8080`)
With local MySQL 8.0 configured in `.env`:
```powershell
cd backend
mvn spring-boot:run
```
*(Or for instant zero-password local preview with pre-seeded H2 MySQL-compatibility mode)*:
```powershell
cd backend
mvn spring-boot:run "-Dspring-boot.run.profiles=h2demo"
```
- Backend Swagger UI: `http://localhost:8080/swagger-ui.html`

### Step 4: Start React Frontend (`:5173`)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## 4. Development Sample Accounts (`dev` / `h2demo` Only)

> **Note**: In `prod` (`SPRING_PROFILES_ACTIVE=prod`), demo seed data is excluded; only schema migrations (`db/migration`) run.

| Role | Email | Phone | Dev Password |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@logitrack.com` | `+91-9810010001` | `Admin@123` |
| **Manager** | `manager@logitrack.com` | `+91-9810020001` | `Manager@123` |
| **Driver** | `david.driver@logitrack.com` | `+91-9810030001` | `Driver@123` |
| **Customer** | `priya.sharma@example.com` | `+91-9820040001` | `Customer@123` |

- Sample Public / Customer Tracking Code: `LT100312` (In Transit), `LT100245` (Delivered), `LT100315` (Out for Delivery — Demo OTP `482910`).

---

## 5. Docker Deployment

1. Populate `.env` from `.env.example` with strong secrets (`MYSQL_ROOT_PASSWORD`, `DB_PASSWORD`, `JWT_SECRET`, `AI_INTERNAL_API_KEY`).
2. Build and launch all containers:

```bash
docker compose up --build -d
```

- **Web App (Nginx)**: `http://localhost:3000`
- **Spring Boot API**: `http://localhost:8080`
- **FastAPI AI Service**: `http://localhost:8000`

---

## 6. Running Automated Test Suites

```powershell
# 1. Backend JUnit 5 + MockMvc Security, 4-Role Workflow & S2S Bridge Tests
cd backend && mvn test

# 2. Python AI Pytest Suite (MAE/RMSE Regression, 2-Opt Routing, Delay & Driver Scoring)
cd ai-service && python -m pytest -v

# 3. Frontend Vitest Component, Validation, Routing & Role Dashboard Tests
cd frontend && npm test
```

