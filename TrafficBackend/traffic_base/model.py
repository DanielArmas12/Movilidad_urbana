from mesa import Model
from mesa.discrete_space import OrthogonalMooreGrid
from .agent import *
import json
import networkx as nx

SPAWN_CARS_EVERY_SECOND = 10

class CityModel(Model):
    """
    Creates a model based on a city map.

    Args:
        N: Number of agents in the simulation
        seed: Random seed for the model
    """

    def __init__(self, N, seed=42):

        super().__init__(seed=seed)

        # Load the map dictionary. The dictionary maps the characters in the map file to the corresponding agent.
        dataDictionary = json.load(open("city_files/mapDictionary.json"))

        self.num_agents = N
        self.traffic_lights = []
        self.destinations = []
        self.arrived = 0
        self.phase_ns = True
        self.time_phase = 0
        self.visits = {}
        self.generated = 0
        self.current = 0

        # Load the map file. The map file is a text file where each character represents an agent.
        with open("city_files/2026_base.txt") as baseFile:
            lines = baseFile.readlines()
            self.width = len(lines[0].strip())
            self.height = len(lines)

            self.grid = OrthogonalMooreGrid(
                [self.width, self.height], capacity=100, torus=False
            )

            # Goes through each character in the map file and creates the corresponding agent.
            for r, row in enumerate(lines):
                for c, col in enumerate(row.strip()):

                    cell = self.grid[(c, self.height - r - 1)]

                    if col in ["v", "^", ">", "<"]:
                        agent = Road(self, cell, dataDictionary[col])

                    elif col in ["S", "s"]:
                        agent = Traffic_Light(
                            self,
                            cell,
                            False if col == "S" else True,
                            int(dataDictionary[col]),
                        )
                        self.traffic_lights.append(agent)

                    elif col == "#":
                        agent = Obstacle(self, cell)

                    elif col == "D":
                        agent = Destination(self, cell)
                        self.destinations.append(cell)

        self.corners = [
            self.grid[(0,0)],
            self.grid[(self.width-1, 0)],
            self.grid[(0, self.height- 1)],
            self.grid[(self.width -1, self.height - 1)]
        ]
        self.graph = self.build_graph()
        self.spawn_cars()
        self.current = self.generated - self.arrived
        self.running = True

    def get_agent(self, cell, kind):
        for i in cell.agents:
            if isinstance(i, kind):
                return i
        return None

    def cell_at(self, x, y):
        if 0<= x < self.width and 0<= y < self.height:
            return self.grid[(x,y)]
        return None

    def direction_of(self, cell):
        road = self.get_agent(cell, Road)
        if road:
            return road.direction 

        if self.get_agent(cell, Traffic_Light):
            x = cell.coordinate[0]
            y = cell.coordinate[1]
            for direction in Moves:
                paso = Moves[direction]
                dx = paso[0]
                dy = paso[1]
                prev = self.cell_at(x-dx, y-dy)
                if prev:
                    r = self.get_agent(prev, Road)
                    if r and r.direction == direction:
                        return direction
        return None

    def build_graph(self):
        G = nx.DiGraph()
        for cell in self.grid.all_cells:
            direction = self.direction_of(cell)
            if direction is None:
                continue
            x = cell.coordinate[0]
            y = cell.coordinate[1]
            paso = Moves[direction]
            dx = paso[0]
            dy = paso[1]

            #Keep straight
            ahead=self.cell_at(x+dx, y+dy)
            if ahead and self.direction_of(ahead) is not None:
                G.add_edge(cell.coordinate, ahead.coordinate)
            #Destination
            for direction2 in Moves:
                paso2 = Moves[direction2]
                n = self.cell_at(x + paso2[0], y + paso2[1])
                if n and self.get_agent(n, Destination):
                    G.add_edge(cell.coordinate, n.coordinate)
            #Turn
            for direction2 in Moves:
                if direction2 == direction:
                    continue
                paso2 = Moves[direction2]
                side = self.cell_at(x + paso2[0], y + paso2[1])
                if side and self.get_agent(side, Road) and self.direction_of(side) == direction2:
                    G.add_edge(cell.coordinate, side.coordinate)
            #Varios carriles
            if self.get_agent(cell, Road):
                for costado in [(dy, dx), (-dy, -dx)]:
                    diagonal = self.cell_at(x+dx + costado[0], y + dy + costado[1])
                    if diagonal and self.direction_of(diagonal) == direction:
                        G.add_edge(cell.coordinate, diagonal.coordinate)
        return G

    def heuristica(self, a, b):
        return (abs(a[0] - b[0]) + abs(a[1] - b[1]))
    
    def cost(self, a, b, data):
        return 1 + 2 * self.visits.get(b, 0)

    def find_path(self, start, goal):
        try:
            coordenadas = nx.astar_path(self.graph, start.coordinate, goal.coordinate, heuristic=self.heuristica, weight=self.cost)
        except nx.NetworkXNoPath:
            return []
        return [self.grid[c] for c in coordenadas[1:]]

    def spawn_cars(self):
        spawned = 0
        for corner in self.corners:
            if self.get_agent(corner, Car):
                continue
            destination = self.random.choice(self.destinations)
            Car(self, corner, destination)
            spawned += 1
            self.generated += 1
        if spawned == 0:
            self.running = False
            print("Simulación detenida: ya no se pueden agregar más coches")
            
    def change_phase(self):
        self.time_phase += 1
        ns = 0 # Norte - sur
        eo = 0 # Este - oeste
        
        for trafficLight in self.traffic_lights:
            if trafficLight.queueCars():
                if trafficLight.changeDirection():
                    ns += 1
                else:
                    eo += 1
                    
        green = ns if self.phase_ns else eo
        red = eo if self.phase_ns else ns
        
        if self.time_phase >= 10 or (self.phase_ns >= 3 and red > green):
            self.phase_ns = not self.phase_ns
            self.time_phase = 0
            
        
    def step(self):
        """Advance the model by one step."""
        self.change_phase()
        self.agents.shuffle_do("step")
        
        for cell in self.visits:
            self.visits[cell] *= 0.95
        for car in self.agents_by_type[Car]:
            cell = car.cell.coordinate
            self.visits[cell] = self.visits.get(cell, 0) + 1
        
        if self.steps % SPAWN_CARS_EVERY_SECOND == 0:
            self.spawn_cars()
        self.current = self.generated - self.arrived
        print(f"Step {self.steps}: generados {self.generated}, llegaron {self.arrived}, circulando {self.current}")
