class GameState:
    def __init__(self, is_simulation=False, difficulty='hard', grid_size=4, ships=None):
        if ships is None:
            ships = [1]
            
        self.grid_size = grid_size
        self.ships = ships
        self.total_ship_cells = sum(ships)
        
        self.is_active = True
        self.is_simulation = is_simulation
        self.sim_turn_count = 0
        self.difficulty = difficulty
        
        self.player_hits = 0
        self.ai_hits = 0
        self.turn = 'ai' if is_simulation else 'player'
        
        self.ship_layout = [[0 for _ in range(grid_size)] for _ in range(grid_size)]
        self.player_board = [[0 for _ in range(grid_size)] for _ in range(grid_size)]
        self.ai_board = [[0 for _ in range(grid_size)] for _ in range(grid_size)]
        
        self.ai_current_pos = {"r": 0, "c": 0}
        self.ai_current_path = []
        self.ai_hunt_queue = None
        self.ai_target_queue = []
        self.ai_move_history = []
