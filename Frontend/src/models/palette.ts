import { fixed, hex, type RGB } from '../../libs/lowpoly.ts';

// Colores fijos que usa la ciudad (lo demás vive en los .obj)
export const M = {
    asphalt: fixed('#4b4b4f'),
    patio: fixed('#8c877e'),
    ground: fixed('#7a9444'),
    cable: fixed('#1d1d1f'),
};

const rgb = (...values: string[]): RGB[] => values.map(hex);

// Facades of autoconstrucción houses: bright, saturated, sun-washed
export const FACADES: RGB[] = rgb(
    '#d9467a',  // Rosa mexicano
    '#e8b730',  // Amarillo mostaza
    '#3e6fb6',  // Azul añil
    '#6fa8dc',  // Azul cielo
    '#7cc6a4',  // Verde menta
    '#a8c64e',  // Verde limón
    '#e87b35',  // Naranja
    '#b5462f',  // Rojo óxido
    '#8e6bbf',  // Lila
    '#f2b48a',  // Durazno
    '#e9e2d0',  // Blanco hueso
    '#ead9a7',  // Crema
    '#3fb6b0',  // Turquesa
    '#c95d8d',  // Rosa viejo
);

// Trim, doors, portones and painted signs
export const TRIMS: RGB[] = rgb(
    '#f2efe6', '#7a1f2b', '#2f5d3a', '#3c3f44', '#c58a2b', '#22375e', '#8c2f1c', '#e6e1d3',
);

// Roof waterproofing (impermeabilizante): red, white or bare concrete
export const ROOFS: RGB[] = rgb('#b6452c', '#b6452c', '#a8402c', '#dcd8cf', '#9d988f', '#8e8980');

// Tree canopies of the hills and the outskirts
export const CANOPIES: RGB[] = rgb('#4f7a32', '#5d8a36', '#3f6b2b', '#6b9a3a', '#4a7330');

// Tarps of street stalls
export const LONAS: RGB[] = rgb('#d6327f', '#2a6fd6', '#e8b730', '#d84a2b');

// Parking walls
export const WALLS: RGB[] = rgb('#e9e2d0', '#d9467a', '#7cc6a4', '#e8b730', '#9a958c');

// Vehicle color schemes: [body, roof / accent]
export const VEHICLE_PAINTS: Record<string, [RGB, RGB][]> = {
    vocho: [
        [hex('#3e9a3e'), hex('#f2f2ec')],   // Vocho taxi verde
        [hex('#c8312b'), hex('#c8312b')],
        [hex('#6fb1d8'), hex('#6fb1d8')],
        [hex('#e3cf9a'), hex('#e3cf9a')],
        [hex('#e8b730'), hex('#e8b730')],
        [hex('#f2f2ec'), hex('#f2f2ec')],
    ],
    tsuru: [
        [hex('#b9bcc0'), hex('#b9bcc0')],
        [hex('#f2f2ec'), hex('#f2f2ec')],
        [hex('#7a1f2b'), hex('#7a1f2b')],
        [hex('#c9a65a'), hex('#c9a65a')],
        [hex('#22375e'), hex('#22375e')],
    ],
    taxi: [
        [hex('#e0307e'), hex('#f4f4f0')],   // Taxi CDMX rosa y blanco
    ],
    combi: [
        [hex('#3f8f4a'), hex('#f2f2ec')],
        [hex('#9aa0a4'), hex('#f2f2ec')],
        [hex('#2a6fd6'), hex('#f2f2ec')],
        [hex('#d0742b'), hex('#f2f2ec')],
    ],
    camioneta: [
        [hex('#f2f2ec'), hex('#7b5231')],
        [hex('#c8312b'), hex('#7b5231')],
        [hex('#2a5fa8'), hex('#3c3f44')],
        [hex('#9aa0a4'), hex('#7b5231')],
        [hex('#2f5d3a'), hex('#c58a2b')],
    ],
};

// Lamp colors for the traffic lights (slot 1 = red, slot 2 = green)
export const SIGNAL = {
    redOn: [1.0, 0.16, 0.12, 1] as [number, number, number, number],
    redOff: [0.24, 0.06, 0.05, 1] as [number, number, number, number],
    greenOn: [0.18, 1.0, 0.42, 1] as [number, number, number, number],
    greenOff: [0.05, 0.2, 0.1, 1] as [number, number, number, number],
};
