/*
 * Functions to connect to an external API to get the coordinates of agents
 *
 * Gilberto Echeverria
 * 2026-09-04
 */


'use strict';

import { randomColor } from '../libs/color.ts';
import { Object3DProgram } from './object3d_multi_shader';
import { Scene } from '../libs/scene_multi_shader.js';
import { type CityMap } from '../src/city.ts';

/*
 * The scene decides which 3D model represents each agent. These callbacks
 * create the objects (already positioned) and show the traffic light state.
 */
export interface AgentViews {
    createCar(id: string, x: number, z: number): Object3DProgram;
    createTrafficLight(id: string, x: number, z: number): Object3DProgram;
    setTrafficLightState(light: Object3DProgram, green: boolean): void;
}

// Define the agent server URI
const agent_server_uri = "http://localhost:8585/";

// Initialize arrays to store agents and obstacles
export const agents: Object3DProgram[] = [];
export const obstacles: Object3DProgram[] = [];

// Define the data object to send to the server
const initData = {
    NAgents: 20,
    width: 28,
    height: 28
};


/* FUNCTIONS FOR THE INTERACTION WITH THE MESA SERVER */

/*
 * Initializes the agents model by sending a POST request to the agent server.
 */
export async function initAgentsModel() {
    try {
        // Send a POST request to the agent server to initialize the model
        let response = await fetch(agent_server_uri + "init", {
            method: 'POST',
            headers: { 'Content-Type':'application/json' },
            body: JSON.stringify(initData)
        });

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON and log the message
            let result = await response.json();
            console.log(result.message);
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Retrieves the current positions of all agents from the agent server.
 * New cars are created with views.createCar, cars that left are removed.
 */
export async function getAgents(views: AgentViews) {
    try {
        // Send a GET request to the agent server to retrieve the agent positions
        let response = await fetch(agent_server_uri + "getAgents");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();

            for (const agent of result.positions) {
                const current_agent = agents.find((object3d) => object3d.id == agent.id);

                if (current_agent != undefined) {
                    // Update the agent's position, keeping the height chosen by the scene
                    current_agent.oldPosArray = current_agent.posArray;
                    current_agent.setPosition(agent.x, current_agent.transforms.t.y, agent.z);
                } else {
                    const newAgent = views.createCar(agent.id, agent.x, agent.z);
                    newAgent.id = agent.id;
                    // Store the initial position
                    newAgent.oldPosArray = newAgent.posArray;
                    agents.push(newAgent);
                }
            }

            // Remove the cars that reached their destination
            const ids = result.positions.map((a: any) => a.id);
            for (let i = agents.length - 1; i >= 0; i--) {
                if (!ids.includes(agents[i].id)) {
                    agents.splice(i, 1);
                }
            }
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Retrieves the current positions of all obstacles from the agent server.
 */
export async function getObstacles(
    scene: Scene,
    name: string,
) {
    try {
        // Send a GET request to the agent server to retrieve the obstacle positions
        let response = await fetch(agent_server_uri + "getObstacles");

        // Check if the response was successful
        if (response.ok) {
            // Parse the response as JSON
            let result = await response.json();

            // Create new obstacles and add them to the obstacles array
            for (const obstacle of result.positions) {
                const newObstacle = scene.duplicateObject(name + obstacle.id, name, randomColor());
                newObstacle.id = obstacle.id;
                newObstacle.setPosition(obstacle.x, obstacle.y, obstacle.z);
                obstacles.push(newObstacle);
            }
            // Log the obstacles array
            //console.log("Obstacles:", obstacles);
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

/*
 * Updates the agent positions by sending a request to the agent server.
 */
export async function update(views: AgentViews) {
    try {
        // Send a request to the agent server to update the agent positions
        let response = await fetch(agent_server_uri + "update");

        // Check if the response was successful
        if (response.ok) {
            // Retrieve the updated agent positions and traffic light states
            await getAgents(views);
            await getTrafficLights(views);
        }

    } catch (error) {
        // Log any errors that occur during the request
        console.log(error);
    }
}

export const trafficLights: Object3DProgram[] = [];

export async function getTrafficLights(views: AgentViews) {
    try {
        let response = await fetch(agent_server_uri + "getTrafficLights");
        if (response.ok) {
            let result = await response.json();
            for (const light of result.positions) {
                let current = trafficLights.find((o) => o.id == light.id);
                if (current == undefined) {
                    current = views.createTrafficLight(light.id, light.x, light.z);
                    current.id = light.id;
                    trafficLights.push(current);
                }
                views.setTrafficLightState(current, light.state);
            }
        }
    }
    catch (error) {
        console.log(error);
    }
}

/*
 * Retrieves the static layout of the city: type and direction of every cell.
 */
export async function getMap(): Promise<CityMap | null> {
    try {
        let response = await fetch(agent_server_uri + "getMap");
        if (response.ok) {
            return await response.json() as CityMap;
        }
    }
    catch (error) {
        console.log(error);
    }
    return null;
}
