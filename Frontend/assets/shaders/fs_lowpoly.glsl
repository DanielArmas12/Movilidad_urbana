#version 300 es
// Directional sun + sky/ground ambient, emissive materials and distance haze
precision highp float;

in vec3 v_normal;
in vec3 v_worldPosition;
in vec3 v_color;
in vec2 v_glow;

uniform vec3 u_viewWorldPosition;
uniform vec3 u_lightDirection;      // Towards the sun
uniform vec4 u_ambientLight;        // Sky color
uniform vec4 u_diffuseLight;        // Sun color
uniform vec4 u_specularLight;
uniform vec4 u_groundLight;         // Light bounced from the ground
uniform float u_shininess;
uniform float u_night;              // 0 = day, 1 = night
uniform vec4 u_nightLight;          // Color of lit windows and street lamps
uniform vec4 u_fogColor;
uniform vec2 u_fogRange;            // Start and end distance of the haze

out vec4 outColor;

void main() {
    vec3 normal = normalize(v_normal);
    vec3 light = normalize(u_lightDirection);
    vec3 view = normalize(u_viewWorldPosition - v_worldPosition);

    float lambert = max(dot(normal, light), 0.0);
    vec3 ambient = mix(u_groundLight.rgb, u_ambientLight.rgb, normal.y * 0.5 + 0.5);
    vec3 halfway = normalize(light + view);
    float specular = lambert > 0.0 ? pow(max(dot(normal, halfway), 0.0), u_shininess) : 0.0;

    vec3 color = v_color * (ambient + u_diffuseLight.rgb * lambert)
               + u_specularLight.rgb * specular * 0.12;

    // Lamps always glow; windows and street lights only at night
    color = mix(color, v_color, clamp(v_glow.x, 0.0, 1.0));
    color = mix(color, u_nightLight.rgb, clamp(v_glow.y * u_night, 0.0, 1.0));

    float viewDistance = length(u_viewWorldPosition - v_worldPosition);
    float fog = smoothstep(u_fogRange.x, u_fogRange.y, viewDistance) * u_fogColor.a;
    outColor = vec4(mix(color, u_fogColor.rgb, fog), 1.0);
}
