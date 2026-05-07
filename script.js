const targetGridEl = document.getElementById('targetGrid');
const defenseGridEl = document.getElementById('defenseGrid');
const deployBtn = document.getElementById('deployBtn');
const revealBtn = document.getElementById('revealBtn');
const gameStatus = document.getElementById('gameStatus');
const playerScoreEl = document.getElementById('playerScore');
const aiScoreEl = document.getElementById('aiScore');
const difficultySelect = document.getElementById('difficultySelect');
const bootSequence = document.getElementById('bootSequence');

// Boot Sequence Logic
window.addEventListener('load', () => {
    setTimeout(() => {
        if (bootSequence) bootSequence.classList.add('hidden');
    }, 2800);
});

const analyticsData = {
    hard: { games: 0, turns: 0 },
    medium: { games: 0, turns: 0 },
    easy: { games: 0, turns: 0 }
};

// Modal Elements
const explanationModal = document.getElementById('explanationModal');
const modalTitle = document.getElementById('modalTitle');
const modalDescription = document.getElementById('modalDescription');
const aiTraceLog = document.getElementById('aiTraceLog');
const closeModalBtn = document.getElementById('closeModalBtn');

const GRID_SIZE = 4;
const SHIPS = [1]; // Sub(1)
const TOTAL_SHIP_CELLS = SHIPS.reduce((a, b) => a + b, 0);

closeModalBtn.addEventListener('click', () => {
    explanationModal.classList.add('hidden');
});

// ==========================================
// AI AGENT 1: Fleet Generator AI
// Uses Constraint Satisfaction to place ships
// ==========================================
const FleetGeneratorAI = {
    generateRandomLayout: function() {
        let layout = Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(0));
        
        for (const shipSize of SHIPS) {
            let placed = false;
            while (!placed) {
                const isHorizontal = Math.random() > 0.5;
                const r = Math.floor(Math.random() * GRID_SIZE);
                const c = Math.floor(Math.random() * GRID_SIZE);

                if (this.canPlaceShip(layout, r, c, shipSize, isHorizontal)) {
                    for (let i = 0; i < shipSize; i++) {
                        if (isHorizontal) layout[r][c + i] = 1;
                        else layout[r + i][c] = 1;
                    }
                    placed = true;
                }
            }
        }
        return layout;
    },

    generateAdversarialGrid: function() {
        let bestLayout = null;
        let lowestMaxProb = Infinity;

        // Baseline probability map of an empty board
        let emptyGameState = { aiBoard: Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(0)) };
        let probMap = OpponentAI.calculateProbabilityMap(emptyGameState);

        for (let i = 0; i < 50; i++) {
            let layout = this.generateRandomLayout();
            let score = 0;
            for(let r=0; r<GRID_SIZE; r++){
                for(let c=0; c<GRID_SIZE; c++){
                    if (layout[r][c] === 1) score += probMap[r][c];
                }
            }
            if (score < lowestMaxProb) {
                lowestMaxProb = score;
                bestLayout = layout;
            }
        }
        return bestLayout;
    },

    generateIdenticalGrids: function(isAdversarial = false) {
        if (isAdversarial) return this.generateAdversarialGrid();
        return this.generateRandomLayout();
    },

    canPlaceShip: function(layout, r, c, size, isHorizontal) {
        if (isHorizontal) {
            if (c + size > GRID_SIZE) return false;
            for (let i = 0; i < size; i++) {
                if (layout[r][c + i] === 1) return false;
            }
        } else {
            if (r + size > GRID_SIZE) return false;
            for (let i = 0; i < size; i++) {
                if (layout[r + i][c] === 1) return false;
            }
        }
        return true;
    }
};

