#version 300 es
precision highp float;

in vec3 v_normal;
in vec3 v_surfaceToLight;
in vec3 v_surfaceToView;
in vec4 v_color;
in vec3 v_worldPosition;

//Luces de los semaáforos, lo hicimos con ayuda de IA, prompt y descripcion en el reporte
//GLSL necesita un tamaño fijo para el arreglo, asi que reservamos una cantidad maximo de 80, mientras que num_focos nos dice cuantos necesitamos en verdad
const int Max_Focos = 80;
uniform vec3 u_focoPosition[Max_Focos];
uniform vec4 u_focoColor[Max_Focos];
uniform int u_numFocos;
uniform float u_constant;
uniform float u_linear;
uniform float u_quadratic;

// Scene uniforms
uniform vec4 u_ambientLight;
uniform vec4 u_diffuseLight;
uniform vec4 u_specularLight;

// Model uniforms
uniform vec4 u_ambientColor;
uniform vec4 u_diffuseColor;
uniform vec4 u_specularColor;
uniform float u_shininess;

out vec4 outColor;

void main() {
    // v_normal must be normalized because the shader will interpolate
    // it for each fragment
    vec3 normal = normalize(v_normal);

    // Normalize the other incoming vectors
    vec3 surfToLigthDirection = normalize(v_surfaceToLight);
    vec3 surfToViewDirection = normalize(v_surfaceToView);

    // Finding the reflection vector
    // https://en.wikipedia.org/wiki/Phong_reflection_model
    vec3 reflectionVector = (2.0 * dot(surfToLigthDirection, normal)
        * normal - surfToLigthDirection);

    float diffuse = max(dot(normal, surfToLigthDirection), 0.0);
    float specular = 0.0;
    if (diffuse > 0.0) {
        float specular_dot = dot(surfToViewDirection, reflectionVector);
        if (specular_dot > 0.0) {
            specular = pow(specular_dot, u_shininess);
        }
    }

    // Compute the three parts of the Phong lighting model
    vec4 ambientColor = u_ambientColor * u_ambientLight * v_color;
    vec4 diffuseColor = diffuse * u_diffuseColor * u_diffuseLight * v_color;
    vec4 specularColor = specular * u_specularColor * u_specularLight;

    //Ayuda de la IA, sumamos la luz de cada foco al color difusa al Foco
    //Mientras mas lejos el foco menos iluminado, esa es la atenuacion
    for (int i = 0; i < Max_Focos; i++) {
        if(i>= u_numFocos) break;
        vec3 haciaFoco = u_focoPosition[i] - v_worldPosition;
        float distancia = length(haciaFoco);
        float atenuacion = 1.0 / (u_constant + u_linear * distancia + u_quadratic * distancia * distancia);
        float difusoFoco = max(dot(normal, normalize(haciaFoco)), 0.0);
        diffuseColor += difusoFoco * v_color * u_focoColor[i] * atenuacion;
    }

    // Use the color of the texture on the object
    outColor = ambientColor + diffuseColor + specularColor;
}