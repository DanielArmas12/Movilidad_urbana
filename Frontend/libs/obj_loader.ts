import { MeshBuilder, type Paint, type P3, type RGB } from './lowpoly.ts';

const gray: Paint = { rgb: [0.8, 0.8, 0.8], slot: 0, glow: 0, nightGlow: 0 };

export function parseMTL(text: string): Map<string, Paint> {
    const materials = new Map<string, Paint>();
    let name = '';

    for (const line of text.split('\n')) {
        const parts = line.trim().split(' ');
        if (parts[0] === 'newmtl') {
            name = parts[1];
        } else if (parts[0] === 'Kd') {
            const color: RGB = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
            materials.set(name, paintFromName(name, color));
        }
    }
    return materials;
}

// Nombres: color_c62a2f | pintura1_80 | color_fff1c9_brillo100 | color_ffd08a_noche100
function paintFromName(name: string, color: RGB): Paint {
    const paint: Paint = { rgb: color, slot: 0, glow: 0, nightGlow: 0 };
    const parts = name.split('_');

    if (parts[0].startsWith('pintura')) {
        const shade = Number(parts[1]) / 100;
        paint.slot = Number(parts[0][7]);
        paint.rgb = [shade, shade, shade];
    }
    for (const part of parts) {
        if (part.startsWith('brillo')) paint.glow = Number(part.slice(6)) / 100;
        if (part.startsWith('noche')) paint.nightGlow = Number(part.slice(5)) / 100;
    }
    return paint;
}

export function parseOBJ(text: string, materials: Map<string, Paint>): MeshBuilder {
    const mesh = new MeshBuilder();
    const vertices: P3[] = [];
    let paint = gray;

    for (const line of text.split('\n')) {
        const parts = line.trim().split(' ');

        if (parts[0] === 'v') {
            vertices.push([Number(parts[1]), Number(parts[2]), Number(parts[3])]);
        } else if (parts[0] === 'usemtl') {
            paint = materials.get(parts[1]) ?? gray;
        } else if (parts[0] === 'f') {
            // En un .obj los índices empiezan en 1; "5//5" significa vértice 5
            const points = parts.slice(1).map((p) => vertices[Number(p.split('/')[0]) - 1]);
            mesh.poly(points, paint);
        }
    }
    return mesh;
}
