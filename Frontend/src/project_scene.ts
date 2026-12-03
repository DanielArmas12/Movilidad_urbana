/*
 *Dibuja la ciudad con las coches, calles, casas, estacionamientos y semforos. Los coches con sus ruedas y los semfaros con luces puntuales, en base a los agentes del servidor city_server.py
 * Basado principalmente en (0.2_lit_objects.ts ya que ahi aplicabamos las funciones de Phong y fue mas facil partir de ahi), tambien utilizamos la base de random_agents.ts y 05_multiple_lights.ts
 * Equipo: Daniel Armas Y Vladimir Piñera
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
import { ObjLoader } from '../libs/obj_loader_full.ts';

// Functions and arrays for the communication with the API
import { agents, initAgentsModel, update, getAgents, trafficLights, getTrafficLights, getMap, type AgentViews} from '../libs/api_connection.js';

//Los OBJ fueron generados por la IA para que tuvierabn el formato adecuado para el lector OBJ, Prompt y descripción en el reporte
import mtlString from '../assets/models_prof/barrio.mtl?raw';
import asfaltoString from '../assets/models_prof/asfalto.obj?raw';
import casaString from '../assets/models_prof/casaDosNiveles.obj?raw';
import cocheString from '../assets/models_prof/coche.obj?raw';
import ruedasString from '../assets/models_prof/ruedas.obj?raw';
import estacionamientoString from '../assets/models_prof/estacionamientoAbierto.obj?raw';
import semaforoString from '../assets/models_prof/semaforoPoste.obj?raw';

// Define the shader code, using GLSL 3.00
import vsPhongGLSL from '../assets/shaders/vs_phong.glsl?raw';
import fsPhongGLSL from '../assets/shaders/fs_phong.glsl?raw';


//Ponemos interface para generar como el molde con los datos que debe traer cada tipo
//Este molde es el de una celda del mapa, nos dice que cada celda debe traer: posicion, que hay ahi y hacia donde va la calle, para casas y estacionamientos es null
interface MapCell {
    x: number;
    z: number;
    type: string;
    direction: string | null;
}

//Molde para todo el mapa, debe traer ancho, alto y todas sus celdas
interface CityMap {
    width: number;
    height: number;
    cells: MapCell[];
}

//Para cada direccion de las calles, tenemos cuanto avanza un coche tanto en x y en z
const direcciones: Record<string, number[]> = {
    Up: [0, 1],
    Down: [0, -1],
    Left: [-1, 0],
    Right: [1, 0],
};

//Funcion para saber cuanto hay que girar un objeto para que mire hacia la direccion correcta d.
function yawTo(d: number[]): number {
    return Math.atan2(d[0], d[1]);
}

//Variable para los colores de los objetos
const blanco: Color = [1, 1, 1, 1];
const asfalto: Color = [0.32, 0.32, 0.34, 1];
const coche: Color = [0.8, 0.15, 0.15, 1]; 
const fachadas: Color[] = [[0.85, 0.27, 0.48, 1], [0.91, 0.72, 0.19, 1], [0.24, 0.44, 0.71, 1], [0.49, 0.78, 0.64, 1], [0.91, 0.48, 0.21, 1], [0.91, 0.89, 0.82, 1]];

class APILitScene extends Scene {

    // Variable for the scene settings
    settings = {
        updateDelay: 1000,
    };

    // Duration of the animation in milliseconds
    camera: Camera3D;
    lights: Light3D[] = [];
    elapsed: number = 0;
    updating: boolean = false;
    cityObject: Object3DProgram[] = [];

    //La parte de las luces puntuales que tuvieran como un foco por semaforo, se resolvio con ayuda de la AI, propmt y descripcion en el reporte
    focoIndex = new Map<Object3DProgram, number>();
    focoPositions: number[] = [];
    focoColors: number[] = [];

    //Las ruedas se dibujan en el mismo modelo 4 veces con matrices distintas
    rueda: Object3DProgram;
    giro = new Map<Object3DProgram, number>();

    //Para que el movimiento de los coches se diera de manera fluida lo hicimos nosotros, el problema era que los coches se iban "trabando", entonces utilizamos la IA para ayudarnos a quitar este problema, prompt y descripcion en el reporte
    viaje: number = 0;
    ultima = new Map<Object3DProgram, number[]>();
    desde = new Map<Object3DProgram, number[]>();
    hacia = new Map<Object3DProgram, number[]>();
    ruedas = [
        [ 0.165, 0.07,  0.23, 0],
        [-0.165, 0.07,  0.23, Math.PI], 
        [ 0.165, 0.07, -0.23, 0], 
        [-0.165, 0.07, -0.23, Math.PI],
    ];
    celdas = new Map<string, MapCell>();

    constructor(gl: WebGL2RenderingContext) {
        super(gl, {
            phong: {vs: vsPhongGLSL, fs: fsPhongGLSL},
        });

        // Configure the camera for this scene
        this.camera = new Camera3D(
            0,              // ID
            36,             // Distance to target
            3.7,              // Azimut
            0.7,              // Elevation
            [0, 0, 10],
            [0, 0, 0]);
        // Make the camera respond to keyboard events
        this.camera.setupControls();

        //Nuestro Sol, la luz principal
        this.lights.push(new Light3D(
            0,                      // ID
            [10, 60, 40],            // Position
            [0.5, 0.5, 0.5, 1.0],   // Ambient
            [1.0, 1.0, 1.0, 1.0],   // Diffuse
            [0.3, 0.3, 0.3, 1.0],   // Specular
        ));

        const loader = new ObjLoader();


        // Primero cargamos los colores y luego cargamos un objeto base por modelo, despues hacemos copias para cada celda segun que agente
        loader.loadMtl(mtlString);
        this.addObject('aslfalto', 'phong', loader.loadObj(asfaltoString), blanco);
        this.addObject('casa', 'phong', loader.loadObj(casaString), blanco);
        this.addObject('coche', 'phong', loader.loadObj(cocheString), blanco);
        this.rueda = this.addObject('ruedas', 'phong', loader.loadObj(ruedasString), blanco);
        this.addObject('estacionamiento', 'phong', loader.loadObj(estacionamientoString), blanco);
        this.addObject('semaforo', 'phong', loader.loadObj(semaforoString), blanco);

    }

    //Utilizamos prepareObject para dibujar cada objeto con su propia matriz, debido a que se nos pedia que los coches y las ruedas se movieran nos basamos en 0.2_lit_objects.ts pero tuvimos que separarlo para poder reusarla con las ruedas
    prepareObject(object: Object3DProgram, viewProjectionMatrix: Mat4): void {
        this.drawWithMatrix(object, this.worldMatrix(object), viewProjectionMatrix);
    }

    //Calculamos la matriz de mundo, para escalar, rotar y trasladar
    worldMatrix(object: Object3DProgram): Mat4 {
        // Get the WebGL context and program info

        // Prepare the vector for translation and scale
        const v3_tra: Vec3 = object.posArray;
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
        return transforms;
    }

    //Manda las matrices y colores al shader para dibujar el objeto
    drawWithMatrix(object: Object3DProgram, transforms: Mat4, viewProjectionMatrix: Mat4): void{


        // Apply the projection to the final matrix for the
        // World-View-Projection
        const wvpMat: Mat4 = M4.multiply(viewProjectionMatrix, transforms);

        // The matrix to be used for normal transformations
        const normalMat = M4.transpose(M4.inverse(transforms));

        let uniforms = {
            u_world: transforms,
            u_worldViewProjection: wvpMat,
            u_worldInverseTransform: normalMat,
            u_ambientColor: object.color,
            u_diffuseColor: object.color,
            u_specularColor: object.color,
            u_shininess: object.shininess,
        }

        //Aqui son los 4 pasos necesarios para dibujar: escogemos el shader, mandamos los uniforms, escogemos el modelo y se dibuja
        this.gl.useProgram(object.programInfo.program);
        twgl.setUniforms(object.programInfo, uniforms);
        this.gl.bindVertexArray(object.vao);
        twgl.drawBufferInfo(this.gl, object.bufferInfo);
    }

    //Pone una copia del modelo en la celda en x y en z, giarada en yaw radianes para que este bien orientada
    place(modelo: string, x: number, z: number, yaw: number, color: Color): Object3DProgram {
        const obj = this.duplicateObject(modelo + '_' + x + '_' + z, modelo, color);
        obj.setPosition(x, 0, z);
        obj.transforms.rr.y = yaw;
        this.cityObject.push(obj);
        return obj;
    }

    //Contruimos la ciudad con el mapa que manda el servidor
    buildCity(map: CityMap): void{
        for (const celda of map.cells){
            this.celdas.set(celda.x + ',' + celda.z, celda)
        }
        for (const celda of map.cells){
            const x = celda.x;
            const z = celda.z;
            const yaw = this.mirarCalle(x, z);
            if(celda.type == 'road' || celda.type=='traffic_light'){
                this.place('aslfalto', x, z, 0, asfalto);
            }
            else if(celda.type == 'obstacle'){
                this.place('casa', x, z, yaw, fachadas[(x+z) % fachadas.length]);
            }
            else if(celda.type == 'destination'){
                this.place('estacionamiento', x, z, yaw, blanco);
            }
        }
        this.camera.target = {x: (map.width - 1) /2, y: 0, z: (map.height - 1) / 2};
    }

    //Direccion de la calle en x y z o nula si no es calle
    direccion(x: number, z: number): number[] | null {
        const celda = this.celdas.get(x + ',' + z);
        if (celda == undefined || celda.direction == null) {
            return null;
        }
        return direcciones[celda.direction];
    }

    //El angulo para que una casa o estacionamiento mire hacia la callde de al lado
    mirarCalle(x: number, z: number): number {
        const lados = [[0, 1], [0, -1], [1, 0], [-1, 0]];
        for (const lado of lados) {
            const vecina = this.celdas.get((x + lado[0]) + ',' + (z + lado[1]));
            if (vecina != undefined && (vecina.type == 'road' || vecina.type == 'traffic_light')) {
                return yawTo(lado);
            }
        }
        return 0;
    }

    //Lo llama api_connection cuando aparece un nuevo coche
    createCar(id: string, x: number, z: number): Object3DProgram {
        const car = this.duplicateObject('car' + id, 'coche', coche); 
        car.setPosition(x, 0, z);
        const d = this.direccion(x, z);
        if (d != null) {
            car.transforms.rr.y = yawTo(d);
        }
        return car;
    }

    //Lo llama api_connection por cada semaforo, se crea en direccion contraria a la calle
    createTrafficLight(id: string, x: number, z: number): Object3DProgram {
        let yaw = 0;
        const d = this.direccion(x, z);
        if (d != null) {
            yaw = yawTo([-d[0], -d[1]]);
        }
        const poste = this.duplicateObject('light' + id, 'semaforo', blanco);
        poste.setPosition(x, 0, z);
        poste.transforms.rr.y = yaw;
        //Guardamos un foco con 1 de altura y empieza en rojo, ayuda con AI, descripcion y propmt en el reporte
        this.focoIndex.set(poste, this.focoIndex.size);
        this.focoPositions.push(x, 1, z);
        this.focoColors.push(1, 0, 0, 1);
        return poste;
    }

    //El cambio de color del foco, entre verde o rojo, ayuda con AI, descripcion y propmpt en el reporte
    setTrafficLightState(light: Object3DProgram, green: boolean): void {
        const i = this.focoIndex.get(light);
        if (i == undefined) {
            return;
        }
        let color = [1, 0, 0, 1];
        if (green) {
            color = [0, 1, 0, 1]; 
        }
        for (let k = 0; k < 4; k++) {
            this.focoColors[i * 4 + k] = color[k];
        }
    }
    // Function to do the actual display of the scene
    async render(deltaTime: number): Promise<number> {
        const { gl } = this;

        // Clear the canvas
        gl.clearColor(0.72, 0.8, 0.88, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        // Tell webgl to cull faces
        gl.enable(gl.CULL_FACE);
        gl.enable(gl.DEPTH_TEST);

        // Scene uniforms
        const globalUniforms = {
            u_viewWorldPosition: this.camera.posArray,
            u_lightWorldPosition: this.lights[0].posArray,
            u_ambientLight: this.lights[0].ambient,
            u_diffuseLight: this.lights[0].diffuse,
            u_specularLight: this.lights[0].specular,
            //Luces puntuales de los semaforos, la atenuacion es = 1/costante + lineal*d + cuadratica*d al cuadrado). Ayuda de AI
            u_numFocos: this.focoIndex.size,
            u_focoPosition: this.focoPositions,
            u_focoColor: this.focoColors,
            u_constant: 1.0,
            u_linear: 0.7,
            u_quadratic: 0.6,
        }
        // Set the global uniforms for all the programs used
        for (const [_name, program] of this.programs) {
            gl.useProgram(program.program);
            twgl.setUniforms(program, globalUniforms);
        }

        // Check for camera keys and update the camera position
        this.camera.checkKeys();
        const viewProjectionMatrix = this.camera.setupViewProjection(gl);

        //Dibujar la ciudad
        for (const obj of this.cityObject){
            this.prepareObject(obj, viewProjectionMatrix);
        }

        //Ayuda de la AI, propmt y descripcion en el reporte: El movimiento fluido donde t va de 0 a 1 durante el viaje, donde desde vale y hacia vale 1
        //Dura mas que updateDelay para que no se detenga entre cada paso
        const duracion = this.settings.updateDelay * 1.2;
        const t = Math.min(this.viaje / Math.max(duracion, 1), 1);
        for (const car of agents) {
            //Guarda la posicon real del servidor para regresarla al final
            const real = car.posArray;
            let nueva = this.hacia.get(car);
            if (nueva == undefined) {
                nueva = [real[0], real[2]];
            }
            //Cuanto tiene que avnazar en este viaje
            let vieja = this.desde.get(car);
            if (vieja == undefined) {
                vieja = nueva;
            }
            const dx = nueva[0] - vieja[0];
            const dz = nueva[1] - vieja[1];
            //atan2(sin, cos) deja la diferencia entre -pi y pi para que gire por el lado corto
            if (dx != 0 || dz != 0) {
                const meta = Math.atan2(dx, dz);
                let diff = meta - car.transforms.rr.y;
                diff = Math.atan2(Math.sin(diff), Math.cos(diff));
                car.transforms.rr.y += diff * Math.min(1, deltaTime / 150);
            }
            //Posicion intermedia
            const x = vieja[0] + dx * t;
            const z = vieja[1] + dz * t;
            car.setPosition(x, 0, z);
            //Las ruedas giran segun lo que avanzo el coche desde el cuadro anteiror que es igual a (avance/radio de la rueda=angulo)
            let antes = this.ultima.get(car);
            if (antes == undefined) {
                antes = [x, z];
            }
            const avance = Math.hypot(x - antes[0], z - antes[1]);
            let giro = this.giro.get(car);
            if (giro == undefined) {
                giro = 0;
            }
            giro = giro + avance / 0.065;
            this.giro.set(car, giro);
            this.ultima.set(car, [x, z]);

            //Dibujamos el coche
            const matrizCoche = this.worldMatrix(car);
            this.drawWithMatrix(car, matrizCoche, viewProjectionMatrix);
            //Ciclo para la rueda, en donde la rueda es igual a coche x trasladar(posicion) x rotarY(lado) x rotarX(giro)
            for (const [lx, ly, lz, lado] of this.ruedas) {
                let local: Mat4 = M4.rotationX(giro);
                local = M4.multiply(M4.rotationY(lado), local);
                local = M4.multiply(M4.translation(V3.create(lx, ly, lz)), local);
                this.drawWithMatrix(this.rueda, M4.multiply(matrizCoche, local), viewProjectionMatrix);
            }
            //Regresas la posicon real 
            car.setPosition(real[0], real[1], real[2]);
        }
        //Dibujas los semaforos
        for(const poste of trafficLights){
            this.prepareObject(poste, viewProjectionMatrix);
        }

        // Update the scene after the elapsed duration
        this.elapsed += deltaTime;
        this.viaje += deltaTime;
        if (this.elapsed>=this.settings.updateDelay && !this.updating){
            this.elapsed = 0;
            this.updating = true;
            await update(this);
            //Empezar un viaje nuevo aparece de donde se dibuj por ultima vez y a a la posicon nueva del servidor, la variable hacia solo se cambia aqui que es cuando el update ya termino sino se traban los coches
            this.viaje=0;
            for (const car of agents) {
                const u = this.ultima.get(car);
                if (u != undefined) {
                    this.desde.set(car, u);
                }
                const p = car.posArray;
                this.hacia.set(car, [p[0], p[2]]);
            }
            this.updating=false;
        }

        return 0;
    }

    // Setup UI controls to transform the object
    setupUI() {
        const gui = new GUI();

        const animFolder = gui.addFolder('Animation:')
        animFolder.add( this.settings, 'updateDelay', 0, 2000)

        // Settings for the light
        const lightFolder = gui.addFolder('Light:')
        lightFolder.add( this.lights[0].position, 'x', -20, 60)
            .decimals(2)
        lightFolder.add( this.lights[0].position, 'y', -20, 60)
            .decimals(2)
        lightFolder.add( this.lights[0].position, 'z', -20, 60)
            .decimals(2)

        lightFolder.addColor(this.lights[0], 'ambient')
        lightFolder.addColor(this.lights[0], 'diffuse')
        lightFolder.addColor(this.lights[0], 'specular')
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

    const scene = new APILitScene(gl);

    // Initialize the agents model
    await initAgentsModel();

    //Pedir el mapa al servidor y contruir la ciudad
    const map = await getMap();
    if (map != null){
        scene.buildCity(map);
    }
    //Pedir los coches y semaforos
    await getAgents(scene);
    await getTrafficLights(scene);

    scene.setupUI();
    scene.draw(0);

    return 0;
}

main()
