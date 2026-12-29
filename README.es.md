[English](README.md) | [Español](README.es.md)
# sales_inventory_system_ml

**Sistema de Gestión de Ventas e Inventarios usando Machine Learning**

Sistema de gestión de ventas e inventarios desarrollado para **Pernogama SRL** (proyecto de grado), que integra predicción de demanda mediante Machine Learning con una arquitectura multiservicio orquestada en Docker.

---

## Características Principales
- **Gestión de ventas e inventario:** control de stock, movimientos y consulta de métricas en tiempo real.
- **Predicción de demanda con ML:** microservicio en Python/FastAPI.
- **Seguridad y notificaciones:** autenticación basada en JWT y envío de correos transaccionales vía SMTP (ej. Brevo).
- **Entorno reproducible:** despliegue unificado en desarrollo (con *hot reload*) y producción mediante Docker Compose.

## Tecnologías
- **Frontend:** Angular 20, TypeScript, Nginx (producción)
- **Backend API:** Spring Boot (Java 21), Maven Wrapper (`./mvnw`)
- **Servicio ML:** Python 3.11, FastAPI, Uvicorn
- **Base de Datos:** PostgreSQL 16 (volumen persistente `postgres_data`)
- **Infraestructura y herramientas:** Docker, Docker Compose (v2), Git, APIs REST, JWT

## Arquitectura del Proyecto

El sistema está compuesto por cuatro servicios orquestados con Docker Compose:

| Servicio | Tecnología | Puerto | Directorio |
| --- | --- | --- | --- |
| **Frontend Web** | Angular 20 / Nginx (prod) | `4200` | `/frontend-simsml` |
| **Backend API** | Spring Boot (Java 21) | `8080` | `/backend-simsml` |
| **Servicio ML** | Python 3.11 + FastAPI (Uvicorn) | `8000` | `/ml-simsml` |
| **Base de Datos** | PostgreSQL 16 | `5432` | Volumen `postgres_data` |

# Primeros Pasos

## Prerrequisitos

Solo necesitas tener instalado:

- **Docker** y **Docker Compose** (v2)

> No es necesario instalar Java, Node.js, Maven ni Python localmente, ya que todo se construye y ejecuta dentro de contenedores.

## Configuración Inicial

Antes de levantar el proyecto por primera vez, crea el archivo `.env` en la raíz a partir de `.env.example`:

```bash
cp .env.example .env
```

Edita `.env` con tus valores:

- **Base de datos:** `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`
- **Correo SMTP (Brevo u otro servicio):** `BREVO_SMTP_USER`, `BREVO_SMTP_PASSWORD`, `FROM`
- **Seguridad JWT:** `JWT_PRIVATE_KEY`

> El archivo `.env` está ignorado por Git para proteger tus credenciales.

## Ejecución del Proyecto

### Modo Desarrollo (con *hot reload*)

Combina `docker-compose.yml` con `docker-compose.dev.yml` para montar el código fuente local y recargar automáticamente cada servicio al detectar cambios:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

> Usar `--build` solo en la primera ejecución o al cambiar dependencias (`package.json`, `pom.xml`, `requirements.txt`). En ejecuciones posteriores puedes omitirlo.

En este modo:
- **Frontend:** corre con `ng serve` (`--poll 2000`) en `http://localhost:4200`.
- **Backend:** corre con `./mvnw spring-boot:run` y recompila automáticamente cuando cambia `backend-simsml/src`.
- **Servicio ML:** corre con `uvicorn --reload` observando cambios en `ml-simsml/src`.

Para detener los servicios de desarrollo:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml down
```

### Modo Producción

Usa únicamente `docker-compose.yml`, que compila los artefactos optimizados (Angular servido con Nginx, Spring Boot empaquetado en JAR y FastAPI con Uvicorn):

```bash
docker compose up --build -d
```

Para detener los servicios:

```bash
docker compose down
```

## Puntos de Acceso

Una vez levantados los contenedores (tanto en desarrollo como en producción):

- **Aplicación Web:** `http://localhost:4200`
- **Backend API:** `http://localhost:8080`
- **Servicio ML (FastAPI):** `http://localhost:8000` (healthcheck en `/health` y documentación en `/docs`)
- **PostgreSQL:** `localhost:5432`

## Comandos Útiles

- **Ver logs en tiempo real:**
  ```bash
  docker compose logs -f
  ```
- **Ver logs de un servicio específico** (`frontend`, `backend`, `ml` o `db`):
  ```bash
  docker compose logs -f backend
  ```
- **Reconstruir un solo servicio sin afectar a los demás** (ejemplo en desarrollo):
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build -d backend
  ```
- **Detener y eliminar también el volumen de la base de datos** (borra los datos almacenados):
  ```bash
  docker compose down -v
  ```
  