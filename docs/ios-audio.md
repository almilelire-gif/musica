# Audio en segundo plano en iPhone: qué esperar y cómo probarlo

## Resumen sincero

En iPhone, una web **puede** seguir sonando con la pantalla bloqueada y mostrar los controles en la pantalla de bloqueo. Pero **Apple no lo garantiza** para webs como lo hace para apps nativas, y cada versión de iOS se comporta un poco distinto. La app está programada para evitar los fallos conocidos; lo que falta es probarla en tu iPhone.

## Qué hace la app para que funcione en iOS

| Problema conocido de iOS | Qué hace la app |
|---|---|
| iOS suspende la Web Audio API (`AudioContext`) en segundo plano | No la usa: solo un elemento `<audio>` normal |
| Si se crean varios reproductores, iOS puede cortar la sesión | Un único `<audio>` para toda la sesión; cambiar de canción solo cambia su `src` |
| Con la pantalla bloqueada, si la siguiente canción tarda en arrancar, iOS cierra la sesión de audio | La siguiente canción se lanza en el mismo instante en que termina la anterior, sin esperar a ninguna petición |
| iOS ignora los botones de Media Session registrados demasiado pronto | Se registran cada vez que empieza a sonar |
| La pantalla de bloqueo muestra "±10 s" en vez de anterior/siguiente | No se registran los botones de ±10 s |
| `play()` sin un toque del usuario se bloquea | Al reabrir la app, la cola se recupera en pausa y espera a que pulses play |
| El interruptor de silencio corta el audio web | Declara la sesión como reproducción multimedia (`navigator.audioSession`, iOS 17+) |
| Pasar el audio por un service worker rompe la reproducción | El service worker solo guarda la propia app, nunca el audio |

## Limitaciones que no se pueden evitar desde una web

- **Pausa larga con la pantalla bloqueada:** si pausas desde la pantalla de bloqueo y pasan varios minutos, iOS puede "olvidar" la app; el botón de play deja de responder hasta que la vuelves a abrir.
- **Safari puede cerrar la pestaña** si el iPhone se queda sin memoria (muchas apps abiertas). Al volver, la cola se recupera, pero en pausa.
- **El volumen** solo se cambia con los botones del iPhone (iOS no deja cambiarlo desde una web).
- **Sin descarga para escuchar sin conexión** (de momento): hace falta internet.
- **Llamadas y Siri** pausan la música; al terminar hay que darle a play.

## Cómo probarla (y qué contarme)

Prueba en **Safari normal** y, por separado, **instalada en la pantalla de inicio**. A veces se comportan distinto.

1. Abre la app, toca una canción de «Tendencias» y comprueba que suena.
2. **Bloquea la pantalla.** ¿Sigue sonando? ¿Ves título, artista y carátula en la pantalla de bloqueo?
3. Desde la pantalla de bloqueo: **pausa, play, siguiente y anterior**. ¿Responden todos? ¿Aparecen anterior/siguiente o "±10 s"?
4. Con la pantalla bloqueada, **deja que termine una canción**. ¿Empieza sola la siguiente? Repite con 2 o 3 canciones seguidas. Truco para no esperar: antes de bloquear, arrastra la barra de progreso casi hasta el final.
5. Cambia a otra app (WhatsApp, por ejemplo) mientras suena. ¿Sigue sonando?
6. Pausa desde la pantalla de bloqueo, espera **1 minuto** y dale a play. Luego prueba con **5 minutos**.
7. Pon el **interruptor de silencio** y comprueba si sigue sonando.

Cuéntame la **versión de iOS** (Ajustes → General → Información) y qué pasos fallan, y si falla en Safari, instalada o en las dos. Con eso ajusto la siguiente fase.

## Si falla el paso a la siguiente canción con la pantalla bloqueada

Es el punto más frágil en iOS. Hay un plan B ya pensado: dejar el `<audio>` en bucle y detectar el salto al principio para cambiar de canción, con lo que la sesión de audio nunca "termina". Solo lo añadiré si tu prueba demuestra que hace falta, porque tiene efectos secundarios (se oye un instante del principio de la canción anterior).
