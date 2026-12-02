import { MeshBuilder, fixed, type P3 } from '../libs/lowpoly.ts';
import type { Catalog } from './models/index.ts';
import type { CityGrid } from './city.ts';
import { FACADES, ROOFS, CANOPIES } from './models/palette.ts';

type V2 = [number, number];

// Número entre 0 y 1 que depende solo de sus tres parámetros: siempre sale el mismo cerro
function hash2(x: number, z: number, salt = 0): number {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(salt | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}

function elegir<T>(lista: T[], h: number): T {
    return lista[Math.floor(h * lista.length) % lista.length];
}

interface Hill {
    rim: P3[];
    peak: P3;
}

// Altura de los cerros en un punto del plano, o null si está fuera de ellos
function hillHeight(hills: Hill[], x: number, z: number): number | null {
    let best: number | null = null;
    for (const { rim, peak } of hills) {
        for (let k = 0; k < rim.length; k++) {
            const a = rim[k];
            const b = rim[(k + 1) % rim.length];
            // Coordenadas baricéntricas de (x, z) en el triángulo (a, b, peak)
            const d = (b[2] - peak[2]) * (a[0] - peak[0]) + (peak[0] - b[0]) * (a[2] - peak[2]);
            const wa = ((b[2] - peak[2]) * (x - peak[0]) + (peak[0] - b[0]) * (z - peak[2])) / d;
            const wb = ((peak[2] - a[2]) * (x - peak[0]) + (a[0] - peak[0]) * (z - peak[2])) / d;
            const wp = 1 - wa - wb;
            if (wa < 0 || wb < 0 || wp < 0) continue;
            const y = a[1] * wa + b[1] * wb + peak[1] * wp;
            if (best === null || y > best) best = y;
        }
    }
    return best;
}

export function agregarCerros(out: MeshBuilder, grid: CityGrid, catalog: Catalog): void {
    const [cx, , cz] = grid.center;
    const slopes = [fixed('#6f9440'), fixed('#628a38'), fixed('#7a9d46'), fixed('#68903c')];
    const list: Hill[] = [];
    const count = 8;
    const sides = 9;

    for (let i = 0; i < count; i++) {
        const angle = (i + hash2(i, 0, 80) * 0.6) / count * Math.PI * 2;
        const radius = 10 + hash2(i, 0, 81) * 7;
        const height = 4 + hash2(i, 0, 82) * 5;
        const dist = Math.max(grid.width, grid.height) * 0.72 + radius + 1;
        const hx = cx + Math.sin(angle) * dist;
        const hz = cz + Math.cos(angle) * dist;
        const peak: P3 = [hx + (hash2(i, 0, 83) - 0.5) * 3, height, hz + (hash2(i, 0, 84) - 0.5) * 3];
        const rim: P3[] = [];
        for (let k = 0; k < sides; k++) {
            const a = k / sides * Math.PI * 2;
            const r = radius * (0.8 + hash2(i, k, 85) * 0.4);
            rim.push([hx + Math.sin(a) * r, -0.05, hz + Math.cos(a) * r]);
        }
        for (let k = 0; k < sides; k++) {
            const a = rim[k];
            const b = rim[(k + 1) % sides];
            out.poly([a, b, peak], elegir(slopes, hash2(i, k, 86)),
                [(a[0] + b[0]) / 2 - hx, radius * 0.5, (a[2] + b[2]) / 2 - hz]);
        }
        list.push({ rim, peak });
    }

    // Casas repartidas en las laderas, siempre apoyadas en la superficie
    const houses: V2[] = [];
    list.forEach(({ rim, peak }, i) => {
        for (let k = 0; k < 80; k++) {
            const tri = Math.floor(hash2(i, k, 87) * sides);
            const a = rim[tri];
            const b = rim[(tri + 1) % sides];
            const r1 = Math.sqrt(0.08 + hash2(i, k, 88) * 0.9);
            const r2 = hash2(i, k, 94);
            const px = peak[0] * (1 - r1) + (a[0] * (1 - r2) + b[0] * r2) * r1;
            const pz = peak[2] * (1 - r1) + (a[2] * (1 - r2) + b[2] * r2) * r1;
            const py = hillHeight(list, px, pz);
            if (py === null || py < 0.5) continue;
            const w = 0.45 + hash2(i, k, 89) * 0.4;
            const d = 0.45 + hash2(i, k, 90) * 0.4;
            const h = 0.35 + hash2(i, k, 91) * 0.6;
            out.box(px - w / 2, py - 0.45, pz - d / 2, px + w / 2, py + h, pz + d / 2,
                fixed(elegir(FACADES, hash2(i, k, 92))), { top: fixed(elegir(ROOFS, hash2(i, k, 93))) });
            houses.push([px, pz]);
        }
    });

    // Árboles en los cerros y en el pasto alrededor de la ciudad
    const margin = 40;
    const treeCount = 520;
    for (let k = 0; k < treeCount; k++) {
        const onHill = k < treeCount * 0.55;
        let px: number, pz: number;
        if (onHill) {
            const { rim, peak } = list[k % count];
            const tri = Math.floor(hash2(k, 1, 100) * sides);
            const a = rim[tri];
            const b = rim[(tri + 1) % sides];
            const r1 = Math.sqrt(0.05 + hash2(k, 2, 100) * 0.95);
            const r2 = hash2(k, 3, 100);
            px = peak[0] * (1 - r1) + (a[0] * (1 - r2) + b[0] * r2) * r1;
            pz = peak[2] * (1 - r1) + (a[2] * (1 - r2) + b[2] * r2) * r1;
        } else {
            px = -margin + hash2(k, 4, 100) * (grid.width + 2 * margin);
            pz = -margin + hash2(k, 5, 100) * (grid.height + 2 * margin);
            // Dentro y junto a la ciudad no hay vegetación
            if (px > -4 && px < grid.width + 3 && pz > -4 && pz < grid.height + 3) continue;
        }
        if (houses.some(([hx, hz]) => Math.hypot(hx - px, hz - pz) < 0.75)) continue;
        const s = 1.4 + hash2(k, 6, 100) * 1.4;
        out.merge(catalog.arbol, {
            x: px, y: hillHeight(list, px, pz) ?? 0, z: pz,
            yaw: hash2(k, 7, 100) * Math.PI * 2, sx: s, sy: s * (0.9 + hash2(k, 8, 100) * 0.4), sz: s,
            paint1: elegir(CANOPIES, hash2(k, 9, 100)),
        });
    }
}
