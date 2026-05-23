// Connect to the server and store race data
const socket = io();
let state = {};
let timerInterval = null;

// When the race status changes, update the data and refresh the table
socket.on("state-update", (newState) => {
    state = newState;
    renderLeaderboard();
    
    // Start continuous timer updates when race is running
    if (state.currentRace && state.currentRace.status === "running" && state.currentRace.raceMode !== "finish" && state.raceStartTime && state.raceEndTime) {
        if (!timerInterval) {
            timerInterval = setInterval(() => {
                updateTimer();
            }, 100);
        }
    } else {
        // Stop timer if no race
        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
    }
});

function updateTimer() {
    if (state.currentRace && state.currentRace.status === "running" && state.currentRace.raceMode !== "finish" && state.raceStartTime && state.raceEndTime) {
        const remaining = Math.max(0, state.raceEndTime - Date.now());
        const seconds = Math.floor(remaining / 1000);
        const minutes = Math.floor(seconds / 60);
        const secs = seconds % 60;
        document.getElementById("timer").textContent =
            `${minutes}:${secs.toString().padStart(2, "0")}`;
        return;
    }

    document.getElementById("timer").textContent = "00:00";
}

// Helper to make the leaderboard full-screen for TV displays
function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
    } else {
        document.exitFullscreen();
    }
}

// Converts milliseconds (e.g., 60000) into a readable string (e.g., "60.00s")
function formatTime(ms) {
    const seconds = (ms / 1000).toFixed(2);
    return seconds + "s";
}

function renderLeaderboard() {
    // Check if we have received state yet
    if (!state.raceSessions) {
        document.getElementById("tbody").innerHTML = '<tr><td colspan="5" class="no-race">Loading...</td></tr>';
        return;
    }
    
    // 1. UPDATE TIMER
    updateTimer();

    // 2. UPDATE FLAG VISUALS (Green/Yellow/Red/Checkered)
    const flagMap = {
        safe: ["🟢 SAFE", "flag-safe"],
        hazard: ["🟡 HAZARD", "flag-hazard"],
        danger: ["🔴 DANGER", "flag-danger"],
        finish: ["🏁 FINISHED", "flag-finish"],
    };
    const [flagText, flagClass] = state.currentRace
        ? flagMap[state.currentRace.raceMode] || ["UNKNOWN", ""]
        : ["WAITING FOR RACE", ""];

    const flagStatus = document.getElementById("flagStatus");
    flagStatus.textContent = flagText;
    flagStatus.className = "flag-status " + flagClass;

    // 3. BUILD THE TABLE ROWS
    const currentSession = state.currentRace;
    let tbody = `<tr><td colspan="5" class="no-race">No active race</td></tr>`;

    // Only process rankings if there is an active session happening
    if (currentSession) {
        const drivers = currentSession.drivers
            .map((driver) => {
                // Get this specific car's lap times and lap count
                const times = state.lapTimes[driver.carNumber] || [];
                const fastest = times.length > 0 ? Math.min(...times) : Infinity;
                const laps = state.sessionLaps[driver.carNumber] || 0;

                return {
                    ...driver,
                    fastest,
                    laps,
                    fastestStr: fastest !== Infinity ? formatTime(fastest) : "N/A",
                };
            })
            // Sort drivers: fastest time at the top, N/A times at the bottom
            .sort((a, b) => {
                if (a.fastest === Infinity) return 1;
                if (b.fastest === Infinity) return -1;
                return a.fastest - b.fastest;
            });

        // Convert the sorted driver list into HTML table rows
        tbody = drivers
            .map(
                (driver, idx) => `
              <tr>
                  <td class="position">${idx + 1}</td>
                  <td class="car-number">#${driver.carNumber}</td>
                  <td>${driver.name}</td>
                  <td>${driver.laps}</td>
                  <td>${driver.fastestStr}</td>
              </tr>
          `,
            )
            .join("");
    }

    // Inject the final list into the table body
    document.getElementById("tbody").innerHTML = tbody;
}

// Initial call to set up the board on load
renderLeaderboard();