// ==========================================
// AI AGENT 2: Opponent AI
// Logic scales by difficulty
// ==========================================
const OpponentAI = {
    aStarSearch: function(startPos, targetPos) {
        let openSet = [{r: startPos.r, c: startPos.c, g: 0, h: 0, f: 0, parent: null}];
        let closedSet = [];

        while (openSet.length > 0) {
            openSet.sort((a, b) => a.f - b.f);
            let current = openSet.shift();

            if (current.r === targetPos.r && current.c === targetPos.c) {
                let path = [];
                let curr = current;
                while (curr.parent !== null) {
                    path.unshift({r: curr.r, c: curr.c});
                    curr = curr.parent;
                }
                return path;
            }

            closedSet.push(current);

            const neighbors = [
                {r: current.r - 1, c: current.c},
                {r: current.r + 1, c: current.c},
                {r: current.r, c: current.c - 1},
                {r: current.r, c: current.c + 1}
            ];

            for (let n of neighbors) {
                if (n.r < 0 || n.r >= GRID_SIZE || n.c < 0 || n.c >= GRID_SIZE) continue;
                if (closedSet.find(c => c.r === n.r && c.c === n.c)) continue;

                let g = current.g + 1;
                let h = Math.abs(n.r - targetPos.r) + Math.abs(n.c - targetPos.c); // Manhattan Heuristic
                let f = g + h;

                let existing = openSet.find(o => o.r === n.r && o.c === n.c);
                if (existing && g >= existing.g) continue;

                openSet.push({r: n.r, c: n.c, g, h, f, parent: current});
            }
        }
        return [];
    },

    updatePathToNearestShip: function(gameState) {
        let unhitShips = [];
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                if (gameState.shipLayout[r][c] === 1 && gameState.aiBoard[r][c] === 0) {
                    unhitShips.push({r, c});
                }
            }
        }
        
        if (unhitShips.length === 0) return;

        let nearest = null;
        let minDistance = Infinity;
        for (let ship of unhitShips) {
            let dist = Math.abs(gameState.aiCurrentPos.r - ship.r) + Math.abs(gameState.aiCurrentPos.c - ship.c);
            if (dist < minDistance) {
                minDistance = dist;
                nearest = ship;
            }
        }

        let path = this.aStarSearch(gameState.aiCurrentPos, nearest);
        if (path.length === 0 && minDistance === 0) {
            path = [{r: nearest.r, c: nearest.c}];
        }
        
        gameState.aiCurrentPath = path;
    },

    calculateProbabilityMap: function(gameState) {
        let probMap = Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(0));
        
        for (const shipSize of SHIPS) {
            // Horizontal placements
            for (let r = 0; r < GRID_SIZE; r++) {
                for (let c = 0; c <= GRID_SIZE - shipSize; c++) {
                    let isValid = true;
                    let overlapHits = 0;

                    for (let i = 0; i < shipSize; i++) {
                        if (gameState.aiBoard[r][c + i] === -1) { isValid = false; break; }
                        if (gameState.aiBoard[r][c + i] === 1) { overlapHits++; }
                    }

                    if (isValid) {
                        let weight = 1 + (overlapHits * 10);
                        for (let i = 0; i < shipSize; i++) { probMap[r][c + i] += weight; }
                    }
                }
            }
            // Vertical placements
            for (let c = 0; c < GRID_SIZE; c++) {
                for (let r = 0; r <= GRID_SIZE - shipSize; r++) {
                    let isValid = true;
                    let overlapHits = 0;

                    for (let i = 0; i < shipSize; i++) {
                        if (gameState.aiBoard[r + i][c] === -1) { isValid = false; break; }
                        if (gameState.aiBoard[r + i][c] === 1) { overlapHits++; }
                    }

                    if (isValid) {
                        let weight = 1 + (overlapHits * 10);
                        for (let i = 0; i < shipSize; i++) { probMap[r + i][c] += weight; }
                    }
                }
            }
        }
        return probMap;
    },

    takeTurn: function(gameState, onHit, onMiss) {
        let target = null;
        let algorithmName = '';

        if (gameState.difficulty === 'hard') {
            algorithmName = 'Monte Carlo Search';
            let probMap = this.calculateProbabilityMap(gameState);
            let maxProb = 0;
            let bestCells = [];

            for (let r = 0; r < GRID_SIZE; r++) {
                for (let c = 0; c < GRID_SIZE; c++) {
                    if (gameState.aiBoard[r][c] === 0 && probMap[r][c] > maxProb) {
                        maxProb = probMap[r][c];
                    }
                }
            }

            for (let r = 0; r < GRID_SIZE; r++) {
                for (let c = 0; c < GRID_SIZE; c++) {
                    const cellEl = defenseGridEl.children[r * GRID_SIZE + c];
                    
                    if (gameState.aiBoard[r][c] === 0) {
                        if (probMap[r][c] === maxProb && maxProb > 0) {
                            bestCells.push({r, c});
                        }
                    }
                }
            }
            
            if (bestCells.length > 0) {
                target = bestCells[Math.floor(Math.random() * bestCells.length)];
            }
        } else if (gameState.difficulty === 'medium') {
            algorithmName = 'Hunt & Target Heuristic';
            if (!gameState.aiHuntQueue) {
                // Initialize checkerboard-like queue
                let queue = [];
                for (let r=0; r<GRID_SIZE; r++) for (let c=0; c<GRID_SIZE; c++) queue.push({r,c});
                gameState.aiHuntQueue = queue.sort(() => Math.random() - 0.5);
            }
            
            if (gameState.aiTargetQueue && gameState.aiTargetQueue.length > 0) {
                target = gameState.aiTargetQueue.shift();
                while(target && gameState.aiBoard[target.r][target.c] !== 0) {
                    target = gameState.aiTargetQueue.shift();
                }
            }
            
            if (!target) {
                target = gameState.aiHuntQueue.shift();
                while(target && gameState.aiBoard[target.r][target.c] !== 0) {
                    target = gameState.aiHuntQueue.shift();
                }
            }
        } else if (gameState.difficulty === 'easy') {
            algorithmName = 'Random Search';
            let unhit = [];
            for (let r=0; r<GRID_SIZE; r++) for (let c=0; c<GRID_SIZE; c++) {
                if (gameState.aiBoard[r][c] === 0) unhit.push({r,c});
            }
            if (unhit.length > 0) {
                target = unhit[Math.floor(Math.random() * unhit.length)];
            }
        }

        // Safety fallback if algorithm queues fail
        if (!target) {
            for(let r=0; r<GRID_SIZE; r++){
                for(let c=0; c<GRID_SIZE; c++){
                    if(gameState.aiBoard[r][c] === 0) {
                        target = {r, c};
                        gameState.aiCurrentPos = target;
                        break;
                    }
                }
            }
        }

        if(!target) return;

        const isHit = gameState.shipLayout[target.r][target.c] === 1;
        gameState.aiBoard[target.r][target.c] = isHit ? 1 : -1;

        // Log the move for the trace explanation
        gameState.aiMoveHistory.push({
            r: target.r, 
            c: target.c, 
            isHit: isHit,
            algorithm: algorithmName
        });

        if (isHit) {
            if (gameState.difficulty === 'medium') {
                if (!gameState.aiTargetQueue) gameState.aiTargetQueue = [];
                const adjacent = [
                    {r: target.r-1, c: target.c}, {r: target.r+1, c: target.c},
                    {r: target.r, c: target.c-1}, {r: target.r, c: target.c+1}
                ];
                adjacent.forEach(cell => {
                    if (cell.r >= 0 && cell.r < GRID_SIZE && cell.c >= 0 && cell.c < GRID_SIZE && gameState.aiBoard[cell.r][cell.c] === 0) {
                        gameState.aiTargetQueue.push(cell);
                    }
                });
            }
            onHit(target);
        } else {
            onMiss(target);
        }
    }
};

