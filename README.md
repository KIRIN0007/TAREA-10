# MOBA Lab · Tarea 10

Proyecto de Lorena Abigail Coca Ccorpa para SENATI, Ingeniería de Software con IA, IV semestre. Corresponde a PIAD-428, ítem 10, HT-03, «Construye algoritmo de árbol de decisiones».

La aplicación compara muestras de héroes de **Dota 2** y **Mobile Legends: Bang Bang**. Explora las fichas, ajusta cuatro estadísticas de nivel 1 y recorre las decisiones del árbol hasta estimar un perfil ofensivo, defensivo o de apoyo.

## Abrir la web en tu equipo

Desde la carpeta del proyecto, con Python 3 instalado, ejecuta `python -m http.server 8000 --directory public` y abre [http://localhost:8000](http://localhost:8000). Los videos integrados y las imágenes enlazadas requieren conexión a Internet.

## Entrenar los árboles en Java

Desde la carpeta del proyecto, con JDK 21, ejecuta `java java/ArbolMoba.java`. Java usa `data/heroes.csv` y la partición fija `data/split.csv` para entrenar un árbol CART por juego. Exporta los modelos a `public/data/tree.json`, que el navegador usa para aplicar las reglas. La terminal muestra el recorrido de cada árbol y los resultados de prueba.

## Repetir el análisis en Jupyter

Instala las dependencias con `python -m pip install -r analysis/requirements.txt` y ejecuta `python -m jupyter lab`. Abre el cuaderno de la carpeta `analysis`. Compara la exactitud con una predicción por clase mayoritaria y revisa las matrices de confusión. La documentación de datos especifica los orígenes, las unidades y el mapeo de roles.

## Publicación

Repositorio [KIRIN0007/TAREA-10](https://github.com/KIRIN0007/TAREA-10). En Render se usa un sitio estático desde la rama `main`, con `public` como carpeta para publicar. Los modelos ya están exportados.

Las clases son una agrupación didáctica de los roles de cada juego. Las habilidades, los objetos, los parches y el desempeño del jugador quedan fuera del modelo. Las marcas, personajes y videos pertenecen a sus autores.
