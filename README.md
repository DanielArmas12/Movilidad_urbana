# Movilidad Urbana

**Equipo 12**
- Daniel Jose Armas Azar
- Vladimir Piñera Reyes

## Descripción del proyecto

Este proyecto busca dar una solución al problema de movilidad urbana en México. Durante las últimas décadas ha existido un incremento alarmante en el uso de automóviles: los kilómetros recorridos en coche se triplicaron entre 1990 y 2010, aumentando impactos negativos como el smog, los accidentes, las enfermedades y la congestión vehicular. A través de este proyecto buscamos reducir la congestión vehicular simulando gráficamente el tráfico con un sistema multiagentes.

Nuestra aplicación consiste en dos servidores, el primero para el modelo de Mesa y el otro para la visualización. El modelo de Musa usa Flask para publicar los endpoints con la infromación de la simulación como los coches, semaforos, contadores u el mapa como tal. La visualizaci´pn con WebGL usa el servidor de Vite para mostrar la ciudad en 3D.

## Estrategias evaluadas

Como equipo, buscamos representar una estrategia que ataque directamente la congestión vehicular. Las estrategias que implementamos fueron:

- **Semáforos sincronizados por fases:** todos los semáforos comparten un turno ya sea los que van de norte a sur o de este a oeste que cambia cada 10 pasos. Así, en cada cruce un semáforo está en verde y el otro en rojo.
- **A estrella con pesos por tráfico:** cada celda cuesta 1+ 2 por visitas recientes, esto para que los coches nuevos eviten las calles más usadas. Las visitas se van olvidando con el tiempo, x 0.95 en cada paso.
- **Recalcular ruta:** si un coche lleva 5 pasos esperando, busca una nueva ruta hacia su destino.

## Metodología
El reto se resuelve en 4 etapas:

1. Modelación de agentes
2. Modelación gráfica en tres dimensiones
3. Interacción entre agentes
4. Animación gráfica en tres dimensiones

La solución se modela con un sistema multiagentes y una visualización 3D, donde cada agente puede percibir, decidir y actuar sobre su entorno.

## Requisitos previos
Para correr la simulación necesitan dos cosas corriendo al mismo tiempo:
1. El backend de Python: el modelo de Mesa dentro de una API de Flask (TrafficBackend)
2. El frontend: el servidor de Vite (Frontend)

## Intrucciones para correr la aplicación
Hay tres formas de inciar la aplicación completa:
1. Local iniciando cada servidor en tu computadora:
    Este metodo reuqiere instalar los modulos de Python y de Node en tu computadora.
    Paso 1: Iniciar el backend de Python
    Abre la terminal en la raíz del repositorio y activa tu ambiente 
    Entra en a la carpeta de TrafficBackend
    Instala los requerimientos: "pip install -r requirements.txt"
    Corre el servidor de Flask: "python city_server.py"
    El servidor escucha en el puerto 8585: http://localhost:8585
    Paso 2: Iniciar la aplicación de WeGL
    Entra a la carpeta Frontend
    Instala las dependencias con npm i
    Corre el servidor de Vite: "npx vite"
    Abre el link http://localhost:5173/

2. Docker Compose
    Requiere tener Docker instalado
    Paso 1: En la raiz del repositorio, construye y corre los dos servidores: "docker compose up --build"
    Paso 2: Abre el link http://localhost:5173/

## Resultado esperado
Con todo corriendo, abre la página: http://localhost:5173/ y se debe mostrar la ciuedad del mapa 2026_txt en 3D con todas las calles, casas, estacionamientos, etc.

## Matrices y mapa de calor
El notebook se encuentra en TrafficBackend/matrices.ipynb construye la matriz de estados finitos y l matriz de probabilidad del mapa, simula coches y dibuja el mapa de calor. Se corre desde la carpeta TraffciBackend con los mismos requirimientos.

## Reporte
El reporte del proyecto junto con el link de la simulación se encuentra en Reporte/
