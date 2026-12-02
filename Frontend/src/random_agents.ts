/*
 * Drawing the traffic simulation from the Python server with low-poly
 * models of a barrio popular of CDMX.
 * Using the custom Object3D class.
 *
 * - The static city (streets, buildings, parking lots, poles...) is built
 *   from /getMap and drawn as a single object.
 * - Cars and traffic lights are duplicates of shared model templates, with
 *   their own colors, position and rotation.
 *
 * Requires running the server in TrafficBackend/city_server.py
 *
 * Based on the scene by Gilberto Echeverria
 * 2026-09-04
 */


'use strict';

import * as twgl from 'twgl-base.js';
import GUI from 'lil-gui';
import { M4, V3, type Mat4, type Vec3 } from '../libs/3d-lib';
import { Scene } from '../libs/scene_multi_shader.js';
import { type Color } from '../libs/color.ts';
import { Object3DProgram } from '../libs/object3d_multi_shader.ts';
import { Camera3D } from '../libs/camera3d.ts';
import { Light3D } from '../libs/light3d.ts';

// Functions and arrays for the communication with the API
import { agents, initAgentsModel, update, getAgents, trafficLights,
         getTrafficLights, getMap, type AgentViews } from '../libs/api_connection.js';

// Low-poly models (assets/models/*.obj) and the city layout
import { loadCatalog, VEHICULOS, SEMAFOROS, type Catalog } from './models/index.ts';
import { SIGNAL } from './models/palette.ts';
import { CityGrid, buildCity, vehicleFor, semaforoFor, yawTo, type CityMap } from './city.ts';

// Define the shader code, using GLSL 3.00
import vsLowpolyGLSL from '../assets/shaders/vs_lowpoly.glsl?raw';
import fsLowpolyGLSL from '../assets/shaders/fs_lowpoly.glsl?raw';

const WHITE: Color = [1, 1, 1, 1];

// Lighting for day and night. The sun / moon are Light3D far away.
interface Environment {
    light: string;
    ground: Color;
    sky: Color;
    night: number;
}

const DAY: Environment = { light: 'sol', ground: [0.4, 0.35, 0.3, 1], sky: [0.72, 0.8, 0.88, 1], night: 0 };
const NIGHT: Environment = { light: 'luna', ground: [0.05, 0.05, 0.06, 1], sky: [0.05, 0.07, 0.12, 1], night: 1 };

// Interpolation of a car between two simulation steps
interface Motion {
    from: Vec3;
    to: Vec3;
    start: number;
    fromYaw: number;
    toYaw: number;
}

class APIConnectionScene extends Scene implements AgentViews {

    // Variable for the scene settings
    settings = {
        updateDelay: 1000,
        night: false,
    };

    camera: Camera3D;
    catalog: Catalog;
    grid: CityGrid | null = null;
    city: Object3DProgram | null = null;
    elapsed: number = 0;
    clock: number = 0;
    updating: boolean = false;
    motions = new WeakMap<Object3DProgram, Motion>();

    constructor(gl: WebGL2RenderingContext) {
        super(gl, {
            lowpoly: {vs: vsLowpolyGLSL, fs: fsLowpolyGLSL},
        });

        // Configure the camera for this scene
        this.camera = new Camera3D(
            0,              // ID
            36,             // Distance to target
            3.7,            // Azimut
            0.7,            // Elevation
            [0, 0, 10],
            [0, 0, 0]);
        // Make the camera respond to keyboard events
        this.camera.setupControls();

        // Load the .obj models. The templates of the dynamic objects are not
        // drawn themselves: each car or traffic light is a duplicate sharing
        // their geometry.
        this.catalog = loadCatalog();
        for (const name of [...VEHICULOS, ...SEMAFOROS]) {
            this.addObject(name, 'lowpoly', this.catalog[name].toArrays(), WHITE);
        }

        // Warm afternoon sun and a cold moon
        this.addLight('sol', new Light3D(0, [-45, 80, 35],
            [0.55, 0.62, 0.72, 1], [1.0, 0.92, 0.8, 1], [1, 1, 1, 1]));
        this.addLight('luna', new Light3D(1, [30, 70, -40],
            [0.13, 0.15, 0.24, 1], [0.24, 0.29, 0.42, 1], [0.3, 0.35, 0.5, 1]));
    }

