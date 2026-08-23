# 🕒 Fibre Drum Sales — Attendance Time Clock & Workforce Management System

[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express.js-404D59?style=for-the-badge)](https://expressjs.com/)
[![SQLite](https://img.shields.io/badge/SQLite-07405E?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)

A modern, production-ready, full-stack **Time Clock Kiosk & Temporary Workforce Management Platform** tailored for industrial plants, factories, and staffing agencies (SURESTAFF). Designed for reliability, ease of use on touch terminals/tablets, and seamless payroll reporting.

---

## 📸 System Previews

### 1. Attendance Time Clock Terminal (Kiosk Mode)
> Fast badge and PIN sign-in interface with PIN visibility toggle, multi-language selector (English, Español, Français), dynamic clock, and automated error clearing.

![Time Clock Terminal](docs/screenshots/kiosk-terminal.png)

---

### 2. Timecards & Shift Payroll Dashboard
> Comprehensive shift aggregator computing live worked hours with automatic unpaid meal deduction rules, real-time KPI metrics, interactive inline row editing, and one-click CSV export for payroll.

![Timecards Dashboard](docs/screenshots/admin-timecards-dashboard.png)

---

### 3. Employee Roster & Management
> Complete employee management console featuring active/inactive filters, instant search by badge/name/department, PIN reset tools, and full CRUD operations.

![Employee Management](docs/screenshots/admin-employee-roster.png)

---

### 4. Punch History Audit Trail
> Raw, chronological punch log with date-range filters, employee filters, one-click CSV export, and inline punch editing with timestamp and punch type controls.

![Punch History Audit Log](docs/screenshots/admin-punch-history.png)

---

### 5. Hardware Device Authorization & Security
> Production device lock preventing unauthorized access from personal mobile devices, paired via a secure master pairing key.

![Device Security & Hardware Lock](docs/screenshots/admin-device-security.png)

---

## ✨ Key Features

### 🏢 Kiosk Mode (Touch Screen & Tablet Optimized)
- **Automatic Shift Detection**: Automatically detects whether an employee is Signing In (Clock In) or Signing Out (Clock Out).
- **1-Hour Minimum Lock on Sign In**: Prevents accidental immediate punch-outs. If an employee punches in and attempts to punch again within 60 minutes, the terminal informs them of their punch-in timestamp and remaining lock time.
- **Accidental Duplicate Punch Cooldown**: Blocks multiple rapid taps within 60 seconds with exact elapsed time feedback (*"Already registered X seconds ago"*).
- **5-Second Self-Clearing Alerts**: Error and warning banners automatically fade out after 5 seconds, resetting all inputs and refocusing the badge field for the next worker.
- **Multi-Language Support (i18n)**: Instant localized interface in English, Spanish (Español), and French (Français).
- **Self-Service PIN Change**: Allows employees to update their PIN directly on the kiosk after verifying their existing PIN.

### 📊 Admin Portal & Payroll Management
- **Timecard Shift Aggregator**: Groups atomic punches into daily shifts, calculating net hours worked with precision.
- **Automated Meal Break Deduction**: Shifts of 6+ hours automatically deduct 30 minutes for unpaid lunch.
- **Interactive Inline Editing**: Click the "Edit" button to reveal selection circles on table rows, allowing managers to adjust clock-in/out times, toggle in-progress shifts, and view live recalculations before saving.
- **Payroll CSV Export**: One-click export for Timecards and Punch History with standardized payroll naming conventions (`FibreDrum_Timecards_YYYY-MM-DD.csv`).
- **Device Authorization Lock**: Secure production kiosk binding with master pairing key verification.

---

## 🛠️ Technology Stack & Architecture

| Layer | Technology | Description |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS | High-performance SPA with dark/light themes, responsive layout, and Lucide icons |
| **Backend API** | Node.js, Express.js, TypeScript | Clean RESTful API with structured controllers, services, and DTO validations |
| **Database** | SQLite (`better-sqlite3`), WAL Mode | Lightweight, zero-configuration embedded database with atomic transactions |
| **Security** | `bcryptjs`, Secure Device Tokens | Salted hashing for employee and admin PINs, token-based device pairing |

---

## 🚀 Quick Start Guide

### Prerequisites
- [Node.js](https://nodejs.org/) (v18.0.0 or higher recommended)
- [npm](https://www.npmjs.com/) (v9.0.0 or higher)

### 1. Clone the Repository
```bash
git clone https://github.com/<your-username>/<your-repo-name>.git
cd <your-repo-name>
```

### 2. Install All Dependencies
Install dependencies for both backend and frontend with a single root command:
```bash
npm run install:all
```

### 3. Start Development Servers
Run both backend and frontend concurrently:
```bash
npm run dev
```

- **Kiosk & Admin Frontend**: [http://localhost:3000](http://localhost:3000)
- **Backend API**: [http://localhost:5001](http://localhost:5001)
- **API Health Check**: [http://localhost:5001/health](http://localhost:5001/health)

---

## 🔐 Default Credentials & Seeding

The database initializes automatically on first run with default settings and the SURESTAFF employee roster.

### Default Admin Access
- **Admin Access**: Click the **Admin Portal** button in the upper-right corner or the shield icon in the footer.
- **Default Admin PIN**: `1234`
- **Master Pairing Key**: `SURESTAFF-2026`

### Sample Employee Badges (001 - 013)
| Badge # | Name | Department | Role | Default PIN |
| :--- | :--- | :--- | :--- | :--- |
| **001** | Gilberto Arellano | Temporary Staff | Production Worker | `1234` |
| **002** | Luis Garcias | Temporary Staff | Production Worker | `1234` |
| **003** | Yonatan Garcias | Temporary Staff | Production Worker | `1234` |
| **004** | Carlos Gomez | Temporary Staff | Production Worker | `1234` |
| **005** | Miguel Gonzalez | Temporary Staff | Production Worker | `1234` |
| **006** | Jader Leon | Temporary Staff | Production Worker | `1234` |
| **007** | Ricardo Madrigal | Temporary Staff | Production Worker | `1234` |
| **008** | Luis Ramirez | Temporary Staff | Production Worker | `1234` |
| **009** | Yordani Reyes | Temporary Staff | Production Worker | `1234` |
| **010** | David Vazquez | Temporary Staff | Production Worker | `1234` |
| **011** | Fernando Vazquez | Temporary Staff | Production Worker | `1234` |
| **012** | Ricardo Vazquez | Temporary Staff | Production Worker | `1234` |
| **013** | Brayan Murcia | Temporary Staff | Production Worker | `1234` |

---

## 📦 Project Structure

```
├── backend/
│   ├── src/
│   │   ├── config/          # Database configuration & SQLite setup
│   │   ├── controllers/     # REST API controllers
│   │   ├── middleware/      # Error handling & device authorization middleware
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # Business logic (Punches, Shifts, Employees, Devices)
│   │   ├── types/           # TypeScript interfaces & DTOs
│   │   └── server.ts        # Server entry point
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── admin/       # Admin Dashboard, Timecards, Punch History, Employees
│   │   │   ├── kiosk/       # Time Clock Punch Screen, Modals, PIN Change
│   │   │   └── ui/          # Reusable UI components & Toast notifications
│   │   ├── context/         # LanguageContext (i18n) & ThemeContext
│   │   ├── locales/         # Translation dictionaries (en, es, fr)
│   │   ├── services/        # Frontend API client
│   │   ├── types/           # Frontend TypeScript types
│   │   ├── App.tsx          # Main application router & view switcher
│   │   └── main.tsx         # Frontend bootstrap
│   ├── package.json
│   ├── vite.config.ts
│   └── tsconfig.json
├── docs/
│   └── screenshots/         # Application preview screenshots
├── Dockerfile               # Production multi-stage Docker build
├── fly.toml                 # Cloud deployment configuration
├── package.json             # Root monorepo workspace scripts
└── README.md
```

---

## 🚢 Production Build & Deployment

### Build for Production
```bash
npm run build
```

### Run Production Server
```bash
npm run start
```

### Docker Deployment
Build and run the containerized application:
```bash
docker build -t fibre-drum-timeclock .
docker run -p 5001:5001 -v $(pwd)/data:/app/backend/data fibre-drum-timeclock
```

---

## 📄 License

Proprietary software for **Fibre Drum Sales , Inc.** All rights reserved.
