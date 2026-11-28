from mesa import Model
from mesa.discrete_space import OrthogonalMooreGrid
from .agent import *
import json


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

        # Load the map file. The map file is a text file where each character represents an agent.
        with open("city_files/2025_base.txt") as baseFile:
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

        for corner in self.corners:
            destination = self.random.choice(self.destinations)
            Car(self, corner, destination)

        print(self.direction_of(self.cell_at(0, 0)))
        print(self.direction_of(self.cell_at(11, 0)))
        print(self.direction_of(self.cell_at(2, 2)))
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

    def step(self):
        """Advance the model by one step."""
        self.agents.shuffle_do("step")
