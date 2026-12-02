#version 300 es
// Low-poly models: vertex colors, per-instance paint slots and flat normals
in vec4 a_position;
in vec3 a_normal;
in vec3 a_color;
in vec3 a_material;     // x: paint slot, y: glow, z: night glow

uniform mat4 u_world;
uniform mat4 u_worldViewProjection;
uniform mat4 u_worldInverseTransform;

// Per-instance colors for the paint slots (facade, trim, roof / car body...)
uniform vec4 u_paint1;
uniform vec4 u_paint2;
uniform vec4 u_paint3;

out vec3 v_normal;
out vec3 v_worldPosition;
out vec3 v_color;
out vec2 v_glow;

void main() {
    gl_Position = u_worldViewProjection * a_position;
    v_worldPosition = (u_world * a_position).xyz;
    v_normal = mat3(u_worldInverseTransform) * a_normal;

    vec3 base = a_color;
    if (a_material.x > 2.5) {
        base *= u_paint3.rgb;
    } else if (a_material.x > 1.5) {
        base *= u_paint2.rgb;
    } else if (a_material.x > 0.5) {
        base *= u_paint1.rgb;
    }
    v_color = base;
    v_glow = a_material.yz;
}
