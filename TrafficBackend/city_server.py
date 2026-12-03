# TC2008B. Sistemas Multiagentes y Gráficas Computacionales
# Python flask server to interact with webGL.
# Octavio Navarro. 2024

import os
import json
import requests
from flask import Flask, request, jsonify
from flask_cors import CORS, cross_origin
from traffic_base.agent import *
from traffic_base.model import CityModel

# Size of the board:
number_agents = 10
width = 28
height = 28
cityModel = None
currentStep = 0

# This application will be used to interact with WebGL
app = Flask("Traffic example")
cors = CORS(app, origins=["http://localhost"])


# This route will be used to send the parameters of the simulation to the server.
# The servers expects a POST request with the parameters in a.json.
@app.route("/init", methods=["GET", "POST"])
@cross_origin()
def initModel():
    global currentStep, cityModel, number_agents, width, height

    if request.method == "POST":
        try:
            number_agents = int(request.json.get("NAgents"))
            width = int(request.json.get("width"))
            height = int(request.json.get("height"))
            currentStep = 0

        except Exception as e:
            print(e)
            return jsonify({"message": "Error initializing the model"}), 500

    print(f"Model parameters:{number_agents, width, height}")

    # Create the model using the parameters sent by the application
    cityModel = CityModel(number_agents)

    # Return a message to saying that the model was created successfully
    return jsonify(
        {"message": f"Parameters recieved, model initiated.\nSize: {width}x{height}"}
    )


# This route will be used to get the positions of the agents
@app.route("/getAgents", methods=["GET"])
@cross_origin()
def getAgents():
    global cityModel

    if request.method == "GET":
        # Get the positions of the agents and return them to WebGL in JSON.json.t.
        # Note that the positions are sent as a list of dictionaries, where each dictionary has the id and position of an agent.
        # The y coordinate is set to 1, since the agents are in a 3D world. The z coordinate corresponds to the row (y coordinate) of the grid in mesa.
        try:
            agentCells = cityModel.grid.all_cells.select(
                lambda cell: any(isinstance(obj, Car) for obj in cell.agents)
            ).cells
            # print(f"CELLS: {agentCells}")

            agents = [
                (cell.coordinate, agent)
                for cell in agentCells
                for agent in cell.agents
                if isinstance(agent, Car)
            ]
            # print(f"AGENTS: {agents}")

            agentPositions = [
                {"id": str(a.unique_id), "x": coordinate[0], "y": 1, "z": coordinate[1]}
                for (coordinate, a) in agents
            ]
            # print(f"AGENT POSITIONS: {agentPositions}")

            return jsonify({"positions": agentPositions})
        except Exception as e:
            print(e)
            return jsonify({"message": "Error with the agent positions"}), 500


# This route will be used to get the positions of the obstacles
@app.route("/getObstacles", methods=["GET"])
@cross_origin()
def getObstacles():
    global cityModel

    if request.method == "GET":
        try:
            # Get the positions of the obstacles and return them to WebGL in JSON.json.t.
            # Same as before, the positions are sent as a list of dictionaries, where each dictionary has the id and position of an obstacle.

            obstacleCells = cityModel.grid.all_cells.select(
                lambda cell: any(isinstance(obj, Obstacle) for obj in cell.agents)
            )
            # print(f"CELLS: {agentCells}")

            agents = [
                (cell.coordinate, agent)
                for cell in obstacleCells
                for agent in cell.agents
                if isinstance(agent, Obstacle)
            ]
            # print(f"AGENTS: {agents}")

            obstaclePositions = [
                {"id": str(a.unique_id), "x": coordinate[0], "y": 1, "z": coordinate[1]}
                for (coordinate, a) in agents
            ]
            # print(f"OBSTACLE POSITIONS: {obstaclePositions}")

            return jsonify({"positions": obstaclePositions})
        except Exception as e:
            print(e)
            return jsonify({"message": "Error with obstacle positions"}), 500

# This route sends the static layout of the city, so the frontend can draw
# streets, sidewalks, buildings and parking lots with their 3D models.
# Each cell has its type and, for roads and traffic lights, the direction of traffic.
@app.route("/getMap", methods=["GET"])
@cross_origin()
def getMap():
    global cityModel

    try:
        cells = []
        for cell in cityModel.grid.all_cells:
            kind = "empty"
            for agent in cell.agents:
                if isinstance(agent, Traffic_Light):
                    kind = "traffic_light"
                    break
                if isinstance(agent, Road):
                    kind = "road"
                elif isinstance(agent, Obstacle):
                    kind = "obstacle"
                elif isinstance(agent, Destination):
                    kind = "destination"
            cells.append({
                "x": cell.coordinate[0],
                "z": cell.coordinate[1],
                "type": kind,
                "direction": cityModel.direction_of(cell),
            })
        return jsonify({"width": cityModel.width, "height": cityModel.height, "cells": cells})
    except Exception as e:
        print(e)
        return jsonify({"message": "Error with the city map"}), 500

@app.route("/getTrafficLights", methods=["GET"])
@cross_origin()
def getTrafficLights():
    lights = []
    for i in cityModel.traffic_lights:
        x = i.cell.coordinate[0]
        y = i.cell.coordinate[1]
        lights.append({
            "id": str(i.unique_id),
            "x": x,
            "y": 1,
            "z": y,
            "state": i.state
        })
    return jsonify({"positions": lights})

# This route will be used to update the model
@app.route("/update", methods=["GET"])
@cross_origin()
def updateModel():
    global currentStep, cityModel
    if request.method == "GET":
        try:
            # Update the model only while it is running
            if cityModel.running:
                cityModel.step()
                currentStep += 1
            return jsonify(
                {
                    "message": f"Model updated to step {currentStep}.",
                    "currentStep": currentStep,
                    "running": cityModel.running,
                    "generated": cityModel.generated,
                    "arrived": cityModel.arrived,
                    "current": cityModel.current,
                }
            )
        except Exception as e:
            print(e)
            return jsonify({"message": "Error during step."}), 500


# This route sends the current counters to the contest API to test the connection.
@app.route("/validateAttempt", methods=["GET"])
@cross_origin()
def validateAttempt():
    url = os.environ.get("CONTEST_API_URL", "http://localhost:5000/api/")
    endpoint = "validate_attempt"

    data = {
        "year": 2026,
        "classroom": 322,
        "name": "Equipo 12",
        "current_cars": cityModel.current,
        "total_arrived": cityModel.arrived,
        "total_spawned": cityModel.generated,
    }
    headers = {"Content-Type": "application/json"}

    try:
        response = requests.post(url + endpoint, data=json.dumps(data), headers=headers)
        print("Request " + ("successful" if response.status_code == 200 else "failed"), "Status code:", response.status_code)
        return jsonify(response.json()), response.status_code
    except Exception as e:
        print(e)
        return jsonify({"message": "Error connecting to the contest API"}), 500


if __name__ == "__main__":
    # Run the flask server in port 8585
    host = os.environ.get("FLASK_HOST", "localhost")
    port = int(os.environ.get("FLASK_PORT", "8585"))
    debug = os.environ.get("FLASK_DEBUG", "true").lower() in ("1", "true", "yes")
    app.run(host=host, port=port, debug=debug)
