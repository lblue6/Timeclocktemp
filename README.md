# 🕒 Time Clock Temp — Attendance Time Clock & Workforce Management System

[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React_18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express.js-404D59?style=for-the-badge)](https://expressjs.com/)
[![SQLite](https://img.shields.io/badge/SQLite-07405E?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)

A modern, production-ready, full-stack **Time Clock Kiosk & Temporary Workforce Management Platform** (**Time Clock Temp**) tailored for industrial plants, warehouses, factories, and staffing agencies (**SURESTAFF**). Designed for reliability, ease of use on touch terminals/tablets, real-time shift tracking, and seamless payroll reporting.

📄 **[Download Official User Guide (PDF — Full Color, ver 1.3.0)](docs/Time_Clock_Temp_User_Guide.pdf)**

---

## 📸 System Previews

### 1. Attendance Time Clock Terminal (Kiosk Mode)
> Fast badge and PIN sign-in interface featuring customizable company branding (`Company Name , Inc.`), PIN visibility toggle, multi-language selector (*English*, *Español*, *Français*), live real-time clock, self-service PIN change, and quick PIN-protected access to the **Admin Portal**.

![Time Clock Terminal](docs/screenshots/kiosk-terminal.png)

---

### 2. Timecards & Shift Payroll Dashboard (`Timecards (Hours Worked)`)
> Comprehensive shift aggregator with **Daily View (Day-by-Day)** and **Date Range** modes, real-time KPI summary cards (*Total Worked Hours*, *Active Staff*, *SURESTAFF Roster*, *Day Hours*, *Completed Shifts*, and *Working Now*), automatic unpaid meal break deduction, shift status tracking (*Working*, *Late*, *Completed*, *Off*, *Vacation*), interactive inline row editing, and one-click CSV export for payroll.

![Timecards Dashboard](docs/screenshots/admin-timecards-dashboard.png)

---

### 3. Employee Roster & Management (`Employees`)
> Complete employee management console featuring instant search by name, badge number, or department, status filter pills (*All*, *Active*, *Inactive*), quick PIN reset tools, and full CRUD operations for temporary staff.

![Employee Management](docs/screenshots/admin-employee-roster.png)

---

### 4. Raw Punch Logs & Audit Trail (`Raw Punch Logs`)
> Chronological raw punch audit log with *Daily View*, *Date Range*, and *All Logs* filtering, employee selector dropdown, interactive inline punch editing with timestamp/type/notes controls, and one-click CSV export.

![Punch History Audit Log](docs/screenshots/admin-punch-history.png)

---

### 5. Punctuality & Efficiency Visual Analytics (`Punctuality & Efficiency`)
> Interactive, chart-driven workforce analytics console located between *Raw Punch Logs* and *Hardware & Tablets*. Features circular ring gauges (*On-Time Rate*, *Mon–Fri Attendance Rate*, and *50h Mandatory Goal* tracking `40h Reg + 10h Mandatory OT`), vertical worked-hours column charts with trend lines, a solid **Pie Chart** for punctuality/attendance distribution, segmented attendance block towers, and a Monday–Saturday performance curve (with Sundays excluded and Saturdays tracked as bonus/extra hours). Selecting any individual employee dynamically transforms the entire view to display exclusively that worker's daily charts and shift notes.

![Punctuality & Efficiency Analytics](docs/screenshots/admin-punctuality-efficiency.png)

---

### 6. Hardware & Tablets Security (`Hardware & Tablets`)
> Production **Device Hardware Security Lock** preventing unauthorized access from personal mobile phones, featuring Master Pairing Key management, an **Authorized Devices Roster**, and a **Lock Device Registrations** toggle to block new device pairings once all company terminals are registered.

![Device Security & Hardware Lock](docs/screenshots/admin-device-security.png)

---

### 7. Light Theme & Full Daily Roster View (`Light Mode`)
> One-click instant switch between **Dark Mode** and **Light Mode** with high-contrast typography and zero-flicker theme transitions. Displays the full daily employee roster with automatic status badges (*Working*, *Late*, *Completed*, *Off*, *Vacation*).

![Admin Portal Light Theme](docs/screenshots/admin-light-theme.png)

---

### 8. System Settings & Shift Configuration (`Settings`)
> Centralized configuration modal organized into **General**, **Punch Rounding**, and **Security & Cycle** tabs. Allows administrators to switch between *Kiosk Mode* and *Admin Mode*, customize the *Company Name* dynamically across all terminals, configure weekday & Saturday shift grace windows, adjust timeouts/cooldowns, and update the Master Admin PIN.

![System Settings Modal](docs/screenshots/admin-system-settings.png)

---

## ✨ Key Features

### 🏢 Kiosk Mode (Touch Screen & Tablet Optimized)
- **Automatic Shift Detection**: Automatically detects whether an employee is Signing In (*Clock In*) or Signing Out (*Clock Out*).
- **Weekday & Saturday Schedule Grace Rounding**: Configurable grace windows for both regular weekday shifts and Saturday shifts, automatically snapping on-time punches to scheduled start/end times and flagging late arrivals as `LATE`.
- **1-Hour Minimum Lock on Sign In**: Prevents accidental immediate punch-outs. If an employee punches in and attempts to punch again within 60 minutes, the terminal informs them of their punch-in timestamp and remaining lock time.
- **Accidental Duplicate Punch Cooldown**: Blocks multiple rapid taps within 60 seconds with exact elapsed time feedback (*"Already registered X seconds ago"*).
- **5-Second Self-Clearing Alerts**: Error and warning banners automatically fade out after 5 seconds, resetting all inputs and refocusing the badge field for the next worker.
- **Multi-Language Support (i18n)**: Instant localized interface in English, Spanish (*Español*), and French (*Français*).
- **Self-Service PIN Change**: Allows employees to update their PIN directly on the kiosk after verifying their existing PIN.

### 📊 Admin Portal & Payroll Management
- **Timecard Shift Aggregator**: Groups atomic punches into daily shifts with both **Daily View (Day-by-Day)** and **Date Range** filters, calculating net hours worked with precision.
- **Punctuality & Efficiency Visual Analytics (`v1.3.0`)**: Dedicated visual analytics dashboard evaluating core Monday–Friday attendance (`50h Mandatory Schedule: 40h Reg + 10h Mandatory OT`), optional Saturday bonus hours, and Sunday exclusions via circular ring gauges, vertical column charts, solid Pie Charts, segmented block towers, and exclusive single-employee drill-down views.
- **Comprehensive Shift Statuses**: Supports `Working` (*In Progress*), `Late`, `Completed`, `Off`, and `Vacation` statuses with color-coded badges and automatic 0-hour calculation for `Off` and `Vacation` entries.
- **Automated Meal Break Deduction**: Shifts of 6+ hours automatically deduct 30 minutes for unpaid lunch.
- **Interactive Inline Editing**: Click the **Edit** button to reveal selection circles on table rows, allowing managers to adjust clock-in/out times, change shift status, toggle in-progress shifts, and view live recalculations before saving.
- **Real-Time Cross-Tab & Multi-Device Sync**: Instant synchronization of punches, employee roster updates, and system settings (such as Company Name and schedules) via Server-Sent Events (SSE) and `BroadcastChannel`.
- **Payroll CSV Export**: One-click export for Timecards (`surestaff_timecards_YYYY-MM-DD_to_YYYY-MM-DD.csv`) and Raw Punch Logs (`punches_YYYY-MM-DD_to_YYYY-MM-DD.csv`).
- **Hardware & Tablets Authorization Lock**: Secure production kiosk and admin workstation binding with Master Pairing Key verification and a **Lock Device Registrations** switch.

---

## 🛠️ Technology Stack & Architecture

| Layer | Technology | Description |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS | High-performance SPA with dark/light themes, responsive layout, and Lucide icons |
| **Backend API** | Node.js, Express.js, TypeScript | Clean RESTful API with structured controllers, services, SSE events, and DTO validations |
| **Database** | SQLite (`better-sqlite3`), WAL Mode | Lightweight, zero-configuration embedded database with atomic transactions |
| **Security** | `bcryptjs`, Secure Device Tokens | Salted hashing for employee and admin PINs, token-based hardware device pairing |

---

## 🚀 Quick Start Guide

### Prerequisites
- [Node.js](https://nodejs.org/) (v18.0.0 or higher recommended)
- [npm](https://www.npmjs.com/) (v9.0.0 or higher)

### 1. Clone the Repository
```bash
git clone https://github.com/lblue6/timeclock-workforce.git
cd timeclock-workforce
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

## 📦 Project Structure

```
├── backend/
│   ├── src/
│   │   ├── config/          # Database configuration & SQLite setup
│   │   ├── controllers/     # REST API controllers
│   │   ├── middleware/      # Error handling & device authorization middleware
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # Business logic (Punches, Shifts, Employees, Devices, Settings)
│   │   ├── types/           # TypeScript interfaces & DTOs
│   │   ├── utils/           # Timezone & date formatting utilities
│   │   └── server.ts        # Server entry point
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── public/
│   │   └── assets/          # Brand icons & static assets
│   ├── src/
│   │   ├── components/
│   │   │   ├── admin/       # Admin Dashboard, Timecards, Punch History, Employees, Settings
│   │   │   ├── common/      # Header, Toast notifications, Device Pairing & Restriction screens
│   │   │   └── kiosk/       # Time Clock Punch Screen, Success Modal, PIN Change
│   │   ├── context/         # LanguageContext (i18n)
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
├── fly.toml                 # Cloud deployment configuration (Fly.io)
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
docker build -t time-clock-temp .
docker run -p 5001:5001 -v $(pwd)/data:/app/backend/data time-clock-temp
```

---

## 📄 License

Proprietary software for **Time Clock Temp**. All rights reserved.