// ==========================================
// GAME STATE & LOOP
// ==========================================

let gameState = {
    isActive: false,
    isSimulation: false,
    simTurnCount: 0,
    difficulty: 'hard',
    playerHits: 0,
    aiHits: 0,
    turn: 'player',
    shipLayout: [],
    playerBoard: [],
    aiBoard: [],
    aiCurrentPos: {r: 0, c: 0},
    aiCurrentPath: [],
    aiHuntQueue: null,
    aiTargetQueue: [],
    aiMoveHistory: []
};

function initBoards() {
    targetGridEl.innerHTML = '';
    defenseGridEl.innerHTML = '';
    
    for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
            const tCell = document.createElement('div');
            tCell.classList.add('cell');
            tCell.dataset.row = r;
            tCell.dataset.col = c;
            tCell.addEventListener('click', handlePlayerMove);
            targetGridEl.appendChild(tCell);

            const dCell = document.createElement('div');
            dCell.classList.add('cell');
            dCell.dataset.row = r;
            dCell.dataset.col = c;
            dCell.style.backgroundColor = '';
            dCell.style.boxShadow = '';
            defenseGridEl.appendChild(dCell);
        }
    }
}

function startGame() {
    initBoards();
    let identicalFleet = FleetGeneratorAI.generateIdenticalGrids(false);
    const diff = difficultySelect.value;
    
    gameState = {
        isActive: true,
        difficulty: diff,
        playerHits: 0,
        aiHits: 0,
        turn: 'player',
        shipLayout: identicalFleet,
        playerBoard: Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(0)),
        aiBoard: Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(0)),
        aiCurrentPos: {r: 0, c: 0},
        aiCurrentPath: [],
        aiHuntQueue: null,
        aiTargetQueue: [],
        aiMoveHistory: []
    };
    
    playerScoreEl.textContent = '0';
    aiScoreEl.textContent = '0';
    
    gameStatus.textContent = 'Your turn! Fire at the Target Grid.';
    gameStatus.style.color = 'var(--text-color)';
    revealBtn.disabled = false;
    deployBtn.textContent = 'Restart Game';
    targetGridEl.style.pointerEvents = 'auto';
}

