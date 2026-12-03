from mesa.discrete_space import CellAgent, FixedAgent

Moves = {"Up": (0, 1), "Down": (0, -1), "Left": (-1, 0), "Right": (1, 0)}

class Car(CellAgent):
    """
    Agent that moves randomly.
    """
    def __init__(self, model, cell, destination):
        """
        Creates a new random agent.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell
        self.destination = destination
        self.path = model.find_path(cell, destination)
        self.wait = 0

    def can_move(self, cell):
        for i in cell.agents:
            if isinstance(i, Car):
                return False
            if isinstance(i, Traffic_Light) and not i.state:
                return False
        return True

    def must_yield(self, cell):
        """Cede el paso si entra de lado a una vía y viene un coche por detrás de esa celda."""
        here = self.model.direction_of(self.cell)
        there = self.model.direction_of(cell)
        if there is None or here == there:
            return False
        dx, dy = Moves[there]
        x, y = cell.coordinate
        sx, sy = self.cell.coordinate
        if (x - sx, y - sy) == (dx, dy):
            return False
        behind = self.model.cell_at(x - dx, y - dy)
        return behind is not None and self.model.get_agent(behind, Car) is not None

    def step(self):
        if not self.path:
            return
        siguiente = self.path[0]
        if not self.can_move(siguiente) or self.must_yield(siguiente):
            self.wait += 1
            if self.wait >= 5:
                self.wait = 0
                new = self.model.find_path(self.cell, self.destination)
                if new:
                    self.path = new
            return
        self.wait = 0
        
        self.cell = siguiente
        self.path.pop(0)
        if self.cell == self.destination:
            self.model.arrived += 1
            print(f"LLego un coche, Total: {self.model.arrived}")
            self.remove()

class Traffic_Light(FixedAgent):
    """
    Traffic light. Where the traffic lights are in the grid.
    """
    def __init__(self, model, cell, state = False, timeToChange = 10):
        """
        Creates a new Traffic light.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
            state: Whether the traffic light is green or red
            timeToChange: After how many step should the traffic light change color 
        """
        super().__init__(model)
        self.cell = cell
        self.state = state
        self.timeToChange = timeToChange
        
    def changeDirection(self):
        return self.model.direction_of(self.cell) in ("Up", "Down")
    
    def queueCars(self):
        dx, dy = Moves[self.model.direction_of(self.cell)]
        x, y = self.cell.coordinate
        back = self.model.cell_at(x - dx, y - dy)
        return back is not None and self.model.get_agent(back, Car) is not None

    def step(self):
        """ 
        To change the state (green or red) of the traffic light in case you consider the time to change of each traffic light.
        """
        self.state = (self.model.phase_ns == self.changeDirection())

class Destination(FixedAgent):
    """
    Destination agent. Where each car should go.
    """
    def __init__(self, model, cell):
        """
        Creates a new destination agent
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell

class Obstacle(FixedAgent):
    """
    Obstacle agent. Just to add obstacles to the grid.
    """
    def __init__(self, model, cell):
        """
        Creates a new obstacle.
        
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell

class Road(FixedAgent):
    """
    Road agent. Determines where the cars can move, and in which direction.
    """
    def __init__(self, model, cell, direction= "Left"):
        """
        Creates a new road.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell
        self.direction = direction
