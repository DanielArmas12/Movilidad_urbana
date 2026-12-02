import { MeshBuilder, scaleRGB, type P3, type RGB } from '../libs/lowpoly.ts';
import type { Catalog, ModelName, VehicleName, SemaforoName } from './models/index.ts';
import { FACADES, TRIMS, ROOFS, LONAS, WALLS, VEHICLE_PAINTS, M } from './models/palette.ts';
import { agregarCerros } from './cerros.ts';

export type Direction = 'Up' | 'Down' | 'Left' | 'Right';
export type CellType = 'road' | 'traffic_light' | 'obstacle' | 'destination' | 'empty';

export interface MapCell {
    x: number;
    z: number;
    type: CellType;
    direction: Direction | null;
}

export interface CityMap {
    width: number;
    height: number;
    cells: MapCell[];
}

type V2 = [number, number];

const DIRECCIONES: Record<Direction, V2> = {
    Up: [0, 1], Down: [0, -1], Left: [-1, 0], Right: [1, 0],
};
const LADOS: V2[] = [[0, 1], [0, -1], [1, 0], [-1, 0]];

const PISO = 0.55;      // altura de un piso
const PUNTOS_CABLE: P3[] = [[0, 1.98, -0.11], [0, 1.98, 0.11], [0, 1.62, 0]];  // dónde cuelgan los cables en un poste

// Los edificios más repetidos en la lista salen más seguido
const EDIFICIOS: ModelName[] = [
    'casaUnNivel', 'casaUnNivel', 'casaUnNivel',
    'casaDosNiveles', 'casaDosNiveles', 'casaDosNiveles', 'casaDosNiveles', 'casaDosNiveles',
    'casaTresNiveles', 'casaTresNiveles', 'casaTresNiveles',
    'casaObraNegra', 'casaObraNegra', 'casaObraNegra',
    'localConVivienda', 'localConVivienda', 'localConVivienda',
    'edificioDeptos', 'edificioDeptos',
    'tiendita',
];
const ESTACIONAMIENTOS: ModelName[] = [
    'estacionamientoAbierto', 'estacionamientoAbierto', 'estacionamientoAbierto', 'estacionamientoAbierto',
    'cocheraTechada', 'cocheraTechada', 'cocheraTechada',
    'pensionPublica',
];
const FLOTA: VehicleName[] = ['tsuru', 'tsuru', 'tsuru', 'taxi', 'taxi', 'vocho', 'vocho', 'vocho',
    'combi', 'combi', 'camioneta', 'camioneta'];

// Con la misma semilla sale siempre la misma ciudad
let semilla = 12345;
function random(): number {
    semilla = (semilla * 16807) % 2147483647;
    return semilla / 2147483647;
}

function pick<T>(lista: T[]): T {
    return lista[Math.floor(random() * lista.length)];
}

// Giro en Y que apunta el frente de un modelo (+Z) hacia una dirección
export function yawTo(v: V2): number {
    return Math.atan2(v[0], v[1]);
}

export class CityGrid {
    readonly width: number;
    readonly height: number;
    private readonly cells: (MapCell | undefined)[];

    constructor(map: CityMap) {
        this.width = map.width;
        this.height = map.height;
        this.cells = new Array(map.width * map.height);
        for (const cell of map.cells) this.cells[cell.x + cell.z * map.width] = cell;
    }

    at(x: number, z: number): MapCell | undefined {
        if (x < 0 || z < 0 || x >= this.width || z >= this.height) return undefined;
        return this.cells[x + z * this.width];
    }

    get all(): MapCell[] {
        return this.cells.filter((c): c is MapCell => c !== undefined);
    }

    isRoad(x: number, z: number): boolean {
        const tipo = this.at(x, z)?.type;
        return tipo === 'road' || tipo === 'traffic_light';
    }

    dir(x: number, z: number): V2 | null {
        const d = this.at(x, z)?.direction;
        return d ? DIRECCIONES[d] : null;
    }

