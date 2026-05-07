import tkinter as tk
from tkinter import ttk
from tkinter import messagebox
from game_state import GameState
from ai_agents import FleetGeneratorAI, OpponentAI

class BattleshipGUI:
    def __init__(self, root):
        self.root = root
        self.root.title("AI Battleship - Human vs Machine")
        self.root.geometry("900x700")
        self.root.state('zoomed')  # Maximize the window on Windows
        self.root.configure(bg="#050505")

        self.game_state = GameState()
        self.analytics_data = {
            'hard': {'games': 0, 'turns': 0},
            'medium': {'games': 0, 'turns': 0},
            'easy': {'games': 0, 'turns': 0}
        }
        self.create_widgets()
        self.start_game()

    def create_widgets(self):
        style = ttk.Style()
        style.theme_use('clam')
        style.configure("TFrame", background="#050505")
        style.configure("TLabel", background="#050505", foreground="#f8fafc", font=("Inter", 11))
        style.configure("Header.TLabel", font=("Inter", 16, "bold"), foreground="#a78bfa")
        style.configure("TButton", font=("Inter", 10, "bold"), padding=5)

        main_frame = ttk.Frame(self.root, padding=10)
        main_frame.pack(fill=tk.BOTH, expand=True)

        # Header
        header_frame = ttk.Frame(main_frame)
        header_frame.pack(fill=tk.X, pady=(0, 10))
        ttk.Label(header_frame, text="AI Battleship 4x4", style="Header.TLabel").pack()
        ttk.Label(header_frame, text="Race against the Machine! Both grids are identical. First to sink the ship (1 cell) wins.").pack()

        # Controls
        control_frame = ttk.Frame(main_frame)
        control_frame.pack(fill=tk.X, pady=5)
        
        self.difficulty_var = tk.StringVar(value='hard')
        diff_combo = ttk.Combobox(control_frame, textvariable=self.difficulty_var, state="readonly", width=25)
        diff_combo['values'] = ('hard', 'medium', 'easy')
        diff_combo.pack(side=tk.LEFT, padx=5)

        self.deploy_btn = ttk.Button(control_frame, text="Deploy Fleet", command=lambda: self.start_game())
        self.deploy_btn.pack(side=tk.LEFT, padx=5)

        self.reveal_btn = ttk.Button(control_frame, text="Reveal Ships", command=self.reveal_ships, state=tk.DISABLED)
        self.reveal_btn.pack(side=tk.LEFT, padx=5)

        # Status & Scores
        status_frame = ttk.Frame(main_frame)
        status_frame.pack(fill=tk.X, pady=10)
        
        self.status_label = ttk.Label(status_frame, text="Click 'Deploy Fleet' to begin!", font=("Inter", 12, "bold"), foreground="#a3e635")
        self.status_label.pack(side=tk.LEFT, padx=5)

        score_frame = ttk.Frame(status_frame)
        score_frame.pack(side=tk.RIGHT)
        
        self.player_score_lbl = ttk.Label(score_frame, text="Player: 0/1")
        self.player_score_lbl.pack(side=tk.LEFT, padx=10)
        
        self.ai_score_lbl = ttk.Label(score_frame, text="AI: 0/1")
        self.ai_score_lbl.pack(side=tk.LEFT, padx=10)

        # Analytics Table (simplified as labels in a frame)
        analytics_frame = ttk.Frame(main_frame)
        analytics_frame.pack(fill=tk.X, pady=5)
        ttk.Label(analytics_frame, text="Algorithm Performance Analytics", font=("Inter", 10, "bold"), foreground="#94a3b8").pack(anchor=tk.W)
        
        self.stat_labels = {}
        stats_inner = ttk.Frame(analytics_frame)
        stats_inner.pack(fill=tk.X)
        for i, diff in enumerate(['hard', 'medium', 'easy']):
            ttk.Label(stats_inner, text=f"{diff.capitalize()}:").grid(row=0, column=i*2, padx=(10, 2))
            lbl = ttk.Label(stats_inner, text="0 games | - avg turns", foreground="#38bdf8")
            lbl.grid(row=0, column=i*2+1, padx=(0, 10))
            self.stat_labels[diff] = lbl

        # Grids
        grids_frame = ttk.Frame(main_frame)
        grids_frame.pack(fill=tk.BOTH, expand=True, pady=10)

        target_section = ttk.Frame(grids_frame)
        target_section.pack(side=tk.LEFT, fill=tk.BOTH, expand=True, padx=20)
        ttk.Label(target_section, text="Target Grid (Attack AI)").pack(pady=5)
        
        self.target_grid_frame = tk.Frame(target_section, bg="#0f141e", bd=2)
        self.target_grid_frame.pack()

        defense_section = ttk.Frame(grids_frame)
        defense_section.pack(side=tk.RIGHT, fill=tk.BOTH, expand=True, padx=20)
        ttk.Label(defense_section, text="Defense Grid (AI Attacks You)").pack(pady=5)
        
        self.defense_grid_frame = tk.Frame(defense_section, bg="#0f141e", bd=2)
        self.defense_grid_frame.pack()

        self.init_board_ui()

    def init_board_ui(self):
        for widget in self.target_grid_frame.winfo_children():
            widget.destroy()
        for widget in self.defense_grid_frame.winfo_children():
            widget.destroy()

        self.target_buttons = []
        self.defense_labels = []

        grid_size = self.game_state.grid_size

        for r in range(grid_size):
            row_btns = []
            row_lbls = []
            for c in range(grid_size):
                # Target Grid
                btn = tk.Button(self.target_grid_frame, width=6, height=3, bg="#050505", 
                                activebackground="#a78bfa", relief=tk.RAISED,
                                command=lambda row=r, col=c: self.handle_player_move(row, col))
                btn.grid(row=r, column=c, padx=2, pady=2)
                row_btns.append(btn)

                # Defense Grid
                lbl = tk.Label(self.defense_grid_frame, width=6, height=3, bg="#050505", relief=tk.SUNKEN)
                lbl.grid(row=r, column=c, padx=2, pady=2)
                row_lbls.append(lbl)

            self.target_buttons.append(row_btns)
            self.defense_labels.append(row_lbls)

    def start_game(self):
        if hasattr(self, 'ai_after_id') and self.ai_after_id:
            self.root.after_cancel(self.ai_after_id)
            self.ai_after_id = None

        self.init_board_ui()
        
        identical_fleet = FleetGeneratorAI.generate_identical_grids(False, 4, [1])
        diff = self.difficulty_var.get()
        
        self.game_state = GameState(is_simulation=False, difficulty=diff)
        self.game_state.ship_layout = identical_fleet
        self.player_move_count = 0
        
        self.player_score_lbl.config(text="Player: 0/1")
        self.ai_score_lbl.config(text="AI: 0/1")

        self.status_label.config(text="Your turn! Fire at the Target Grid.", foreground="#a3e635")
        self.reveal_btn.config(state=tk.NORMAL)
        self.deploy_btn.config(text="Restart Game")

    def handle_player_move(self, r, c):
        if not self.game_state.is_active or self.game_state.turn != 'player':
            return

        if self.game_state.player_board[r][c] != 0:
            return

        is_hit = self.game_state.ship_layout[r][c] == 1
        self.game_state.player_board[r][c] = 1 if is_hit else -1
        self.player_move_count += 1
        
        btn = self.target_buttons[r][c]
        if is_hit:
            spark_colors = ["#ffffff", "#facc15", "#fbbf24", "#f59e0b", "#ff2a5f"]
            self.spark_animation(btn, spark_colors)
            self.game_state.player_hits += 1
            self.player_score_lbl.config(text=f"Player: {self.game_state.player_hits}/1")
            self.status_label.config(text="Direct Hit! Your turn again.", foreground="#a3e635")
            if self.check_win_condition(): return
        else:
            btn.config(bg="#475569", activebackground="#475569") # Gray
            self.status_label.config(text=f"Miss. Opponent AI ({self.game_state.difficulty}) is calculating...", foreground="#94a3b8")
            self.game_state.turn = 'ai'
            self.ai_after_id = self.root.after(800, self.trigger_ai_turn)

    def trigger_ai_turn(self):
        if not self.game_state.is_active:
            return

        target, algo, prob_map, max_prob = OpponentAI.get_turn_decision(self.game_state)
        if not target:
            return

        self.execute_ai_move(target, algo, prob_map, max_prob)

    def execute_ai_move(self, target, algo, prob_map, max_prob):
        r, c = target["r"], target["c"]
        is_hit = self.game_state.ship_layout[r][c] == 1
        self.game_state.ai_board[r][c] = 1 if is_hit else -1

        self.game_state.ai_move_history.append({
            "r": r, "c": c, "isHit": is_hit, "algorithm": algo
        })

        lbl = self.defense_labels[r][c]
        if is_hit:
            spark_colors = ["#ffffff", "#facc15", "#fbbf24", "#f59e0b", "#ff2a5f"]
            self.spark_animation(lbl, spark_colors)
            self.game_state.ai_hits += 1
            self.ai_score_lbl.config(text=f"AI: {self.game_state.ai_hits}/1")
            
            if self.game_state.difficulty == 'medium' and self.game_state.ai_target_queue is not None:
                adj = [{"r": r-1, "c": c}, {"r": r+1, "c": c}, {"r": r, "c": c-1}, {"r": r, "c": c+1}]
                for cell in adj:
                    if 0 <= cell["r"] < self.game_state.grid_size and 0 <= cell["c"] < self.game_state.grid_size:
                        if self.game_state.ai_board[cell["r"]][cell["c"]] == 0:
                            self.game_state.ai_target_queue.append(cell)
            
            self.status_label.config(text="Opponent AI found a ship! It fires again...", foreground="#f87171")
            
            if self.check_win_condition(): return
            
            self.ai_after_id = self.root.after(800, self.trigger_ai_turn)
                
        else:
            lbl.config(bg="#475569") # Gray
            self.status_label.config(text="Opponent AI missed! Your turn!", foreground="#a3e635")
            self.game_state.turn = 'player'

    def spark_animation(self, widget, color_sequence, index=0):
        if index < len(color_sequence):
            widget.config(bg=color_sequence[index])
            if isinstance(widget, tk.Button):
                widget.config(activebackground=color_sequence[index])
            self.root.after(80, self.spark_animation, widget, color_sequence, index + 1)

    def check_win_condition(self):
        if self.game_state.player_hits == self.game_state.total_ship_cells:
            self.game_state.is_active = False
            self.status_label.config(text=f"You Win in {self.player_move_count} moves! You sunk all ships first!", foreground="#a3e635")
            self.reveal_ships()
            self.update_analytics()
            self.show_player_win()
            return True
            
        if self.game_state.ai_hits == self.game_state.total_ship_cells:
            self.game_state.is_active = False
            self.status_label.config(text=f"Opponent AI ({self.game_state.difficulty}) Wins!", foreground="#f87171")
            self.reveal_ships()
            self.show_explanation()
            self.update_analytics()
            return True
            
        return False

    def update_analytics(self):
        diff = self.game_state.difficulty
        if diff in self.analytics_data:
            self.analytics_data[diff]['games'] += 1
            total_turns = self.player_move_count + len(self.game_state.ai_move_history)
            self.analytics_data[diff]['turns'] += total_turns
            games = self.analytics_data[diff]['games']
            avg = self.analytics_data[diff]['turns'] / games
            self.stat_labels[diff].config(text=f"{games} games | {avg:.1f} avg turns")

    def reveal_ships(self):
        if not self.game_state.ship_layout:
            return
            
        for r in range(self.game_state.grid_size):
            for c in range(self.game_state.grid_size):
                if self.game_state.ship_layout[r][c] == 1:
                    if self.game_state.player_board[r][c] == 0:
                        self.target_buttons[r][c].config(bg="#64748b") # Soft reveal color
                    if self.game_state.ai_board[r][c] == 0:
                        self.defense_labels[r][c].config(bg="#64748b")
        
        self.reveal_btn.config(state=tk.DISABLED)

    def show_explanation(self):
        algo_desc = {
            'hard': "Probability Density Search (Monte Carlo simulation)",
            'medium': "Hunt & Target strategy",
            'easy': "Random guessing"
        }
        
        desc = algo_desc.get(self.game_state.difficulty, "Unknown")
        msg = f"The Opponent AI used {desc}.\n\nTrace:\n"
        
        for i, move in enumerate(self.game_state.ai_move_history):
            hit_str = "HIT!" if move['isHit'] else "Miss"
            msg += f"Step {i+1}: ({move['r']}, {move['c']}) -> {hit_str}\n"
            
        messagebox.showinfo("Opponent AI Wins!", msg)

    def show_player_win(self):
        # Flash effect for dynamic win
        self.flash_background(5)
        messagebox.showinfo("You Win!", "Congratulations! You successfully outsmarted the AI and sunk the ship first.")

    def flash_background(self, count):
        if count <= 0:
            self.root.configure(bg="#050505")
            return
        
        current_bg = self.root.cget("bg")
        next_bg = "#a78bfa" if current_bg == "#050505" else "#050505"
        self.root.configure(bg=next_bg)
        self.root.after(150, self.flash_background, count - 1)

if __name__ == "__main__":
    root = tk.Tk()
    app = BattleshipGUI(root)
    root.mainloop()
