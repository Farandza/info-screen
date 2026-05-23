# Beachside Racetrack Management System

Real-time race management system for managing race sessions, lap timing, and live displays.

---

## Setup

1. **Install dependencies:**
```bash
npm install
```

2. **Set environment variables** (required):
```bash
export receptionist_key=your_key
export observer_key=your_key
export safety_key=your_key
export admin_key=your_key
```

3. **Start the server:**
```bash
npm start          # Production (10-minute races)
npm run dev        # Development (1-minute races)
```

Server runs on `http://localhost:3000`

**Quick Start:** Visit `http://localhost:3000/admin` to access the admin dashboard with links to all interfaces.

4. **Access from other devices** (optional):

   **Option A - Local Network:** Use your computer's IP address:
   ```
   http://YOUR_IP_ADDRESS:3000/race-control
   ```

   **Option B - ngrok (for WSL or remote access):**
   - Sign up: https://dashboard.ngrok.com/signup
   - Get authtoken: https://dashboard.ngrok.com/get-started/your-authtoken
   - Configure (one-time):
     ```bash
     npx ngrok config add-authtoken YOUR_TOKEN_HERE
     ```
   - Start ngrok (in separate terminal):
     ```bash
     npx ngrok http 3000
     ```
   - Use the `https://....ngrok-free.dev` URL on any device

---

## Features

### Race Control & Race Countdown
**Team Member:** Kermo Reinaus

Race control interface for Safety Official to start races and control modes (Safe/Hazard/Danger/Finish).

**Routes:** `/race-control`, `/race-countdown`

![Race Control](screenshots/race-control.png)
![Race Countdown](screenshots/race-countdown.png)

---

### Front Desk & Lap Line Tracker
**Team Member:** Stella Nurk

Front desk for Receptionist to create races and manage drivers. Lap line tracker for Observer to record laps.

**Routes:** `/front-desk`, `/lap-line-tracker`

![Front Desk](screenshots/front-desk.png)
![Lap Line Tracker](screenshots/lap-line-tracker.png)

---

### Public Displays (Leader Board, Next Race, Race Flags)
**Team Member:** Oluwaseun Olumide Kayode

Real-time public displays showing leaderboard, next race info, and flag status.

**Routes:** `/leader-board`, `/next-race`, `/race-flags`

![Leader Board](screenshots/leader-board.png)
![Next Race](screenshots/next-race.png)
![Race Flags](screenshots/race-flags.png)

---

## Extra Features Implemented

- **Data Persistence** - Race data saved to `racetrack-data.json`, survives server restart
- **Manual Car Selection** - Receptionist can assign specific car numbers (1-8) to drivers

---

## Interface Guide

### Admin Dashboard
- `/admin` - Central hub with links to all interfaces (key: `admin_key`)

### Employee (Protected)
- `/front-desk` - Create races, add/remove/edit drivers (key: `receptionist_key`)
- `/race-control` - Start race, control modes, end race (key: `safety_key`)
- `/lap-line-tracker` - Record lap times (key: `observer_key`)

### Public (No Key)
- `/leader-board` - Live rankings and lap times
- `/next-race` - Upcoming drivers and car assignments
- `/race-countdown` - Live race timer
- `/race-flags` - Color-coded flag display
