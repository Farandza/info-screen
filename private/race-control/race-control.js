// connect to Socket.IO
const socket = io();

let currentRace = null;
let nextRace = null;

// request initial race data when connected
socket.on('connect', () => {
    socket.emit('raceData:request');
});

// receive race data
socket.on('raceData:response', (data) => {
    currentRace = data.currentRace;
    nextRace = data.nextRace;
    updateUI();
});

// listen for race created
socket.on('race:created', (data) => {
    socket.emit('raceData:request');
});

// listen for driver changes
socket.on('driver:added', (data) => {
    socket.emit('raceData:request');
});

socket.on('driver:removed', (data) => {
    socket.emit('raceData:request');
});

socket.on('race:removed', (data) => {
    socket.emit('raceData:request');
});

// listen for race broadcasts
socket.on('race:started', (data) => {
    currentRace = data.race;
    nextRace = data.nextRace;
    updateUI();
    showStatus('Race started!', 'success');
});

socket.on('race:modeChanged', (data) => {
    currentRace = data.race;
    updateUI();
    showStatus(`Mode changed to ${data.race.raceMode}`, 'success');
});

socket.on('race:ended', (data) => {
    currentRace = null;
    nextRace = data.nextRace;
    updateUI();
    showStatus('Race ended!', 'success');
});

socket.on('error', (data) => {
    showStatus(data.error, 'error');
});

// update the UI based on current state
function updateUI() {
    updateCurrentRaceDisplay();
    updateNextRaceDisplay();
    updateButtonStates();
}

function updateCurrentRaceDisplay() {
    const div = document.getElementById('current-race-info');
    
    if (!currentRace) {
        div.innerHTML = '<p>No race running</p>';
        return;
    }

    let html = `<p><strong>Race #${currentRace.id}</strong></p>`;
    html += `<p>Status: ${currentRace.status}</p>`;
    html += `<p>Mode: ${currentRace.raceMode}</p>`;
    html += '<p><strong>Drivers:</strong></p><ul>';
    
    const sortedDrivers = currentRace.drivers.sort((a, b) => a.carNumber - b.carNumber);
    for (let i = 0; i < sortedDrivers.length; i++) {
        html += `<li>Car ${sortedDrivers[i].carNumber}: ${sortedDrivers[i].name}</li>`;
    }
    
    html += '</ul>';
    div.innerHTML = html;
}

function updateNextRaceDisplay() {
    const div = document.getElementById('next-race-info');
    
    if (!nextRace) {
        div.innerHTML = '<p>No race queued</p>';
        return;
    }

    let html = `<p><strong>Race #${nextRace.id}</strong></p>`;
    html += '<p><strong>Drivers:</strong></p><ul>';
    
    const sortedDrivers = nextRace.drivers.sort((a, b) => a.carNumber - b.carNumber);
    for (let i = 0; i < sortedDrivers.length; i++) {
        html += `<li>Car ${sortedDrivers[i].carNumber}: ${sortedDrivers[i].name}</li>`;
    }
    
    html += '</ul>';
    div.innerHTML = html;
}

function updateButtonStates() {
    const startBtn = document.getElementById('start-btn');
    const safeBtn = document.getElementById('mode-safe-btn');
    const hazardBtn = document.getElementById('mode-hazard-btn');
    const dangerBtn = document.getElementById('mode-danger-btn');
    const finishBtn = document.getElementById('mode-finish-btn');
    const endBtn = document.getElementById('end-btn');

    // start button: enabled when nextRace exists and no currentRace
    startBtn.disabled = !(nextRace && !currentRace);

    // mode buttons: enabled when race is running and not in finish mode
    const modeEnabled = currentRace && currentRace.status === 'running' && currentRace.raceMode !== 'finish';
    safeBtn.disabled = !modeEnabled;
    hazardBtn.disabled = !modeEnabled;
    dangerBtn.disabled = !modeEnabled;
    finishBtn.disabled = !modeEnabled;

    // end button: enabled when race is in finish mode
    endBtn.disabled = !(currentRace && currentRace.raceMode === 'finish');
}

let statusTimeout = null; // store timeout ID

function showStatus(message, type) {
    const statusDiv = document.getElementById('status-message');
    
    // clear any existing timeout
    if (statusTimeout) {
        clearTimeout(statusTimeout);
    }
    
    statusDiv.textContent = message;
    statusDiv.className = type;
    statusDiv.style.display = 'block';

    // set new timeout and store its ID
    statusTimeout = setTimeout(() => {
        statusDiv.style.display = 'none';
        statusTimeout = null;
    }, 3000);
}

// button event listeners
document.getElementById('start-btn').addEventListener('click', () => {
    socket.emit('race:start');
});

document.getElementById('mode-safe-btn').addEventListener('click', () => {
    socket.emit('race:changeMode', { mode: 'safe' });
});

document.getElementById('mode-hazard-btn').addEventListener('click', () => {
    socket.emit('race:changeMode', { mode: 'hazard' });
});

document.getElementById('mode-danger-btn').addEventListener('click', () => {
    socket.emit('race:changeMode', { mode: 'danger' });
});

document.getElementById('mode-finish-btn').addEventListener('click', () => {
    socket.emit('race:changeMode', { mode: 'finish' });
});

document.getElementById('end-btn').addEventListener('click', () => {
    socket.emit('race:end');
});