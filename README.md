[English](README.md) | [Español](README.es.md)
# sales_inventory_system_ml

**Sales and Inventory Management System using Machine Learning**

Sales and inventory management system developed for **Pernogama SRL** (thesis project), integrating demand forecasting via Machine Learning with a multi-service architecture orchestrated in Docker.

---

## Key Features
- **Sales and inventory management:** stock control, movements, and real-time metrics tracking.
- **ML demand forecasting:** microservice built with Python/FastAPI.
- **Security and notifications:** JWT-based authentication and transactional email delivery via SMTP (e.g., Brevo).
- **Reproducible environment:** unified deployment for development (with hot reload) and production using Docker Compose.

## Tech Stack
- **Frontend:** Angular 20, TypeScript, Nginx (production)
- **Backend API:** Spring Boot (Java 21), Maven Wrapper (`./mvnw`)
- **ML Service:** Python 3.11, FastAPI, Uvicorn
- **Database:** PostgreSQL 16 (persistent volume `postgres_data`)
- **Infrastructure & Tools:** Docker, Docker Compose (v2), Git, REST APIs, JWT

## Project Architecture

The system is composed of four services orchestrated with Docker Compose:

| Service | Technology | Port | Directory |
| --- | --- | --- | --- |
| **Web Frontend** | Angular 20 / Nginx (prod) | `4200` | `/frontend-simsml` |
| **Backend API** | Spring Boot (Java 21) | `8080` | `/backend-simsml` |
| **ML Service** | Python 3.11 + FastAPI (Uvicorn) | `8000` | `/ml-simsml` |
| **Database** | PostgreSQL 16 | `5432` | `postgres_data` volume |

# Getting Started

## Prerequisites

You only need to have installed:

- **Docker** and **Docker Compose** (v2)

> You do not need to install Java, Node.js, Maven, or Python locally, as everything is built and runs inside containers.

## Initial Configuration

Before starting the project for the first time, create the `.env` file at the root from `.env.example`:

```bash
cp .env.example .env
```

Edit `.env` with your values:

- **Database:** `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`
- **SMTP Email (Brevo or another provider):** `BREVO_SMTP_USER`, `BREVO_SMTP_PASSWORD`, `FROM`
- **JWT Security:** `JWT_PRIVATE_KEY`

> The `.env` file is ignored by Git to protect your credentials.

## Running the Project

### Development Mode (with *hot reload*)

Combines `docker-compose.yml` with `docker-compose.dev.yml` to mount the local source code and automatically reload each service when changes are detected:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

> Use `--build` only on the first run or when changing dependencies (`package.json`, `pom.xml`, `requirements.txt`). On subsequent runs, you can omit it.

In this mode:
- **Frontend:** runs with `ng serve` (`--poll 2000`) at `http://localhost:4200`.
- **Backend:** runs with `./mvnw spring-boot:run` and automatically recompiles when `backend-simsml/src` changes.
- **ML Service:** runs with `uvicorn --reload`, watching for changes in `ml-simsml/src`.

To stop the development services:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml down
```

### Production Mode

Uses only `docker-compose.yml`, which builds the optimized artifacts (Angular served with Nginx, Spring Boot packaged as a JAR, and FastAPI with Uvicorn):

```bash
docker compose up --build -d
```

To stop the services:

```bash
docker compose down
```

## Access Points

Once the containers are running (in both development and production):

- **Web Application:** `http://localhost:4200`
- **Backend API:** `http://localhost:8080`
- **ML Service (FastAPI):** `http://localhost:8000` (health check at `/health` and docs at `/docs`)
- **PostgreSQL:** `localhost:5432`

## Useful Commands

- **View real-time logs:**
  ```bash
  docker compose logs -f
  ```
- **View logs for a specific service** (`frontend`, `backend`, `ml`, or `db`):
  ```bash
  docker compose logs -f backend
  ```
- **Rebuild a single service without affecting the others** (development example):
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build -d backend
  ```
- **Stop and also remove the database volume** (deletes stored data):
  ```bash
  docker compose down -v
  ```
