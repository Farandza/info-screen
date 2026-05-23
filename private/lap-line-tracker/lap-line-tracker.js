// Socket.IO Connection
const socket = io();

// DOM Elements
const connectionStatus = document.getElementById('connection-status');
const raceStatus = document.getElementById('race-status');
const noRaceMessage = document.getElementById('no-race-message');
const raceEndedMessage = document.getElementById('race-ended-message');
const lapButtonsContainer = document.getElementById('lap-buttons-container');

// State
let currentRace = null;
let isRaceActive = false;

// Socket.IO Event Handlers
socket.on('connect', () => {
    console.log('Connected to server');
    connectionStatus.textContent = 'Connected';
    connectionStatus.className = 'status connected';
    
    // Request current race data
    socket.emit('race:getCurrent');
});

socket.on('disconnect', () => {
    console.log('Disconnected from server');
    connectionStatus.textContent = 'Disconnected';
    connectionStatus.className = 'status disconnected';
});

socket.on('race:current', (race) => {
    console.log('Received current race:', race);
    currentRace = race;
    updateUI();
});

socket.on('race:started', (data) => {
    console.log('Race started:', data);
    currentRace = data.race;
    isRaceActive = true;
    updateUI();
});

socket.on('race:updated', (race) => {
    console.log('Race updated:', race);
    currentRace = race;
    updateUI();
});

socket.on('race:modeChanged', (data) => {
    console.log('Race mode changed:', data);
    if (currentRace && data.race) {
        currentRace.raceMode = data.race.raceMode;
        updateUI();
    }
});

socket.on('race:ended', (data) => {
    console.log('Race ended:', data);
    isRaceActive = false;
    currentRace = data.race;
    updateUI();
});

socket.on('lap:recorded', (data) => {
    console.log('Lap recorded:', data);
    // Update the specific car's lap count
    if (currentRace && currentRace.cars) {
        const car = currentRace.cars.find(c => c.carNumber === data.carNumber);
        if (car) {
            car.currentLap = data.currentLap;
            car.fastestLap = data.fastestLap;
            updateUI();
        }
    }
});

socket.on('error', (error) => {
    console.error('Socket error:', error);
    alert(`Error: ${error.message || error}`);
});

// UI Functions
function updateUI() {
    if (!currentRace || currentRace.status !== 'running') {
        showNoRaceMessage();
        return;
    }

    if (currentRace.status === 'finished' || currentRace.raceMode === 'finish') {
        showRaceEndedMessage();
        return;
    }

    showLapButtons();
}

function showNoRaceMessage() {
    noRaceMessage.style.display = 'block';
    raceEndedMessage.style.display = 'none';
    lapButtonsContainer.style.display = 'none';
    
    raceStatus.textContent = 'No Active Race';
    raceStatus.className = 'race-status';
}

function showRaceEndedMessage() {
    noRaceMessage.style.display = 'none';
    raceEndedMessage.style.display = 'block';
    lapButtonsContainer.style.display = 'none';
    
    raceStatus.textContent = 'Race Ended';
    raceStatus.className = 'race-status ended';
}

function showLapButtons() {
    noRaceMessage.style.display = 'none';
    raceEndedMessage.style.display = 'none';
    lapButtonsContainer.style.display = 'grid';
    
    raceStatus.textContent = `Race #${currentRace.id} - Active`;
    raceStatus.className = 'race-status active';
    
    renderLapButtons();
}

function renderLapButtons() {
    if (!currentRace || !currentRace.cars) {
        return;
    }

    lapButtonsContainer.innerHTML = '';
    
    currentRace.cars.forEach(car => {
        const button = createLapButton(car);
        lapButtonsContainer.appendChild(button);
    });
}

function createLapButton(car) {
    const button = document.createElement('button');
    button.className = 'lap-button';
    button.id = `lap-btn-${car.carNumber}`;
    
    // Disable button if race is finished or in finish mode
    const isDisabled = currentRace.status === 'finished' || currentRace.raceMode === 'finish';
    button.disabled = isDisabled;
    
    button.innerHTML = `
        <div class="car-label">CAR</div>
        <div class="car-number">${car.carNumber}</div>
        <div class="driver-name">${car.driverName}</div>
        <div class="lap-count">Lap ${car.currentLap || 0}</div>
    `;
    
    button.addEventListener('click', () => {
        if (!isDisabled) {
            recordLap(car.carNumber);
        }
    });
    
    return button;
}

function recordLap(carNumber) {
    // Don't record if race is finished or in finish mode
    if (!currentRace || currentRace.status === 'finished' || currentRace.raceMode === 'finish') {
        return;
    }
    
    console.log('Recording lap for car:', carNumber);
    
    // Visual feedback and prevent double-clicks
    const button = document.getElementById(`lap-btn-${carNumber}`);
    if (button) {
        // Prevent double-clicks by checking if already disabled
        if (button.disabled) {
            return;
        }
        
        button.style.transform = 'scale(0.95)';
        button.disabled = true; // Temporarily disable
        
        setTimeout(() => {
            button.style.transform = '';
            button.disabled = false;
        }, 500); // Re-enable after 500ms
    }
    
    socket.emit('lap:record', {
        raceId: currentRace.id,
        carNumber: carNumber
    });
}

// Initialize
console.log('Lap Line Tracker interface loaded');
