# TaskFlow – Professional Full Stack Task Management System

TaskFlow is a modern, full-stack SaaS task and project management web application built with **React + Vite + Tailwind CSS** on the frontend, **Python FastAPI + SQLAlchemy** on the backend, and **PostgreSQL** as the database.

## Tech Stack

- **Frontend:** React.js (Vite), Tailwind CSS, React Router DOM, Axios, Lucide React, Recharts, dnd-kit
- **Backend:** Python FastAPI, SQLAlchemy ORM, Pydantic, JWT Authentication, bcrypt
- **Database:** PostgreSQL
- **Deployment:** Vercel (Frontend) & Render (Backend)

## Project Structure

```text
TaskFlow/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── layouts/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── database.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── core/
│   │   └── dependencies/
│   ├── requirements.txt
│   └── .env.example
├── README.md
└── .gitignore
```

## Development Phases

This project is being built incrementally across 14 phases, starting from project setup and folder structure through deployment and documentation.
