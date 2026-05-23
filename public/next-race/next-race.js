// Connect to the server for real-time updates
const socket = io();
// Store for the current race data (sessions, status, timings)
let state = {};

// When the server sends new data, update the local state and refresh the UI
socket.on("state-update", (newState) => {
    state = newState;
    renderNextRace();
});

// Helper to make the display fill the entire screen (useful for kiosks)
function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
    } else {
        document.exitFullscreen();
    }
}

// Main function to display who is racing in the upcoming session
function renderNextRace() {
    // Check if we have received state yet
    if (!state.raceSessions) {
        document.getElementById("message").textContent = "Coming up next...";
        document.getElementById("driversList").innerHTML = '<div class="no-race">Loading...</div>';
        return;
    }

    const nextSession = state.nextRace || null;

    let html = "";

    // Scenario 1: No more races are left in the schedule
    if (!nextSession) {
        html = '<div class="no-race">No more races scheduled</div>';
        document.getElementById("message").textContent = "Coming up next...";
    }
    // Scenario 2: There is a session coming up
    else {
        // Create a list of cards showing each driver's name and car number
        html = nextSession.drivers.length
            ? nextSession.drivers
                  .sort((a, b) => a.carNumber - b.carNumber)
                  .map(
                      (driver) => `
              <div class="driver-card">
                  <span class="driver-name">${driver.name}</span>
                  <span class="car-number">Car #${driver.carNumber}</span>
              </div>
          `,
                  )
                  .join("")
            : '<div class="no-race">No drivers added yet</div>';

        // proceed to paddock fix
        if (state.currentRace && state.currentRace.status === "finished") {
            
            document.getElementById("message").textContent =
                "Next race - Proceed to paddock!";

        } else if (!state.currentRace && nextSession) {
            
            document.getElementById("message").textContent =
                "Your race is next - Proceed to paddock!";
                
        } else {
            
            document.getElementById("message").textContent =
                "Coming up next...";
        }
    }

    // Inject the generated HTML into the page container
    document.getElementById("driversList").innerHTML = html;
}

// Run the function immediately on load to handle the initial empty state
renderNextRace();
