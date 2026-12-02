import { parseMTL, parseOBJ } from '../../libs/obj_loader.ts';
import type { MeshBuilder } from '../../libs/lowpoly.ts';
import textoMtl from '../../assets/models/barrio.mtl?raw';

// Cada nombre es un archivo en assets/models/<nombre>.obj
export const EDIFICIOS = ['casaUnNivel', 'casaDosNiveles', 'casaTresNiveles', 'casaObraNegra',
    'tiendita', 'localConVivienda', 'edificioDeptos', 'azotea'] as const;
export const VEHICULOS = ['vocho', 'tsuru', 'taxi', 'combi', 'camioneta'] as const;
export const SEMAFOROS = ['semaforoBrazo', 'semaforoPoste'] as const;
const CALLES = ['asfalto', 'parche', 'lineaDiscontinua', 'lineaAmarilla', 'flecha',
    'pasoPeatonal', 'banqueta'] as const;
const ESTACIONAMIENTOS = ['estacionamientoAbierto', 'cocheraTechada', 'pensionPublica'] as const;
const URBANOS = ['posteLuz', 'posteTransformador', 'arbol', 'lotePuesto', 'senalEstacionamiento',
    'tinaco', 'tendedero', 'tanqueGas', 'antena', 'pretil'] as const;

export type VehicleName = typeof VEHICULOS[number];
export type SemaforoName = typeof SEMAFOROS[number];
export type ModelName = VehicleName | SemaforoName | typeof EDIFICIOS[number] | typeof CALLES[number]
    | typeof ESTACIONAMIENTOS[number] | typeof URBANOS[number];
export type Catalog = Record<ModelName, MeshBuilder>;

// Vite mete todos los .obj dentro del bundle como texto
const archivos = import.meta.glob('../../assets/models/*.obj',
    { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export function loadCatalog(): Catalog {
    const materiales = parseMTL(textoMtl);
    const catalogo = {} as Catalog;

    for (const ruta in archivos) {
        const nombre = ruta.split('/').pop()!.replace('.obj', '') as ModelName;
        catalogo[nombre] = parseOBJ(archivos[ruta], materiales);
    }

    const todos = [...EDIFICIOS, ...VEHICULOS, ...SEMAFOROS, ...CALLES, ...ESTACIONAMIENTOS, ...URBANOS];
    for (const nombre of todos) {
        if (!catalogo[nombre]) throw new Error(`Falta el modelo assets/models/${nombre}.obj`);
    }
    return catalogo;
}