function handlePlayerMove(e) {
    if (!gameState.isActive || gameState.turn !== 'player') return;

    const r = parseInt(e.target.dataset.row);
    const c = parseInt(e.target.dataset.col);

    if (gameState.playerBoard[r][c] !== 0) return;

    const isHit = gameState.shipLayout[r][c] === 1;
    gameState.playerBoard[r][c] = isHit ? 1 : -1;
    
    e.target.classList.add(isHit ? 'hit' : 'miss');

    if (isHit) {
        if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
        gameState.playerHits++;
        playerScoreEl.textContent = gameState.playerHits;
        gameStatus.textContent = 'Direct Hit! Your turn again.';
        updateTensionBackground();
        if (checkWinCondition()) return;
    } else {
        if (navigator.vibrate) navigator.vibrate([40]);
        gameStatus.textContent = `Miss. Opponent AI (${gameState.difficulty}) is calculating...`;
        gameState.turn = 'ai';
        setTimeout(triggerAITurn, 800);
    }
}

function triggerAITurn() {
    if (!gameState.isActive) return;

    // AI #2 takes its turn
    OpponentAI.takeTurn(
        gameState,
        (target) => {
            // On Hit
            if (navigator.vibrate) navigator.vibrate([150, 50, 150]);
            const cellEl = defenseGridEl.children[target.r * GRID_SIZE + target.c];
            cellEl.classList.add('hit');
            gameState.aiHits++;
            aiScoreEl.textContent = gameState.aiHits;
            gameStatus.textContent = `Opponent AI found a ship! It fires again...`;
            updateTensionBackground();
            
            if (checkWinCondition()) return;
            setTimeout(triggerAITurn, 800);
        },
        (target) => {
            // On Miss
            if (navigator.vibrate) navigator.vibrate([40]);
            const cellEl = defenseGridEl.children[target.r * GRID_SIZE + target.c];
            cellEl.classList.add('miss');
            gameStatus.textContent = `Opponent AI missed! Your turn!`;
            gameState.turn = 'player';
        }
    );
}


function showExplanationModal() {
    aiTraceLog.innerHTML = '';

    if (gameState.difficulty === 'hard') {
        modalTitle.textContent = "Monte Carlo Victory!";
        modalDescription.textContent = "The Opponent AI used Probability Density Search (Monte Carlo simulation). It did NOT know the board pattern. Instead, it mathematically simulated all valid ship placements every turn to generate a heat map, firing at the highest probability cell! Trace:";
    } else if (gameState.difficulty === 'medium') {
        modalTitle.textContent = "Heuristic Victory!";
        modalDescription.textContent = "The Opponent AI used a Hunt & Target strategy, searching broadly and then targeting adjacent cells. Here is its move history:";
    } else {
        modalTitle.textContent = "Lucky Victory!";
        modalDescription.textContent = "The Opponent AI guessed completely randomly without any intelligence algorithm, but it somehow beat you! Here is its move history:";
    }

    gameState.aiMoveHistory.forEach((move, index) => {
        const li = document.createElement('li');
        li.className = move.isHit ? 'trace-hit' : 'trace-miss';
        li.textContent = `Step ${index + 1}: ${move.algorithm} to (${move.r}, ${move.c}) -> ${move.isHit ? 'HIT!' : 'Miss'}`;
        aiTraceLog.appendChild(li);
    });

    explanationModal.classList.remove('hidden');
    triggerGlitch();
}