    // Bake every static model of the city into one object
    buildCity(map: CityMap): void {
        this.grid = new CityGrid(map);
        const mesh = buildCity(this.grid, this.catalog);
        this.city = this.addObject('city', 'lowpoly', mesh.toArrays(), WHITE);
        this.city.shininess = 24;

        const [cx, , cz] = this.grid.center;
        this.camera.target = { x: cx, y: 0, z: cz };
    }

    /* AgentViews: models for the agents sent by the server */

    createCar(id: string, x: number, z: number): Object3DProgram {
        const look = vehicleFor(id);
        const car = this.duplicateObject('car' + id, look.name, [...look.paint1, 1]);
        car.accentColor = [...look.paint2, 1];
        car.shininess = 60;
        car.setPosition(x, 0, z);
        const direction = this.grid?.dir(x, z);
        if (direction) car.transforms.rr.y = yawTo(direction);
        return car;
    }

    createTrafficLight(id: string, x: number, z: number): Object3DProgram {
        const placement = this.grid
            ? semaforoFor(this.grid, x, z)
            : { name: 'semaforoBrazo', yaw: 0 };
        const light = this.duplicateObject('light' + id, placement.name, [...SIGNAL.redOn]);
        light.setPosition(x, 0, z);
        light.transforms.rr.y = placement.yaw;
        light.shininess = 40;
        return light;
    }

    setTrafficLightState(light: Object3DProgram, green: boolean): void {
        light.color = [...(green ? SIGNAL.redOff : SIGNAL.redOn)];
        light.accentColor = [...(green ? SIGNAL.greenOn : SIGNAL.greenOff)];
    }

    prepareObject(object: Object3DProgram, viewProjectionMatrix: Mat4, position?: Vec3): void {
        // Prepare the vector for translation and scale
        const v3_tra: Vec3 = position ?? object.posArray;
        const v3_sca: Vec3 = object.scaArray;

        // Create the individual transform matrices
        const scaMat: Mat4 = M4.scale(v3_sca);
        const rotXMat: Mat4 = M4.rotationX(object.transforms.rr.x);
        const rotYMat: Mat4 = M4.rotationY(object.transforms.rr.y);
        const rotZMat: Mat4 = M4.rotationZ(object.transforms.rr.z);
        const traMat: Mat4 = M4.translation(v3_tra);

        // Create the composite matrix with all transformations
        let transforms: Mat4 = M4.identity();
        transforms = M4.multiply(scaMat, transforms);
        transforms = M4.multiply(rotXMat, transforms);
        transforms = M4.multiply(rotYMat, transforms);
        transforms = M4.multiply(rotZMat, transforms);
        transforms = M4.multiply(traMat, transforms);

        // Apply the projection to the final matrix for the
        // World-View-Projection
        const wvpMat: Mat4 = M4.multiply(viewProjectionMatrix, transforms);

        // The matrix to be used for normal transformations
        const normalMat = M4.transpose(M4.inverse(transforms));

        let uniforms = {
            u_world: transforms,
            u_worldViewProjection: wvpMat,
            u_worldInverseTransform: normalMat,
            u_paint1: object.color,
            u_paint2: object.accentColor,
            u_paint3: WHITE,
            u_shininess: object.shininess ?? 32,
        }

        // Draw with the geometry of this object (each model has its own)
        const { gl } = this;
        gl.useProgram(object.programInfo.program);
        twgl.setUniforms(object.programInfo, uniforms);
        gl.bindVertexArray(object.vao);
        twgl.drawBufferInfo(gl, object.bufferInfo);
    }

