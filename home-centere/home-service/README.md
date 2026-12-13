# FixIt Home Services

Three-tier home service booking website.

| Tier | Folder | Technology |
|---|---|---|
| Presentation | `frontend/` | HTML, CSS, JavaScript (Nginx) |
| Application | `backend/` | Java, Spring Boot REST API |
| Data | `database/` | MySQL |

## Features
Book a service, view bookings, assign a technician, mark as completed, delete (CRUD).

## Run
Install Docker Desktop, then:

    docker compose up --build

Open http://localhost:3000

## API
| Method | URL | Use |
|---|---|---|
| GET | /api/bookings | List |
| POST | /api/bookings | Create |
| PUT | /api/bookings/{id} | Update |
| DELETE | /api/bookings/{id} | Delete |

Note: this is a learning project. It has no login, and the database password is for local use only.
