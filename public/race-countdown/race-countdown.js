// connect to Socket.IO
const socket = io();

let currentRace = null;
let raceEndTime = null;
let timerInterval = null;

// request initial race data when connected
socket.on('connect', () => {
    socket.emit('raceData:request');
});

// receive state updates (authoritative time source)
socket.on('state-update', (state) => {
    currentRace = state.currentRace;
    raceEndTime = state.raceEndTime;
    
    // start timer if race is running
    if (currentRace && currentRace.status === 'running' && currentRace.raceMode !== 'finish' && raceEndTime) {
        startTimer();
    } else {
        stopTimer();
    }
    
    updateDisplay();
});

// receive race data (for initial load)
socket.on('raceData:response', (data) => {
    currentRace = data.currentRace;
    updateDisplay();
});

// listen for race started
socket.on('race:started', (data) => {
    
    currentRace = data.race;
    updateDisplay();
});

// listen for mode changes
socket.on('race:modeChanged', (data) => {
    currentRace = data.race;
    
    // stop timer when race finishes
    if (currentRace.raceMode === 'finish') {
        stopTimer();
        document.getElementById('timer').textContent = '00:00';
    }
    
    updateDisplay();
});

// listen for race ended
socket.on('race:ended', (data) => {
    currentRace = null;
    raceEndTime = null;
    stopTimer();
    updateDisplay();
});

function startTimer() {
    // clear any existing timer
    if (timerInterval) {
        clearInterval(timerInterval);
    }
    
    // update display immediately
    updateTimerDisplay();
    
    // then update every 100ms for smooth countdown
    timerInterval = setInterval(() => {
        updateTimerDisplay();
    }, 100);
}

function updateTimerDisplay() {
    if (!raceEndTime) {
        document.getElementById('timer').textContent = '00:00';
        return;
    }
    
    const remaining = raceEndTime - Date.now();
    
    if (remaining <= 0) {
        document.getElementById('timer').textContent = '00:00';
        return;
    }
    
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    
    let minutesStr = minutes.toString();
    if (minutes < 10) {
        minutesStr = '0' + minutes;
    }
    
    let secondsStr = seconds.toString();
    if (seconds < 10) {
        secondsStr = '0' + seconds;
    }
    
    document.getElementById('timer').textContent = `${minutesStr}:${secondsStr}`;
}

function stopTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

function updateDisplay() {
    const title = document.getElementById('race-title');
    const timer = document.getElementById('timer');
    const modeDiv = document.getElementById('race-mode');
    
    if (!currentRace) {
        title.textContent = 'Waiting for Race';
        timer.textContent = '00:00';
        modeDiv.textContent = 'No Active Race';
        modeDiv.className = '';
        return;
    }
    
    title.textContent = `Race #${currentRace.id}`;
    
    // update mode display with capitalization
    const modeText = currentRace.raceMode.charAt(0).toUpperCase() + currentRace.raceMode.slice(1);
    modeDiv.textContent = modeText;
    modeDiv.className = currentRace.raceMode;
}
