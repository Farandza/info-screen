// Initialize the real-time connection to the server
const socket = io();
// Create a local store for the current race data
let state = {};

// When the server sends a "state-update", save it and refresh the screen
socket.on("state-update", (newState) => {
    state = newState;
    updateFlag();
});

// Helper function to enter or exit browser fullscreen mode
function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
    } else {
        document.exitFullscreen();
    }
}

// The main logic for updating the visual "flag" on the screen
function updateFlag() {
    const display = document.getElementById("flagDisplay");
    const textOverlay = document.getElementById("textOverlay");

    const currentRace = state.currentRace;

    if (!currentRace) {
        display.className = "flag-display danger";
        textOverlay.textContent = "WAITING";
        return;
    }

    // Map race modes (safe, hazard, etc.) to specific CSS classes for colors
    const modeMap = {
        safe: "safe",
        hazard: "hazard",
        danger: "danger",
        finish: "finish",
    };
    const modeClass = modeMap[currentRace.raceMode] || "danger";

    // Map race modes to the actual text shown to the user
    const textMap = {
        safe: "GO",
        hazard: "CAUTION",
        danger: "STOP",
        finish: "FINISHED",
    };
    const text = textMap[currentRace.raceMode] || "WAITING";

    // Apply the color class and update the text on the page
    display.className = `flag-display ${modeClass}`;
    textOverlay.textContent = text;
}

// Run once on page load to set the initial visual state
updateFlag();
