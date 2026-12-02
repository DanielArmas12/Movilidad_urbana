import type * as twgl from 'twgl-base.js';

export type RGB = [number, number, number];
export type P3 = [number, number, number];

// slot: 0 = color fijo, 1 a 3 = color que pone cada instancia (u_paint1..3)
// glow: siempre brilla (focos). nightGlow: brilla solo de noche (ventanas, luminarias)
export interface Paint {
    rgb: RGB;
    slot: number;
    glow: number;
    nightGlow: number;
}

export function hex(valor: string): RGB {
    const n = parseInt(valor.replace('#', ''), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function fixed(color: string | RGB): Paint {
    return { rgb: typeof color === 'string' ? hex(color) : color, slot: 0, glow: 0, nightGlow: 0 };
}

export function scaleRGB(color: RGB, k: number): RGB {
    return [color[0] * k, color[1] * k, color[2] * k];
}

// Caras de una caja. undefined = pintura principal, null = sin cara
export interface BoxFaces {
    top?: Paint | null;
    front?: Paint | null;   // +Z
    back?: Paint | null;    // -Z
    right?: Paint | null;   // +X
    left?: Paint | null;    // -X
}

// Cómo colocar un modelo dentro de otra malla
export interface Placement {
    x?: number;
    y?: number;
    z?: number;
    yaw?: number;           // giro en Y; con yaw 0 el frente mira a +Z
    sx?: number;            // un valor negativo refleja el modelo
    sy?: number;
    sz?: number;
    paint1?: RGB;
    paint2?: RGB;
    paint3?: RGB;
}

function sub(a: P3, b: P3): P3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a: P3, b: P3): P3 { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function mul(a: P3, k: number): P3 { return [a[0] * k, a[1] * k, a[2] * k]; }
function dot(a: P3, b: P3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: P3, b: P3): P3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function normalize(a: P3): P3 {
    const largo = Math.hypot(a[0], a[1], a[2]);
    return largo > 1e-9 ? [a[0] / largo, a[1] / largo, a[2] / largo] : [0, 1, 0];
}

// Normal de un polígono plano (método de Newell)
function polygonNormal(puntos: P3[]): P3 {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < puntos.length; i++) {
        const a = puntos[i];
        const b = puntos[(i + 1) % puntos.length];
        nx += (a[1] - b[1]) * (a[2] + b[2]);
        ny += (a[2] - b[2]) * (a[0] + b[0]);
        nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return normalize([nx, ny, nz]);
}

export class MeshBuilder {
    readonly positions: number[] = [];
    readonly normals: number[] = [];
    readonly colors: number[] = [];
    readonly materials: number[] = [];
    readonly indices: number[] = [];

    get vertexCount(): number {
        return this.positions.length / 3;
    }

    // Polígono convexo y plano, con los puntos en sentido antihorario visto desde afuera.
    // Si se da `outward`, se corrige el orden para que mire hacia ese lado.
    poly(puntos: P3[], paint: Paint, outward?: P3): this {
        if (puntos.length < 3) return this;
        let normal = polygonNormal(puntos);
        if (outward && dot(normal, outward) < 0) {
            puntos = [...puntos].reverse();
            normal = mul(normal, -1);
        }
        const base = this.vertexCount;
        for (const p of puntos) {
            this.positions.push(p[0], p[1], p[2]);
            this.normals.push(normal[0], normal[1], normal[2]);
            this.colors.push(paint.rgb[0], paint.rgb[1], paint.rgb[2]);
            this.materials.push(paint.slot, paint.glow, paint.nightGlow);
        }
        // El polígono se parte en triángulos desde el primer punto
        for (let i = 1; i < puntos.length - 1; i++) {
            this.indices.push(base, base + i, base + i + 1);
        }
        return this;
    }

    // Rectángulo horizontal mirando hacia arriba
    rectY(x0: number, z0: number, x1: number, z1: number, y: number, paint: Paint): this {
        return this.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], paint, [0, 1, 0]);
    }

    // Caja sin tapa de abajo
    box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number,
        paint: Paint, caras: BoxFaces = {}): this {
        [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)];
        [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)];
        [z0, z1] = [Math.min(z0, z1), Math.max(z0, z1)];
        const cara = (p: Paint | null | undefined) => (p === undefined ? paint : p);
        const front = cara(caras.front);
        const back = cara(caras.back);
        const right = cara(caras.right);
        const left = cara(caras.left);
        const top = cara(caras.top);
        if (front) this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], front);
        if (back) this.poly([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], back);
        if (right) this.poly([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], right);
        if (left) this.poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], left);
        if (top) this.poly([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], top);
        return this;
    }

    // Barra cuadrada entre dos puntos (cables)
    beam(a: P3, b: P3, ancho: number, paint: Paint, alto = ancho, tapas = true): this {
        const d = sub(b, a);
        const largo = Math.hypot(d[0], d[1], d[2]);
        if (largo < 1e-6) return this;
        const dir = mul(d, 1 / largo);
        const ref: P3 = Math.abs(dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
        const e1 = normalize(cross(dir, ref));
        const e2 = normalize(cross(e1, dir));
        const esquinas: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        const desplazar = ([i, j]: [number, number]) =>
            add(mul(e1, i * ancho / 2), mul(e2, j * alto / 2));
        const A = esquinas.map((c) => add(a, desplazar(c)));
        const B = esquinas.map((c) => add(b, desplazar(c)));
        for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4;
            const afuera = add(mul(e1, esquinas[i][0] + esquinas[j][0]), mul(e2, esquinas[i][1] + esquinas[j][1]));
            this.poly([A[i], B[i], B[j], A[j]], paint, afuera);
        }
        if (tapas) {
            this.poly(A, paint, mul(dir, -1));
            this.poly(B, paint, dir);
        }
        return this;
    }

    // Copia otra malla dentro de esta, movida, girada y escalada.
    // Las ranuras de pintura que vengan en `p` se convierten en colores fijos.
    merge(origen: MeshBuilder, p: Placement = {}): this {
        const { x = 0, y = 0, z = 0, yaw = 0, sx = 1, sy = 1, sz = 1 } = p;
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        const pinturas: (RGB | undefined)[] = [undefined, p.paint1, p.paint2, p.paint3];
        const base = this.vertexCount;

        for (let i = 0; i < origen.vertexCount; i++) {
            const i3 = i * 3;
            const px = origen.positions[i3] * sx;
            const py = origen.positions[i3 + 1] * sy;
            const pz = origen.positions[i3 + 2] * sz;
            this.positions.push(px * c + pz * s + x, py + y, -px * s + pz * c + z);

            // Las normales se escalan al revés que las posiciones
            const [nx, ny, nz] = normalize([
                origen.normals[i3] / sx, origen.normals[i3 + 1] / sy, origen.normals[i3 + 2] / sz]);
            this.normals.push(nx * c + nz * s, ny, -nx * s + nz * c);

            const ranura = origen.materials[i3];
            const pintura = pinturas[ranura];
            if (ranura > 0 && pintura) {
                this.colors.push(origen.colors[i3] * pintura[0], origen.colors[i3 + 1] * pintura[1],
                    origen.colors[i3 + 2] * pintura[2]);
                this.materials.push(0, origen.materials[i3 + 1], origen.materials[i3 + 2]);
            } else {
                this.colors.push(origen.colors[i3], origen.colors[i3 + 1], origen.colors[i3 + 2]);
                this.materials.push(ranura, origen.materials[i3 + 1], origen.materials[i3 + 2]);
            }
        }

        // Al reflejar el modelo (escala negativa) cambia el orden de los triángulos
        const reflejado = sx * sy * sz < 0;
        for (let i = 0; i < origen.indices.length; i += 3) {
            const a = origen.indices[i] + base;
            const b = origen.indices[i + 1] + base;
            const d = origen.indices[i + 2] + base;
            if (reflejado) this.indices.push(a, d, b);
            else this.indices.push(a, b, d);
        }
        return this;
    }

    // Datos listos para Scene.addObject()
    toArrays(): twgl.Arrays {
        const muchos = this.vertexCount > 65535;
        return {
            a_position: { numComponents: 3, data: new Float32Array(this.positions) },
            a_normal: { numComponents: 3, data: new Float32Array(this.normals) },
            a_color: { numComponents: 3, data: new Float32Array(this.colors) },
            a_material: { numComponents: 3, data: new Float32Array(this.materials) },
            indices: {
                numComponents: 3,
                data: muchos ? new Uint32Array(this.indices) : new Uint16Array(this.indices),
            },
        };
    }
}