    // Function to do the actual display of the scene
    async render(deltaTime: number): Promise<number> {
        const { gl } = this;
        const env = this.settings.night ? NIGHT : DAY;
        const light = this.getLight(env.light);

        // Clear the canvas with the color of the sky
        gl.clearColor(env.sky[0], env.sky[1], env.sky[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        // Tell webgl to cull faces
        gl.enable(gl.CULL_FACE);
        gl.enable(gl.DEPTH_TEST);

        // Scene uniforms
        const globalUniforms = {
            u_viewWorldPosition: this.camera.posArray,
            u_lightDirection: V3.normalize(light.posArray),
            u_ambientLight: light.ambient,
            u_diffuseLight: light.diffuse,
            u_specularLight: light.specular,
            u_groundLight: env.ground,
            u_night: env.night,
            u_nightLight: [1.0, 0.78, 0.45, 1],
            u_fogColor: env.sky,
            u_fogRange: [40, 130],
        }
        // Set the global uniforms for all the programs used
        for (const [_name, program] of this.programs) {
            gl.useProgram(program.program);
            twgl.setUniforms(program, globalUniforms);
        }

        // Check for camera keys and update the camera position
        this.camera.checkKeys();
        const viewProjectionMatrix = this.camera.setupViewProjection(gl);

        this.clock += deltaTime;
        if (this.city) {
            this.prepareObject(this.city, viewProjectionMatrix);
        }
        this.renderAgents(viewProjectionMatrix);
        for (const i of trafficLights) {
            this.prepareObject(i, viewProjectionMatrix);
        }

        // Update the scene after the elapsed duration
        this.elapsed += deltaTime;
        if (this.elapsed >= this.settings.updateDelay && !this.updating) {
            this.elapsed = 0;
            this.updating = true;
            try {
                await update(this);
            } finally {
                this.updating = false;
            }
        }

        return 0;
    }

    // Position and rotation of a car at the current time
    motionState(motion: Motion): { position: Vec3; yaw: number } {
        const duration = Math.max(this.settings.updateDelay, 1);
        const t = Math.min(Math.max((this.clock - motion.start) / duration, 0), 1);
        const { from, to } = motion;
        let turn = motion.toYaw - motion.fromYaw;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        return {
            position: V3.create(
                from[0] + (to[0] - from[0]) * t,
                from[1] + (to[1] - from[1]) * t,
                from[2] + (to[2] - from[2]) * t),
            yaw: motion.fromYaw + turn * Math.min(t * 2.5, 1),
        };
    }

    // Draw the cars moving smoothly towards their latest position
    renderAgents(viewProjectionMatrix: Mat4): void {
        for (const car of agents) {
            const target = car.posArray;
            let motion = this.motions.get(car);
            if (!motion) {
                const yaw = car.transforms.rr.y;
                motion = { from: target, to: target, start: this.clock, fromYaw: yaw, toYaw: yaw };
                this.motions.set(car, motion);
            } else if (target[0] !== motion.to[0] || target[2] !== motion.to[2]) {
                // New step: start from wherever the car is drawn now
                const current = this.motionState(motion);
                const dx = target[0] - current.position[0];
                const dz = target[2] - current.position[2];
                motion.from = current.position;
                motion.fromYaw = current.yaw;
                motion.to = target;
                motion.start = this.clock;
                if (Math.hypot(dx, dz) > 1e-3) motion.toYaw = Math.atan2(dx, dz);
            }
            const { position, yaw } = this.motionState(motion);
            car.transforms.rr.y = yaw;
            this.prepareObject(car, viewProjectionMatrix, position);
        }
    }

    // Setup UI controls to transform the object
    setupUI() {
        const gui = new GUI();

        const animFolder = gui.addFolder('Animation:')
        animFolder.add( this.settings, 'updateDelay', 0, 2000)

        const sceneFolder = gui.addFolder('Escena:')
        sceneFolder.add( this.settings, 'night').name('Noche')
    }
}

/*
 * Main function to initialize the WebGL context, create the scene, and set up the UI.
 */
async function main(): Promise<number> {
    const canvas = document.querySelector('canvas');
    if (!canvas) {
        throw new Error('No canvas element found in the document');
    }

    const gl = canvas.getContext('webgl2');
    if (!gl) {
        throw new Error('WebGL2 is not supported by this browser');
    }

    const scene = new APIConnectionScene(gl);

    // Initialize the agents model
    await initAgentsModel();

    // Build the city, then get the agents and traffic lights
    const map = await getMap();
    if (map) {
        scene.buildCity(map);
    }
    await getAgents(scene);
    await getTrafficLights(scene);

    scene.setupUI();
    scene.draw(0);

    return 0;
}

main()