function showPlayerWinModal() {
    aiTraceLog.innerHTML = '';
    modalTitle.textContent = "You Win!";
    modalTitle.style.color = "var(--ship)";
    modalDescription.textContent = "Congratulations! You successfully outsmarted the AI and sunk the ship first.";
    explanationModal.classList.remove('hidden');
    triggerConfetti();
}

function triggerConfetti() {
    const colors = ['#8b5cf6', '#3b82f6', '#10b981', '#facc15', '#ff2a5f'];
    for (let i = 0; i < 100; i++) {
        const confetti = document.createElement('div');
        confetti.classList.add('confetti');
        confetti.style.left = Math.random() * 100 + 'vw';
        confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        confetti.style.animationDuration = (Math.random() * 3 + 2) + 's';
        confetti.style.animationDelay = Math.random() * 0.5 + 's';
        document.body.appendChild(confetti);
        
        setTimeout(() => confetti.remove(), 5000);
    }
}

function triggerGlitch() {
    document.body.classList.add('glitch-effect');
    setTimeout(() => {
        document.body.classList.remove('glitch-effect');
    }, 1000);
}

function checkWinCondition() {
    if (gameState.playerHits === TOTAL_SHIP_CELLS) {
        gameState.isActive = false;
        gameStatus.textContent = 'You Win! You sunk all ships first!';
        gameStatus.style.color = 'var(--ship)';
        revealShips();
        updateAnalytics();
        setTimeout(showPlayerWinModal, 500);
        return true;
    }
    if (gameState.aiHits === TOTAL_SHIP_CELLS) {
        gameState.isActive = false;
        gameStatus.textContent = `Opponent AI (${gameState.difficulty}) Wins!`;
        gameStatus.style.color = 'var(--hit)';
        revealShips();
        updateAnalytics();
        showExplanationModal();
        return true;
    }
    return false;
}

function revealShips() {
    if (!gameState.shipLayout || gameState.shipLayout.length === 0) return;

    for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
            if (gameState.shipLayout[r][c] === 1) {
                if (gameState.playerBoard[r][c] === 0) {
                    targetGridEl.children[r * GRID_SIZE + c].classList.add('ship-reveal');
                }
                if (gameState.aiBoard[r][c] === 0) {
                    defenseGridEl.children[r * GRID_SIZE + c].classList.add('ship-reveal');
                }
            }
        }
    }
    revealBtn.disabled = true;
}

function updateAnalytics() {
    const diff = gameState.difficulty;
    if (analyticsData[diff]) {
        analyticsData[diff].games++;
        
        // Count player turns by checking the board
        let playerTurns = 0;
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                if (gameState.playerBoard[r][c] !== 0) playerTurns++;
            }
        }
        
        // Total turns in the game
        const totalTurns = playerTurns + gameState.aiMoveHistory.length;
        analyticsData[diff].turns += totalTurns;
        
        document.getElementById(`stat-${diff}-games`).textContent = analyticsData[diff].games;
        document.getElementById(`stat-${diff}-avg`).textContent = (analyticsData[diff].turns / analyticsData[diff].games).toFixed(1);
    }
}

function updateTensionBackground() {
    document.body.classList.remove('bg-tension-high', 'bg-player-winning');
    if (gameState.aiHits > gameState.playerHits) {
        document.body.classList.add('bg-tension-high');
    } else if (gameState.playerHits > gameState.aiHits) {
        document.body.classList.add('bg-player-winning');
    }
}

deployBtn.addEventListener('click', () => startGame());

revealBtn.addEventListener('click', revealShips);

initBoards();