    // Lados de una celda que tienen calle
    roadSides(x: number, z: number): V2[] {
        return LADOS.filter(([dx, dz]) => this.isRoad(x + dx, z + dz));
    }

    get center(): P3 {
        return [(this.width - 1) / 2, 0, (this.height - 1) / 2];
    }
}

/* Coches y semáforos */

export interface VehicleLook {
    name: VehicleName;
    paint1: RGB;
    paint2: RGB;
}

export function vehicleFor(id: string): VehicleLook {
    const n = Number(id) || 0;
    const name = FLOTA[n % FLOTA.length];
    const colores = VEHICLE_PAINTS[name];
    const [paint1, paint2] = colores[Math.floor(n / FLOTA.length) % colores.length];
    return { name, paint1, paint2 };
}

export interface SemaforoPlacement {
    name: SemaforoName;
    yaw: number;
}

// El semáforo mira a los coches que llegan. El poste con brazo va a la derecha del carril;
// si ahí hay otra calle y a la izquierda no, se usa el poste corto a la izquierda.
export function semaforoFor(grid: CityGrid, x: number, z: number): SemaforoPlacement {
    const d = grid.dir(x, z) ?? [0, -1];
    const derecha: V2 = [-d[1], d[0]];
    const calleDerecha = grid.isRoad(x + derecha[0], z + derecha[1]);
    const calleIzquierda = grid.isRoad(x - derecha[0], z - derecha[1]);
    return {
        name: calleDerecha && !calleIzquierda ? 'semaforoPoste' : 'semaforoBrazo',
        yaw: yawTo([-d[0], -d[1]]),
    };
}

/* Ciudad estática */

interface Poste {
    x: number;
    z: number;
    yaw: number;
    u: number;          // posición a lo largo de la calle
    linea: string;      // postes de la misma banqueta
}

export function buildCity(grid: CityGrid, catalog: Catalog): MeshBuilder {
    semilla = 12345;
    const ciudad = new MeshBuilder();
    const postes: Poste[] = [];

    ciudad.rectY(-45, -45, grid.width + 44, grid.height + 44, -0.02, M.ground);

    for (const celda of grid.all) {
        if (celda.type === 'road' || celda.type === 'traffic_light') {
            agregarCalle(ciudad, celda, grid, catalog);
        } else if (celda.type === 'obstacle') {
            agregarManzana(ciudad, celda, grid, catalog, postes);
        } else if (celda.type === 'destination') {
            agregarEstacionamiento(ciudad, celda, grid, catalog);
        }
    }

    agregarCables(ciudad, postes);
    agregarCerros(ciudad, grid, catalog);
    return ciudad;
}

// Una celda de calle donde cruza o se une otra perpendicular
function esCruce(grid: CityGrid, x: number, z: number): boolean {
    const d = grid.dir(x, z);
    if (!d) return true;
    return LADOS.some(([dx, dz]) => {
        const vecino = grid.isRoad(x + dx, z + dz) ? grid.dir(x + dx, z + dz) : null;
        return vecino !== null && vecino[0] * d[0] + vecino[1] * d[1] === 0;
    });
}

