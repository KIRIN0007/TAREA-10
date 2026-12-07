# Datos del laboratorio MOBA

`heroes.csv` reúne 238 fichas. Cada fila corresponde a un héroe de un juego. `split.csv` identifica qué filas entrenan el modelo y cuáles se reservan para la prueba. `../public/data/heroes.json` contiene las mismas fichas en el formato que usa la web.

## Campos

| Campo | Contenido |
| --- | --- |
| `name`, `game` | Nombre y código del juego (`dota2` o `mlbb`). Juntos identifican una ficha. |
| `roles` | Etiquetas originales de la fuente, separadas por barras verticales. |
| `target` | Perfil agrupado para la práctica. Los valores son Apoyo, Defensivo y Ofensivo. |
| `hp`, `mana` | Vida y maná iniciales. En MLBB, el cero de maná indica que el catálogo no asigna maná al héroe. |
| `attack` | Media del daño mínimo y máximo de Dota 2, o daño físico base de MLBB. |
| `move_speed` | Velocidad de movimiento registrada en cada juego. |
| `source` | Ficha pública de Valve o catálogo histórico de MLBB. |
| `image` | URL de la imagen original de Valve cuando está presente. |

## Origen y agrupación

- Dota 2 aporta 124 fichas. Vida, maná, daño y velocidad vienen de la API pública de Valve consultada el 6 de diciembre de 2026. El catálogo OpenDota, fijado en el commit indicado, aporta los roles. La agrupación da prioridad a Support como Apoyo, luego a Durable como Defensivo y finalmente a Carry o Nuker como Ofensivo. Enigma, Dark Seer y Batrider quedan fuera porque sus etiquetas no coinciden con las seleccionadas. [Ficha de ejemplo de Valve](https://www.dota2.com/datafeed/herodata?hero_id=1&language=english) · [OpenDota dotaconstants](https://github.com/odota/dotaconstants/blob/430c71b121554f94ed1418913674b95630c6a20f/build/heroes.json)
- Mobile Legends: Bang Bang aporta 114 fichas de un catálogo comunitario titulado Mobile Legends 2022 Heroes Stats. Se usa el rol principal de la ficha. Support se agrupa como Apoyo, Tank/Fighter como Defensivo y Assassin/Mage/Marksman como Ofensivo. [CSV histórico fijado a un commit](https://github.com/goncalogalante/Mobile-Legends-2022-Heroes-Stats-Analysis/blob/f92d819b3cdcfaf8acdc7d29e28a3195e2a64e1b/Data/Mlbb_Heroes.csv)

Los juegos usan escalas propias y provienen de fechas distintas. Cada modelo usa las estadísticas de su juego. Las etiquetas de la práctica agrupan roles que pueden cambiar con el contexto de una partida.

## Partición reproducible

| Juego | Entrenamiento | Prueba |
| --- | ---: | ---: |
| Dota 2 | 99 | 25 |
| Mobile Legends: Bang Bang | 91 | 23 |

La separación se hace por juego y perfil. Dentro de cada grupo se ordenan los nombres y se mezclan con el generador de números aleatorios de Python y semilla 42. Se reserva alrededor del 20 % de cada grupo. La prueba se mantiene fija para Jupyter y Java. Solo las cuatro estadísticas numéricas llegan al clasificador.

Desde la raíz, `python analysis/preparar_datos.py` reconstruye el CSV, la partición y el catálogo JSON consultando las fuentes. Ejecutarlo actualiza las cifras provenientes de Valve si la API cambió. Los archivos empaquetados conservan la captura utilizada para los resultados del informe.
