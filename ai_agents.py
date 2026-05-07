import random
import math
from game_state import GameState

class FleetGeneratorAI:
    @staticmethod
    def generate_random_layout(grid_size, ships):
        layout = [[0 for _ in range(grid_size)] for _ in range(grid_size)]
        
        for ship_size in ships:
            placed = False
            while not placed:
                is_horizontal = random.random() > 0.5
                r = random.randint(0, grid_size - 1)
                c = random.randint(0, grid_size - 1)
                
                if FleetGeneratorAI.can_place_ship(layout, r, c, ship_size, is_horizontal, grid_size):
                    for i in range(ship_size):
                        if is_horizontal:
                            layout[r][c + i] = 1
                        else:
                            layout[r + i][c] = 1
                    placed = True
        return layout

    @staticmethod
    def generate_adversarial_grid(grid_size, ships):
        best_layout = None
        lowest_max_prob = float('inf')

        # Empty game state to get baseline probability map
        empty_game_state = GameState(grid_size=grid_size, ships=ships)
        prob_map = OpponentAI.calculate_probability_map(empty_game_state)

        for _ in range(50):
            layout = FleetGeneratorAI.generate_random_layout(grid_size, ships)
            score = 0
            for r in range(grid_size):
                for c in range(grid_size):
                    if layout[r][c] == 1:
                        score += prob_map[r][c]
            
            if score < lowest_max_prob:
                lowest_max_prob = score
                best_layout = layout

        return best_layout

    @staticmethod
    def generate_identical_grids(is_adversarial, grid_size, ships):
        if is_adversarial:
            return FleetGeneratorAI.generate_adversarial_grid(grid_size, ships)
        return FleetGeneratorAI.generate_random_layout(grid_size, ships)

    @staticmethod
    def can_place_ship(layout, r, c, size, is_horizontal, grid_size):
        if is_horizontal:
            if c + size > grid_size:
                return False
            for i in range(size):
                if layout[r][c + i] == 1:
                    return False
        else:
            if r + size > grid_size:
                return False
            for i in range(size):
                if layout[r + i][c] == 1:
                    return False
        return True


class OpponentAI:

    @staticmethod
    def calculate_probability_map(game_state):
        grid_size = game_state.grid_size
        prob_map = [[0 for _ in range(grid_size)] for _ in range(grid_size)]
        
        for ship_size in game_state.ships:
            # Horizontal placements
            for r in range(grid_size):
                for c in range(grid_size - ship_size + 1):
                    is_valid = True
                    overlap_hits = 0

                    for i in range(ship_size):
                        if game_state.ai_board[r][c + i] == -1:
                            is_valid = False
                            break
                        if game_state.ai_board[r][c + i] == 1:
                            overlap_hits += 1

                    if is_valid:
                        weight = 1 + (overlap_hits * 10)
                        for i in range(ship_size):
                            prob_map[r][c + i] += weight

            # Vertical placements
            for c in range(grid_size):
                for r in range(grid_size - ship_size + 1):
                    is_valid = True
                    overlap_hits = 0

                    for i in range(ship_size):
                        if game_state.ai_board[r + i][c] == -1:
                            is_valid = False
                            break
                        if game_state.ai_board[r + i][c] == 1:
                            overlap_hits += 1

                    if is_valid:
                        weight = 1 + (overlap_hits * 10)
                        for i in range(ship_size):
                            prob_map[r + i][c] += weight

        return prob_map

    @staticmethod
    def get_turn_decision(game_state):
        target = None
        algorithm_name = ''
        grid_size = game_state.grid_size
        best_cells = []
        max_prob_value = 0
        prob_map_result = None

        if game_state.difficulty == 'hard':
            algorithm_name = 'Monte Carlo Search'
            prob_map = OpponentAI.calculate_probability_map(game_state)
            prob_map_result = prob_map
            max_prob = 0

            for r in range(grid_size):
                for c in range(grid_size):
                    if game_state.ai_board[r][c] == 0 and prob_map[r][c] > max_prob:
                        max_prob = prob_map[r][c]
            
            max_prob_value = max_prob

            for r in range(grid_size):
                for c in range(grid_size):
                    if game_state.ai_board[r][c] == 0:
                        if prob_map[r][c] == max_prob and max_prob > 0:
                            best_cells.append({"r": r, "c": c})
            
            if len(best_cells) > 0:
                target = random.choice(best_cells)

        elif game_state.difficulty == 'medium':
            algorithm_name = 'Hunt & Target Heuristic'
            if game_state.ai_hunt_queue is None:
                queue = [{"r": r, "c": c} for r in range(grid_size) for c in range(grid_size)]
                random.shuffle(queue)
                game_state.ai_hunt_queue = queue
            
            if game_state.ai_target_queue and len(game_state.ai_target_queue) > 0:
                target = game_state.ai_target_queue.pop(0)
                while target and game_state.ai_board[target["r"]][target["c"]] != 0:
                    if len(game_state.ai_target_queue) > 0:
                        target = game_state.ai_target_queue.pop(0)
                    else:
                        target = None
            
            if not target:
                if len(game_state.ai_hunt_queue) > 0:
                    target = game_state.ai_hunt_queue.pop(0)
                    while target and game_state.ai_board[target["r"]][target["c"]] != 0:
                        if len(game_state.ai_hunt_queue) > 0:
                            target = game_state.ai_hunt_queue.pop(0)
                        else:
                            target = None

        elif game_state.difficulty == 'easy':
            algorithm_name = 'Random Search'
            unhit = [{"r": r, "c": c} for r in range(grid_size) for c in range(grid_size) if game_state.ai_board[r][c] == 0]
            if len(unhit) > 0:
                target = random.choice(unhit)

        # Fallback
        if not target:
            for r in range(grid_size):
                for c in range(grid_size):
                    if game_state.ai_board[r][c] == 0:
                        target = {"r": r, "c": c}
                        game_state.ai_current_pos = target
                        break
                if target:
                    break

        return target, algorithm_name, prob_map_result, max_prob_value