function agregarCalle(ciudad: MeshBuilder, celda: MapCell, grid: CityGrid, catalog: Catalog): void {
    const { x, z } = celda;
    const d = grid.dir(x, z);

    ciudad.merge(catalog.asfalto, { x, z, paint1: scaleRGB(M.asphalt.rgb, 0.94 + random() * 0.12) });

    if (celda.type === 'traffic_light') {
        if (d) ciudad.merge(catalog.pasoPeatonal, { x, z, yaw: yawTo([-d[0], -d[1]]) });
        return;
    }
    if (random() < 0.12) {
        ciudad.merge(catalog.parche, { x, z, yaw: random() * Math.PI * 2 });
    }
    if (!d || esCruce(grid, x, z)) return;

    // Línea entre carriles: discontinua si van en el mismo sentido, amarilla si van en sentidos opuestos
    for (const p of [[d[1], -d[0]], [-d[1], d[0]]] as V2[]) {
        const vx = x + p[0];
        const vz = z + p[1];
        // Cada línea se dibuja una sola vez, desde el lado de abajo o de la izquierda
        if (!grid.isRoad(vx, vz) || p[0] < 0 || p[1] < 0) continue;
        if (grid.at(vx, vz)?.type === 'traffic_light' || esCruce(grid, vx, vz)) continue;

        const vecino = grid.dir(vx, vz);
        if (!vecino) continue;
        const yaw = Math.atan2(-p[1], p[0]);
        if (vecino[0] === d[0] && vecino[1] === d[1]) {
            ciudad.merge(catalog.lineaDiscontinua, { x, z, yaw });
        } else if (vecino[0] === -d[0] && vecino[1] === -d[1]) {
            ciudad.merge(catalog.lineaAmarilla, { x, z, yaw });
        }
    }

    // Flecha de sentido cada 6 celdas, lejos de los semáforos
    const avance = d[0] !== 0 ? x : z;
    const cercaDeSemaforo = [-1, 1].some((k) => grid.at(x + d[0] * k, z + d[1] * k)?.type === 'traffic_light');
    if (avance % 6 === 3 && !cercaDeSemaforo) {
        ciudad.merge(catalog.flecha, { x, z, yaw: yawTo(d) });
    }
}

function agregarManzana(ciudad: MeshBuilder, celda: MapCell, grid: CityGrid, catalog: Catalog,
                        postes: Poste[]): void {
    const { x, z } = celda;
    const lados = grid.roadSides(x, z);

    for (const lado of lados) {
        ciudad.merge(catalog.banqueta, { x, z, yaw: yawTo(lado) });
    }
    if (lados.length === 0) {
        agregarCasaInterior(ciudad, x, z, catalog);
        return;
    }

    const frente = pick(lados);
    let nombre = pick(EDIFICIOS);
    if (lados.length >= 2 && random() < 0.4) nombre = 'tiendita';
    if (lados.length === 1 && random() < 0.05) nombre = 'lotePuesto';

    const fachada = scaleRGB(pick(FACADES), 0.92 + random() * 0.12);
    const colores = nombre === 'lotePuesto'
        ? { paint1: pick(LONAS), paint2: fachada }
        : { paint1: fachada, paint2: pick(TRIMS), paint3: pick(ROOFS) };

    // La casa se mueve y se encoge 0.2 hacia atrás para dejar lugar a la banqueta del frente
    ciudad.merge(catalog[nombre], {
        x: x - frente[0] * 0.1,
        z: z - frente[1] * 0.1,
        yaw: yawTo(frente),
        sx: random() < 0.5 ? -1 : 1,
        sy: 0.94 + random() * 0.12,
        sz: 0.8,
        ...colores,
    });

    // Un poste cada 3 celdas, salvo frente a un semáforo
    for (const lado of lados) {
        const u = lado[0] === 0 ? x : z;
        const frenteASemaforo = grid.at(x + lado[0], z + lado[1])?.type === 'traffic_light';
        if (u % 3 === 0 && !frenteASemaforo) agregarPoste(ciudad, x, z, lado, catalog, postes);
    }
}

// Celda sin calle alrededor: techo con tinacos, tendederos, antenas... o un patio
function agregarCasaInterior(ciudad: MeshBuilder, x: number, z: number, catalog: Catalog): void {
    const r = random();
    const cuadrante = (q: number): V2 => [x + (q % 2 === 0 ? -0.22 : 0.22), z + (q < 2 ? -0.22 : 0.22)];
    const q0 = Math.floor(random() * 4);

    if (r < 0.1) {
        ciudad.rectY(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0.01, M.patio);
        const [tx, tz] = cuadrante(q0);
        ciudad.merge(catalog.tanqueGas, { x: tx, z: tz });
        const [lx, lz] = cuadrante(3 - q0);
        ciudad.merge(catalog.tendedero, { x: lx, z: lz });
        return;
    }

    const fachada = scaleRGB(pick(FACADES), 0.92 + random() * 0.12);
    const pisos = r < 0.45 ? 1 : r < 0.85 ? 2 : 3;
    const altura = pisos * PISO + (random() - 0.5) * 0.1;
    ciudad.merge(catalog.azotea, { x, z, sy: altura, paint1: fachada, paint3: pick(ROOFS) });
    ciudad.merge(catalog.pretil, { x, z, y: altura, yaw: Math.floor(random() * 4) * Math.PI / 2, paint1: fachada });

    const adornos: [ModelName, number][] = [['tinaco', 0.85], ['tendedero', 0.4], ['tanqueGas', 0.5], ['antena', 0.25]];
    adornos.forEach(([nombre, probabilidad], i) => {
        if (random() >= probabilidad) return;
        const [px, pz] = cuadrante((q0 + i) % 4);
        ciudad.merge(catalog[nombre], { x: px, y: altura, z: pz, yaw: Math.floor(random() * 4) * Math.PI / 2 });
    });
}

function agregarEstacionamiento(ciudad: MeshBuilder, celda: MapCell, grid: CityGrid, catalog: Catalog): void {
    const lados = grid.roadSides(celda.x, celda.z);
    const frente: V2 = lados.length > 0 ? pick(lados) : [0, 1];
    ciudad.merge(catalog[pick(ESTACIONAMIENTOS)], {
        x: celda.x, z: celda.z, yaw: yawTo(frente), paint1: pick(WALLS),
    });
}

/* Postes y cables */

function agregarPoste(ciudad: MeshBuilder, x: number, z: number, lado: V2, catalog: Catalog,
                      postes: Poste[]): void {
    const px = x + lado[0] * 0.45;
    const pz = z + lado[1] * 0.45;
    const yaw = yawTo(lado);

    ciudad.merge(random() < 0.2 ? catalog.posteTransformador : catalog.posteLuz, { x: px, z: pz, yaw });
    postes.push({
        x: px, z: pz, yaw,
        u: lado[0] === 0 ? x : z,
        linea: `${lado[0]},${lado[1]},${lado[0] === 0 ? z : x}`,
    });
}

// Punto del poste donde cuelga el cable número i, ya en coordenadas del mundo
function puntoDeCable(poste: Poste, i: number): P3 {
    const [lx, ly, lz] = PUNTOS_CABLE[i];
    const c = Math.cos(poste.yaw);
    const s = Math.sin(poste.yaw);
    return [poste.x + lx * c + lz * s, ly, poste.z - lx * s + lz * c];
}

// Cable colgante hecho con 5 tramos rectos
function cable(ciudad: MeshBuilder, a: P3, b: P3, caida: number): void {
    let anterior = a;
    for (let i = 1; i <= 5; i++) {
        const t = i / 5;
        const punto: P3 = [
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t - caida * 4 * t * (1 - t),
            a[2] + (b[2] - a[2]) * t,
        ];
        ciudad.beam(anterior, punto, 0.01, M.cable, 0.01, false);
        anterior = punto;
    }
}

// Tres cables entre postes consecutivos de la misma banqueta
function agregarCables(ciudad: MeshBuilder, postes: Poste[]): void {
    const lineas = new Map<string, Poste[]>();
    for (const poste of postes) {
        if (!lineas.has(poste.linea)) lineas.set(poste.linea, []);
        lineas.get(poste.linea)!.push(poste);
    }

    for (const linea of lineas.values()) {
        linea.sort((a, b) => a.u - b.u);
        for (let i = 1; i < linea.length; i++) {
            if (linea[i].u - linea[i - 1].u > 4) continue;
            for (let k = 0; k < 3; k++) {
                cable(ciudad, puntoDeCable(linea[i - 1], k), puntoDeCable(linea[i], k), 0.05 + k * 0.03);
            }
        }
    }
}
